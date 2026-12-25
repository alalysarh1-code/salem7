import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, requireUser, requireOrg, requireCap, json } from '../core/api.js';
import { badRequest, notFound, forbidden } from '../core/errors.js';
import {
  listIntegrations, getIntegration, createIntegration, updateIntegration, deleteIntegration,
  findWhatsAppIntegrationByPhoneId, recordWebhookEvent, listWebhookEvents, getIntegrationById,
  findIntegrationByPageId, getOrgPlanLimits,
} from '../models/platform.js';
import { listInstalledAgents, getInstalledAgent } from '../models/agents.js';
import { getAdapter, verifyWebhook, parseWhatsAppPayload, parseTelegramUpdate, parseMetaPayload, parseSlackEvent, verifySlackSignature } from '../connect/channels.js';
import { runAgentMessage } from '../ai/engine.js';
import { config } from '../core/config.js';
import { recordSecurityEvent, isSafeOutboundUrl } from '../core/security.js';
import { recordAudit } from '../models/audit.js';
import { jsonGet, jsonSet } from '../core/util.js';
import { logger } from '../core/logger.js';
import crypto from 'node:crypto';

export const connectRouter = Router();
const write = [requireUser, requireOrg, requireCap('manage_integrations')] as const;

function presentIntegration(i: Record<string, unknown>) {
  const credentials = jsonGet<Record<string, unknown>>(i.credentials, {});
  return {
    id: i.id, org_id: i.org_id, type: i.type, name: i.name, status: i.status,
    config: jsonGet(i.config, {}),
    credentials_configured: Object.keys(credentials).length > 0,
    last_sync_at: i.last_sync_at, created_at: i.created_at, updated_at: i.updated_at,
  };
}

function computeStatus(type: string, cfg: Record<string, unknown>, credentials: Record<string, unknown> = {}): string {
  if (type === 'test' || type === 'web_chat') return 'connected';
  if (type === 'whatsapp') {
    return config.whatsapp.accessToken && (cfg.phone_number_id || config.whatsapp.phoneNumberId) ? 'connected' : 'pending_credentials';
  }
  if (type === 'telegram') {
    return credentials.bot_token || config.telegram.botToken ? 'connected' : 'pending_credentials';
  }
  if (type === 'email') {
    return config.smtp.host ? 'connected' : 'pending_credentials';
  }
  if (type === 'facebook' || type === 'messenger' || type === 'instagram') {
    return credentials.page_access_token || credentials.access_token || config.meta.pageAccessToken ? 'connected' : 'pending_credentials';
  }
  if (type === 'webhook') {
    const url = String(cfg.url || cfg.endpoint_url || '');
    return url && isSafeOutboundUrl(url) ? 'connected' : 'pending_credentials';
  }
  if (type === 'slack') {
    return credentials.bot_token || config.slack.botToken ? 'connected' : 'pending_credentials';
  }
  return 'pending_credentials';
}

connectRouter.get('/integrations', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { items: (await listIntegrations(req.org!.id)).map((i) => presentIntegration(i as unknown as Record<string, unknown>)) });
}));

const intSchema = z.object({
  type: z.string().min(1).max(60),
  name: z.string().min(1).max(160),
  config: z.record(z.string(), z.unknown()).optional(),
  credentials: z.record(z.string(), z.unknown()).optional(),
});
connectRouter.post('/integrations', ...write, asyncHandler(async (req, res) => {
  const parsed = intSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('type and name are required', parsed.error.issues);
  const cfg = parsed.data.config ?? {};
  // Plan enforcement: channel-count limit from the org subscription.
  const { limits } = await getOrgPlanLimits(req.org!.id);
  const channelCap = typeof limits.channels === 'number' ? limits.channels : -1;
  if (channelCap > 0 && (await listIntegrations(req.org!.id)).length >= channelCap) {
    throw forbidden(`Plan limit reached: your subscription allows at most ${channelCap} connected channels. Upgrade from Billing to connect more.`);
  }
  const created = await createIntegration(req.org!.id, {
    type: parsed.data.type, name: parsed.data.name,
    status: computeStatus(parsed.data.type, cfg, parsed.data.credentials ?? {}),
    config: cfg, credentials: parsed.data.credentials ?? {},
  });
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'integration.created', entity: 'integration', entityId: created.id, meta: { type: parsed.data.type } });
  json(res, 201, { integration: await presentIntegration(created as unknown as Record<string, unknown>) });
}));

