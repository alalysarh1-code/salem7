import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, requireUser, requireOrg, requireCap, json } from '../core/api.js';
import { badRequest, notFound } from '../core/errors.js';
import {
  listIntegrations, getIntegration, createIntegration, updateIntegration, deleteIntegration,
  findWhatsAppIntegrationByPhoneId, recordWebhookEvent, listWebhookEvents,
} from '../models/platform.js';
import { listInstalledAgents, getInstalledAgent } from '../models/agents.js';
import { getAdapter, verifyWebhook, parseWhatsAppPayload } from '../connect/channels.js';
import { runAgentMessage } from '../ai/engine.js';
import { config } from '../core/config.js';
import { recordSecurityEvent } from '../core/security.js';
import { recordAudit } from '../models/audit.js';
import { jsonGet, jsonSet } from '../core/util.js';
import { logger } from '../core/logger.js';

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

function computeStatus(type: string, cfg: Record<string, unknown>): string {
  if (type === 'test' || type === 'web_chat') return 'connected';
  if (type === 'whatsapp') {
    return config.whatsapp.accessToken && (cfg.phone_number_id || config.whatsapp.phoneNumberId) ? 'connected' : 'pending_credentials';
  }
  return 'pending_credentials';
}

connectRouter.get('/integrations', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { items: listIntegrations(req.org!.id).map((i) => presentIntegration(i as unknown as Record<string, unknown>)) });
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
  const created = createIntegration(req.org!.id, {
    type: parsed.data.type, name: parsed.data.name,
    status: computeStatus(parsed.data.type, cfg),
    config: cfg, credentials: parsed.data.credentials ?? {},
  });
  recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'integration.created', entity: 'integration', entityId: created.id, meta: { type: parsed.data.type } });
  json(res, 201, { integration: presentIntegration(created as unknown as Record<string, unknown>) });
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
  const existing = getIntegration(req.org!.id, req.params.id);
  if (!existing) throw notFound('Integration not found');
  const patch: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) patch.name = parsed.data.name;
  if (parsed.data.config !== undefined) patch.config = jsonSet(parsed.data.config);
  if (parsed.data.credentials !== undefined) patch.credentials = jsonSet(parsed.data.credentials);
  const cfg = parsed.data.config ?? jsonGet<Record<string, unknown>>(existing.config, {});
  patch.status = parsed.data.status ?? computeStatus(existing.type, cfg);
  const updated = updateIntegration(req.org!.id, req.params.id, patch as never);
  json(res, 200, { integration: presentIntegration(updated as unknown as Record<string, unknown>) });
}));

connectRouter.delete('/integrations/:id', ...write, asyncHandler(async (req, res) => {
  if (!deleteIntegration(req.org!.id, req.params.id)) throw notFound('Integration not found');
  json(res, 200, { ok: true });
}));

connectRouter.get('/webhooks', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { items: listWebhookEvents(req.org!.id, 50) });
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
  const agent = getInstalledAgent(req.org!.id, parsed.data.agent_id);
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
    const integration = parsed.data.integration_id ? getIntegration(req.org!.id, parsed.data.integration_id) : undefined;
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
      const integration = msg.phoneNumberId ? findWhatsAppIntegrationByPhoneId(msg.phoneNumberId) : undefined;
      const target = integration;
      if (!target) {
        recordWebhookEvent(null, null, 'whatsapp.inbound', { from: msg.from, phone_number_id: msg.phoneNumberId }, 'unrouted');
        logger.warn('whatsapp inbound without matching integration', { phoneNumberId: msg.phoneNumberId });
        continue;
      }
      const cfg = jsonGet<Record<string, unknown>>(target.config, {});
      let agentId = cfg.agent_id ? String(cfg.agent_id) : '';
      if (!agentId) {
        const agents = listInstalledAgents(target.org_id).filter((a) => a.status === 'activated');
        agentId = agents[0]?.id || '';
      }
      recordWebhookEvent(target.org_id, target.id, 'whatsapp.inbound', { from: msg.from, message_id: msg.messageId }, 'processing');
      if (!agentId) {
        recordWebhookEvent(target.org_id, target.id, 'whatsapp.inbound', { from: msg.from }, 'no_agent_assigned');
        continue;
      }
      const result = await runAgentMessage({
        orgId: target.org_id, agentId, customerIdentifier: msg.from,
        channel: 'whatsapp', text: msg.text, locale: 'en',
      });
      if (result.ok && result.reply) {
        const delivery = await getAdapter('whatsapp').send(target, msg.from, result.reply);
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