const patchSchema = z.object({
  name: z.string().min(1).max(160).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  credentials: z.record(z.string(), z.unknown()).optional(),
  status: z.string().max(40).optional(),
});
connectRouter.patch('/integrations/:id', ...write, asyncHandler(async (req, res) => {
  const parsed = patchSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Invalid integration update');
  const existing = await getIntegration(req.org!.id, req.params.id);
  if (!existing) throw notFound('Integration not found');
  const patch: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) patch.name = parsed.data.name;
  if (parsed.data.config !== undefined) patch.config = jsonSet(parsed.data.config);
  const existingCreds = jsonGet<Record<string, unknown>>(existing.credentials, {});
  let creds = existingCreds;
  if (parsed.data.credentials !== undefined) {
    // Merge credentials: provided non-empty values overwrite, empty/null deletes,
    // omitted keys are kept (so the UI's "blank = keep current" works per-field).
    creds = { ...existingCreds };
    for (const [k, v] of Object.entries(parsed.data.credentials)) {
      if (v === null || v === '') delete creds[k]; else creds[k] = v;
    }
    patch.credentials = jsonSet(creds);
  }
  const cfg = parsed.data.config ?? jsonGet<Record<string, unknown>>(existing.config, {});
  patch.status = parsed.data.status ?? computeStatus(existing.type, cfg, creds);
  const updated = await updateIntegration(req.org!.id, req.params.id, patch as never);
  json(res, 200, { integration: await presentIntegration(updated as unknown as Record<string, unknown>) });
}));

connectRouter.delete('/integrations/:id', ...write, asyncHandler(async (req, res) => {
  if (!await deleteIntegration(req.org!.id, req.params.id)) throw notFound('Integration not found');
  json(res, 200, { ok: true });
}));

connectRouter.get('/webhooks', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { items: await listWebhookEvents(req.org!.id, 50) });
}));

/**
 * Test/live message flow: run the assigned digital employee on a customer
 * message, then deliver the reply through the channel adapter.
 */
const msgSchema = z.object({
  agent_id: z.string().min(1),
  customer_identifier: z.string().min(1),
  text: z.string().min(1),
  channel: z.string().optional(),
  integration_id: z.string().optional(),
});
connectRouter.post('/test-message', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const parsed = msgSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('agent_id, customer_identifier and text are required', parsed.error.issues);
  const agent = await getInstalledAgent(req.org!.id, parsed.data.agent_id);
  if (!agent) throw notFound('Digital employee not found in this workspace');
  const channel = parsed.data.channel || 'test';
  const result = await runAgentMessage({
    orgId: req.org!.id, agentId: agent.id,
    customerIdentifier: parsed.data.customer_identifier,
    channel, text: parsed.data.text, locale: req.locale,
    actorUserId: req.user!.id, allowDraft: true,
  });
  let delivery: unknown = null;
  if (result.ok && result.reply) {
    const integration = parsed.data.integration_id ? await getIntegration(req.org!.id, parsed.data.integration_id) : undefined;
    const adapter = getAdapter(integration?.type || channel);
    delivery = await adapter.send(integration as never, parsed.data.customer_identifier, result.reply);
  }
  json(res, result.ok ? 200 : 400, {
    ok: result.ok, status: result.status, intent: result.intent, reply: result.reply,
    executionId: result.executionId, threadId: result.threadId, delivery,
    toolsUsed: result.toolsUsed.map((t) => ({ tool: t.tool, ok: t.ok, error: t.error ?? null, pendingApproval: !!t.pendingApproval })),
  });
}));

/* ---------------- WhatsApp Business Platform webhooks ---------------- */
export const whatsappWebhookRouter = Router();

/** GET: Meta subscription verification handshake. */
whatsappWebhookRouter.get('/whatsapp', (req, res) => {
  const expected = config.whatsapp.verifyToken;
  const challenge = verifyWebhook(req.query as unknown as Record<string, unknown>, expected);
  if (challenge) return res.status(200).send(challenge);
  recordSecurityEvent({ type: 'webhook_verify_failed', severity: 'warn', detail: { path: '/api/webhooks/whatsapp' } });
  res.status(403).send('verification failed');
});

/** POST: inbound WhatsApp events → route to the assigned digital employee → reply via Cloud API. */
whatsappWebhookRouter.post('/whatsapp', asyncHandler(async (req, res) => {
  const payload = req.body as unknown;
  const messages = parseWhatsAppPayload(payload);
  // Acknowledge fast (Meta requirement); processing failures are logged, not retried into 500s.
  res.status(200).json({ received: true, messages: messages.length });
  for (const msg of messages) {
    try {
      const integration = msg.phoneNumberId ? await findWhatsAppIntegrationByPhoneId(msg.phoneNumberId) : undefined;
      const target = integration;
      if (!target) {
        await recordWebhookEvent(null, null, 'whatsapp.inbound', { from: msg.from, phone_number_id: msg.phoneNumberId }, 'unrouted');
        logger.warn('whatsapp inbound without matching integration', { phoneNumberId: msg.phoneNumberId });
        continue;
      }
      const cfg = jsonGet<Record<string, unknown>>(target.config, {});
      let agentId = cfg.agent_id ? String(cfg.agent_id) : '';
      if (!agentId) {
        const agents = (await listInstalledAgents(target.org_id)).filter((a) => a.status === 'activated');
        agentId = agents[0]?.id || '';
      }
      await recordWebhookEvent(target.org_id, target.id, 'whatsapp.inbound', { from: msg.from, message_id: msg.messageId }, 'processing');
      if (!agentId) {
        await recordWebhookEvent(target.org_id, target.id, 'whatsapp.inbound', { from: msg.from }, 'no_agent_assigned');
        continue;
      }
      const result = await runAgentMessage({
        orgId: target.org_id, agentId, customerIdentifier: msg.from,
        channel: 'whatsapp', text: msg.text, locale: 'en',
      });
      if (result.ok && result.reply) {
        const delivery = await (await getAdapter('whatsapp')).send(target, msg.from, result.reply);
        logger.info('whatsapp reply attempted', { orgId: target.org_id, delivery: delivery.status });
      }
    } catch (e) {
      logger.error('whatsapp webhook processing failed', { error: e instanceof Error ? e.message : String(e) });
    }
  }
}));

/* ---------------- Generic webhook hosting info ---------------- */
connectRouter.get('/setup-guide/whatsapp', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const base = config.publicBaseUrl.replace(/\/$/, '');
  json(res, 200, {
    steps: [
      'Create a Meta app and enable WhatsApp → API Setup to obtain a temporary/system access token.',
      'Add a phone number and note its Phone Number ID.',
      `Set WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_WEBHOOK_VERIFY_TOKEN in the server environment.`,
      `Configure the webhook callback URL to ${base}/api/webhooks/whatsapp with the same verify token, and subscribe to the messages field.`,
      'Create a WhatsApp integration in ENJAZ Connect with the phone_number_id and assign a digital support employee.',
      'Send a test message to the number — inbound messages are routed to the employee automatically.',
    ],
    webhook_url: `${base}/api/webhooks/whatsapp`,
    verify_token_env: 'WHATSAPP_WEBHOOK_VERIFY_TOKEN',
    credentials_configured: Boolean(config.whatsapp.accessToken),
  });
}));

/* ---------------- Telegram Bot webhook ----------------
 * POST /api/webhooks/telegram/:integrationId
 * The integration id in the path routes to the tenant; when the integration
 * config sets webhook_secret, Telegram must send it back in the
 * X-Telegram-Bot-Api-Secret-Token header. Set the webhook URL in Telegram
 * via: https://api.telegram.org/bot<TOKEN>/setWebhook?url=<PUBLIC>/api/webhooks/telegram/<id>&secret_token=<secret> */
whatsappWebhookRouter.post('/telegram/:integrationId', asyncHandler(async (req, res) => {
  const integration = await getIntegrationById(req.params.integrationId);
  if (!integration || integration.type !== 'telegram') {
    res.status(404).json({ error: { code: 'not_found', message: 'Telegram integration not found' } });
    return;
  }
  const cfg = jsonGet<Record<string, unknown>>(integration.config, {});
  const expectedSecret = typeof cfg.webhook_secret === 'string' && cfg.webhook_secret ? cfg.webhook_secret : null;
  const provided = String(req.headers['x-telegram-bot-api-secret-token'] || '');
  const secretMatches = (a: string, b: string): boolean => {
    const ba = Buffer.from(a); const bb = Buffer.from(b);
    return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
  };
  if (expectedSecret && !secretMatches(provided, expectedSecret)) {
    recordSecurityEvent({ orgId: integration.org_id, type: 'telegram_webhook_secret_mismatch', severity: 'high', detail: { integrationId: integration.id } });
    res.status(401).json({ error: { code: 'unauthorized', message: 'Invalid webhook secret' } });
    return;
  }
  const messages = parseTelegramUpdate(req.body as unknown);
  await recordWebhookEvent(integration.org_id, integration.id, 'telegram.inbound', { count: messages.length }, 'processing');
  let processed = 0;
  for (const msg of messages) {
    if (!msg.chatId || !msg.text) continue;
    let agentId = typeof cfg.agent_id === 'string' ? cfg.agent_id : '';
    if (!agentId) {
      const agents = (await listInstalledAgents(integration.org_id)).filter((a) => a.status === 'activated');
      agentId = agents[0]?.id || '';
    }
    if (!agentId) {
      await recordWebhookEvent(integration.org_id, integration.id, 'telegram.inbound', { chat: msg.chatId }, 'no_agent_assigned');
      continue;
    }
    const locale = /[\u0600-\u06FF]/.test(msg.text) ? 'ar' : 'en';
    const result = await runAgentMessage({
      orgId: integration.org_id, agentId, customerIdentifier: msg.chatId,
      channel: 'telegram', text: msg.text, locale: locale as 'ar' | 'en',
    });
    if (result.ok && result.reply) {
      const delivery = await (await getAdapter('telegram')).send(integration, msg.chatId, result.reply);
      logger.info('telegram reply attempted', { orgId: integration.org_id, delivery: delivery.status });
    }
    processed++;
  }
  json(res, 200, { ok: true, processed });
}));


/* ---------------- Slack Events API webhook ----------------
 * POST /api/webhooks/slack/:integrationId — Slack signs every request with
 * the app signing secret (X-Slack-Signature v0 scheme over the raw body).
 * Handles url_verification challenges and message/app_mention events,
 * routed to the integration's assigned (or first activated) employee. */
whatsappWebhookRouter.post('/slack/:integrationId', asyncHandler(async (req, res) => {
  const integration = await getIntegrationById(req.params.integrationId);
  if (!integration || integration.type !== 'slack') {
    res.status(404).json({ error: { code: 'not_found', message: 'Slack integration not found' } });
    return;
  }
  const cfg = jsonGet<Record<string, unknown>>(integration.config, {});
  const secret = config.slack.signingSecret || (typeof cfg.signing_secret === 'string' ? cfg.signing_secret : '');
  const rawBody = (req as unknown as { rawBody?: Buffer }).rawBody?.toString('utf8') || JSON.stringify(req.body ?? {});
  if (secret) {
    const ts = String(req.headers['x-slack-request-timestamp'] || '');
    const sig = String(req.headers['x-slack-signature'] || '');
    if (!verifySlackSignature(secret, ts, rawBody, sig)) {
      recordSecurityEvent({ orgId: integration.org_id, type: 'slack_webhook_signature_failed', severity: 'high', detail: { integrationId: integration.id } });
      res.status(401).json({ error: { code: 'unauthorized', message: 'Invalid Slack signature' } });
      return;
    }
  }
  const payload = (req.body ?? {}) as Record<string, unknown>;
  if (payload.type === 'url_verification' && typeof payload.challenge === 'string') {
    json(res, 200, { challenge: payload.challenge });
    return;
  }
  const msg = parseSlackEvent(payload);
  await recordWebhookEvent(integration.org_id, integration.id, 'slack.inbound', { parsed: !!msg }, 'processing');
  if (!msg) {
    json(res, 200, { ok: true, processed: 0 });
    return;
  }
  let agentId = typeof cfg.agent_id === 'string' ? cfg.agent_id : '';
  if (!agentId) {
    const agents = (await listInstalledAgents(integration.org_id)).filter((a) => a.status === 'activated');
    agentId = agents[0]?.id || '';
  }
  if (!agentId) {
    await recordWebhookEvent(integration.org_id, integration.id, 'slack.inbound', { channel: msg.channel }, 'no_agent_assigned');
    json(res, 200, { ok: true, processed: 0 });
    return;
  }
  const locale = /[\u0600-\u06FF]/.test(msg.text) ? 'ar' : 'en';
  const result = await runAgentMessage({
    orgId: integration.org_id, agentId,
    customerIdentifier: `slack:${msg.channel}:${msg.user}`,
    channel: 'slack', text: msg.text, locale: locale as 'ar' | 'en',
  });
  if (result.ok && result.reply) {
    const delivery = await (await getAdapter('slack')).send(integration, msg.channel, result.reply);
    logger.info('slack reply attempted', { orgId: integration.org_id, delivery: delivery.status });
  }
  json(res, 200, { ok: true, processed: 1 });
}));

/* ---------------- Messenger / Instagram webhooks (Meta) ----------------
 * GET: subscription verification (same hub.* pattern as WhatsApp; verify
 * token from META_WEBHOOK_VERIFY_TOKEN, falling back to the WhatsApp one).
 * POST: entry.messaging[] events routed by page id (config.page_id) to the
 * tenant integration, then to its assigned activated employee. */
function metaVerifyHandler(kind: string) {
  return (req: import('express').Request, res: import('express').Response) => {
    const expected = config.meta.verifyToken || config.whatsapp.verifyToken;
    const challenge = verifyWebhook(req.query as unknown as Record<string, unknown>, expected);
    if (challenge) return res.status(200).send(challenge);
    recordSecurityEvent({ type: 'meta_webhook_verify_failed', severity: 'warn', detail: { path: `/api/webhooks/${kind}` } });
    res.status(403).send('verification failed');
  };
}

whatsappWebhookRouter.get('/messenger', metaVerifyHandler('messenger'));
whatsappWebhookRouter.get('/instagram', metaVerifyHandler('instagram'));

function registerMetaWebhook(kind: 'facebook' | 'instagram') {
  whatsappWebhookRouter.post(`/${kind === 'facebook' ? 'messenger' : 'instagram'}`, asyncHandler(async (req, res) => {
    const payload = req.body as unknown;
    const messages = parseMetaPayload(payload);
    // Acknowledge fast (Meta requirement); processing is logged, never 500s.
    res.status(200).json({ received: true, messages: messages.length });
    for (const msg of messages) {
      try {
        const target = msg.pageId ? await findIntegrationByPageId(msg.pageId) : undefined;
        if (!target) {
          await recordWebhookEvent(null, null, `${kind}.inbound`, { from: msg.from, page_id: msg.pageId }, 'unrouted');
          logger.warn(`${kind} inbound without matching integration`, { pageId: msg.pageId });
          continue;
        }
        const cfg = jsonGet<Record<string, unknown>>(target.config, {});
        let agentId = cfg.agent_id ? String(cfg.agent_id) : '';
        if (!agentId) {
          const agents = (await listInstalledAgents(target.org_id)).filter((a) => a.status === 'activated');
          agentId = agents[0]?.id || '';
        }
        await recordWebhookEvent(target.org_id, target.id, `${kind}.inbound`, { from: msg.from, message_id: msg.messageId }, 'processing');
        if (!agentId) {
          await recordWebhookEvent(target.org_id, target.id, `${kind}.inbound`, { from: msg.from }, 'no_agent_assigned');
          continue;
        }
        const locale = /[\u0600-\u06FF]/.test(msg.text) ? 'ar' : 'en';
        const result = await runAgentMessage({
          orgId: target.org_id, agentId, customerIdentifier: msg.from,
          channel: kind, text: msg.text, locale: locale as 'ar' | 'en',
        });
        if (result.ok && result.reply) {
          const delivery = await (await getAdapter(kind)).send(target, msg.from, result.reply);
          logger.info(`${kind} reply attempted`, { orgId: target.org_id, delivery: delivery.status });
        }
      } catch (e) {
        logger.error(`${kind} webhook processing failed`, { error: e instanceof Error ? e.message : String(e) });
      }
    }
  }));
}

registerMetaWebhook('facebook');
registerMetaWebhook('instagram');
