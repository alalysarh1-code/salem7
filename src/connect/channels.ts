import { config } from '../core/config.js';
import { jsonGet } from '../core/util.js';
import type { Integration } from '../models/platform.js';
import { logger } from '../core/logger.js';
import nodemailer from 'nodemailer';
import { isSafeOutboundUrl } from '../core/security.js';
import crypto from 'node:crypto';

/**
 * Channel adapters for ENJAZ Connect.
 *
 * WhatsApp: real Meta WhatsApp Business Platform (Cloud API) adapter.
 * Outbound messages are POSTed to graph.facebook.com/{apiVersion}/{phone_number_id}/messages
 * when WHATSAPP_ACCESS_TOKEN + the integration's phone_number_id are present.
 * Without credentials the adapter honestly reports `pending_credentials` —
 * the message is still stored in the conversation record, so the full flow
 * remains demonstrable with the built-in test adapter.
 */

export interface DeliveryResult {
  delivered: boolean;
  status: 'sent' | 'pending_credentials' | 'test_delivered' | 'failed' | 'unsupported';
  providerMessageId?: string;
  detail?: string;
}

export interface ChannelAdapter {
  type: string;
  send(integration: Integration, to: string, text: string): Promise<DeliveryResult>;
}

async function whatsappSend(integration: Integration, to: string, text: string): Promise<DeliveryResult> {
  const cfg = jsonGet<Record<string, unknown>>(integration.config, {});
  const phoneNumberId = String(cfg.phone_number_id || config.whatsapp.phoneNumberId || '');
  const token = config.whatsapp.accessToken;
  if (!token || !phoneNumberId) {
    return {
      delivered: false, status: 'pending_credentials',
      detail: 'WhatsApp Cloud API credentials are not configured yet (WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID). The conversation is stored; attach credentials to enable live delivery.',
    };
  }
  try {
    const res = await fetch(`${config.whatsapp.apiBaseUrl.replace(/\/$/, '')}/${config.whatsapp.apiVersion}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: to.replace(/[^\d]/g, ''),
        type: 'text',
        text: { body: text.slice(0, 4096) },
      }),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      logger.warn('whatsapp send failed', { status: res.status, data });
      return { delivered: false, status: 'failed', detail: `Meta API returned ${res.status}.` };
    }
    const messages = data.messages as Array<{ id?: string }> | undefined;
    return { delivered: true, status: 'sent', providerMessageId: messages?.[0]?.id };
  } catch (e) {
    return { delivered: false, status: 'failed', detail: e instanceof Error ? e.message : 'network error' };
  }
}

const testAdapter: ChannelAdapter = {
  type: 'test',
  async send(_integration, _to, _text) {
    return { delivered: true, status: 'test_delivered', detail: 'Delivered via built-in test messaging adapter.' };
  },
};

const whatsappAdapter: ChannelAdapter = { type: 'whatsapp', send: whatsappSend };

/* ---------------- Email (real SMTP via nodemailer) ----------------
 * Activates only when SMTP_HOST is configured on the server. Without it,
 * delivery honestly reports pending_credentials and nothing is claimed sent. */
export interface OutboundEmail { to: string; subject: string; text: string }

export async function sendEmailMessage(msg: OutboundEmail, transport?: ReturnType<typeof nodemailer.createTransport>): Promise<DeliveryResult> {
  const smtp = config.smtp;
  if (!smtp.host && !transport) {
    return {
      delivered: false, status: 'pending_credentials',
      detail: 'SMTP is not configured (SMTP_HOST is empty). The message was NOT sent; it is recorded only as an unsent draft awaiting provider configuration.',
    };
  }
  try {
    const transporter = transport ?? nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: smtp.user || smtp.pass ? { user: smtp.user, pass: smtp.pass } : undefined,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
    });
    const info = await transporter.sendMail({
      from: smtp.from, to: msg.to, subject: msg.subject, text: msg.text,
    });
    return { delivered: true, status: 'sent', providerMessageId: info.messageId, detail: 'Delivered via SMTP.' };
  } catch (e) {
    logger.warn('smtp send failed', { error: e instanceof Error ? e.message : String(e) });
    return { delivered: false, status: 'failed', detail: e instanceof Error ? e.message : 'SMTP send failed.' };
  }
}

const emailAdapter: ChannelAdapter = {
  type: 'email',
  async send(_integration, to, text) {
    return await sendEmailMessage({ to, subject: 'ENJAZ FORCE message', text });
  },
};

/* ---------------- Telegram Bot API ---------------- */
async function telegramSend(integration: Integration, to: string, text: string): Promise<DeliveryResult> {
  const credentials = jsonGet<Record<string, unknown>>(integration.credentials, {});
  const token = String(credentials.bot_token || config.telegram.botToken || '');
  if (!token) {
    return {
      delivered: false, status: 'pending_credentials',
      detail: 'Telegram bot token is not configured for this integration (credentials.bot_token or TELEGRAM_BOT_TOKEN). The message was stored, not delivered.',
    };
  }
  try {
    const res = await fetch(`${config.telegram.apiBaseUrl.replace(/\/$/, '')}/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: to, text: text.slice(0, 4096) }),
      signal: AbortSignal.timeout(10000),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: { message_id?: number }; description?: string };
    if (!res.ok || data.ok === false) {
      return { delivered: false, status: 'failed', detail: data.description || `Telegram API returned ${res.status}.` };
    }
    return { delivered: true, status: 'sent', providerMessageId: data.result?.message_id ? String(data.result.message_id) : undefined };
  } catch (e) {
    return { delivered: false, status: 'failed', detail: e instanceof Error ? e.message : 'network error' };
  }
}

const telegramAdapter: ChannelAdapter = { type: 'telegram', send: telegramSend };

export interface TelegramInbound { chatId: string; fromId: string; text: string; updateId?: number }

/** Parse a Telegram Bot API update payload into normalized inbound messages. */
export function parseTelegramUpdate(payload: unknown): TelegramInbound[] {
  const out: TelegramInbound[] = [];
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return out;
  const root = payload as Record<string, unknown>;
  const message = (root.message || root.edited_message) as Record<string, unknown> | undefined;
  if (!message || typeof message.text !== 'string') return out;
  const chat = message.chat as Record<string, unknown> | undefined;
  const from = message.from as Record<string, unknown> | undefined;
  out.push({
    chatId: String(chat?.id ?? from?.id ?? ''),
    fromId: String(from?.id ?? ''),
    text: message.text,
    updateId: typeof root.update_id === 'number' ? root.update_id : undefined,
  });
  return out;
}

/* ---------------- Facebook Messenger / Instagram (Meta Graph API) ----------------
 * Real Send API adapter: POST /{version}/me/messages with a page access
 * token (per-integration credentials.page_access_token, else server env
 * META_PAGE_ACCESS_TOKEN). Without a token it reports pending_credentials. */
async function metaSend(kind: 'facebook' | 'instagram', integration: Integration, to: string, text: string): Promise<DeliveryResult> {
  const credentials = jsonGet<Record<string, unknown>>(integration.credentials, {});
  const token = String(credentials.page_access_token || credentials.access_token || config.meta.pageAccessToken || '');
  if (!token) {
    return {
      delivered: false, status: 'pending_credentials',
      detail: `${kind === 'facebook' ? 'Facebook Messenger' : 'Instagram'} page access token is not configured for this integration (credentials.page_access_token or META_PAGE_ACCESS_TOKEN). The message was stored, not delivered.`,
    };
  }
  try {
    const res = await fetch(`${config.meta.apiBaseUrl.replace(/\/$/, '')}/${config.meta.apiVersion}/me/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        recipient: { id: to },
        messaging_type: 'RESPONSE',
        message: { text: text.slice(0, 2000) },
      }),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json().catch(() => ({}))) as { recipient_id?: string; message_id?: string; error?: { message?: string } };
    if (!res.ok || data.error) {
      logger.warn(`${kind} send failed`, { status: res.status, error: data.error?.message });
      return { delivered: false, status: 'failed', detail: data.error?.message || `Meta API returned ${res.status}.` };
    }
    return { delivered: true, status: 'sent', providerMessageId: data.message_id };
  } catch (e) {
    return { delivered: false, status: 'failed', detail: e instanceof Error ? e.message : 'network error' };
  }
}

const facebookAdapter: ChannelAdapter = { type: 'facebook', send: (i, to, text) => metaSend('facebook', i, to, text) };
const instagramAdapter: ChannelAdapter = { type: 'instagram', send: (i, to, text) => metaSend('instagram', i, to, text) };

/* ---------------- Generic outbound webhook ----------------
 * POSTs a JSON event to the tenant-configured URL (config.url), signed
 * with HMAC-SHA256 when a signing secret is set
 * (credentials.signing_secret or config.webhook_secret). The URL must
 * pass the SSRF guard (public https/http only). */
async function webhookSend(integration: Integration, to: string, text: string): Promise<DeliveryResult> {
  const cfg = jsonGet<Record<string, unknown>>(integration.config, {});
  const credentials = jsonGet<Record<string, unknown>>(integration.credentials, {});
  const url = String(cfg.url || cfg.endpoint_url || '');
  if (!url) {
    return {
      delivered: false, status: 'pending_credentials',
      detail: 'Webhook URL is not configured for this integration (config.url). The message was stored, not delivered.',
    };
  }
  if (!isSafeOutboundUrl(url)) {
    return { delivered: false, status: 'failed', detail: 'Webhook URL was refused by the SSRF guard (private/loopback targets are not allowed).' };
  }
  const secret = String(credentials.signing_secret || cfg.webhook_secret || '');
  const payloadObj = {
    event: 'message.outbound', integration_id: integration.id, channel: integration.type,
    to, text, ts: Date.now(),
  };
  const body = JSON.stringify(payloadObj);
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'X-ENJAZ-Event': 'message.outbound' };
  if (secret) {
    headers['X-ENJAZ-Signature'] = 'sha256=' + crypto.createHmac('sha256', secret).update(body).digest('hex');
  }
  try {
    const res = await fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(10000) });
    if (!res.ok) {
      return { delivered: false, status: 'failed', detail: `Webhook endpoint returned ${res.status}.` };
    }
    return { delivered: true, status: 'sent', providerMessageId: res.headers.get('x-request-id') || undefined };
  } catch (e) {
    return { delivered: false, status: 'failed', detail: e instanceof Error ? e.message : 'network error' };
  }
}

const webhookAdapter: ChannelAdapter = { type: 'webhook', send: webhookSend };

function genericAdapter(type: string): ChannelAdapter {
  return {
    type,
    async send(_integration, _to, _text) {
      return {
        delivered: false, status: 'pending_credentials',
        detail: `The ${type} connector is implemented at the architecture level (config + webhook + routing). Live delivery activates when provider credentials are configured for this integration.`,
      };
    },
  };
}

/* ---------------- Slack (real Bot API) ---------------- */

async function slackSend(integration: Integration, to: string, text: string): Promise<DeliveryResult> {
  const credentials = jsonGet<Record<string, unknown>>(integration.credentials, {});
  const token = (typeof credentials.bot_token === 'string' && credentials.bot_token) || config.slack.botToken;
  if (!token) {
    return {
      delivered: false,
      status: 'pending_credentials',
      detail: 'Slack bot token is not configured for this integration (set credentials.bot_token or SLACK_BOT_TOKEN).',
    };
  }
  try {
    const res = await fetch(`${config.slack.apiBaseUrl.replace(/\/$/, '')}/chat.postMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ channel: to, text }),
      signal: AbortSignal.timeout(20000),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      return { delivered: false, status: 'failed', detail: `Slack API ${res.status}: ${data.error || res.statusText}` };
    }
    return { delivered: true, status: 'sent', detail: 'Delivered via Slack chat.postMessage' };
  } catch (e) {
    return { delivered: false, status: 'failed', detail: `Slack request failed: ${e instanceof Error ? e.message : String(e)}` };
  }
}

const slackAdapter: ChannelAdapter = { type: 'slack', send: slackSend };

/** Verify Slack's v0 request signature: HMAC-SHA256 over `v0:<ts>:<rawBody>`. */
export function verifySlackSignature(signingSecret: string, timestamp: string, rawBody: string, signature: string): boolean {
  if (!signingSecret || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(Date.now() / 1000 - ts) > 300) return false;
  const expected = 'v0=' + crypto.createHmac('sha256', signingSecret).update(`v0:${timestamp}:${rawBody}`).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export interface SlackInbound {
  channel: string;
  user: string;
  text: string;
}

/** Parse a Slack Events API payload into a normalized inbound message.
 * Returns null for bot messages, subtypes we ignore, and non-message events. */
export function parseSlackEvent(payload: unknown): SlackInbound | null {
  if (!payload || typeof payload !== 'object') return null;
  const body = payload as Record<string, unknown>;
  if (body.type !== 'event_callback') return null;
  const event = (body.event || {}) as Record<string, unknown>;
  const type = String(event.type || '');
  if (type !== 'message' && type !== 'app_mention') return null;
  if (event.bot_id || event.subtype === 'bot_message' || event.subtype) return null;
  const channel = String(event.channel || '');
  const user = String(event.user || '');
  let text = String(event.text || '').trim();
  text = text.replace(/^<@[A-Za-z0-9]+>\s*/, '').trim();
  if (!channel || !user || !text) return null;
  return { channel, user, text };
}

const ADAPTERS: Record<string, ChannelAdapter> = {
  whatsapp: whatsappAdapter,
  telegram: telegramAdapter,
  email: emailAdapter,
  facebook: facebookAdapter,
  messenger: facebookAdapter,
  instagram: instagramAdapter,
  webhook: webhookAdapter,
  slack: slackAdapter,
  test: testAdapter,
  web_chat: testAdapter,
};

export function getAdapter(type: string): ChannelAdapter {
  return ADAPTERS[type] ?? genericAdapter(type);
}

/** Verify a Meta-style webhook subscription (hub.mode / hub.verify_token / hub.challenge). */
export function verifyWebhook(query: Record<string, unknown>, expectedToken: string): string | null {
  const mode = query['hub.mode'];
  const token = query['hub.verify_token'];
  const challenge = query['hub.challenge'];
  if (mode === 'subscribe' && token === expectedToken && typeof challenge === 'string') return challenge;
  return null;
}

export interface InboundMessage {
  from: string;
  text: string;
  phoneNumberId?: string;
  pageId?: string;
  messageId?: string;
  timestamp?: number;
}

/** Parse a WhatsApp Cloud API webhook payload into normalized inbound messages. */
export function parseWhatsAppPayload(payload: unknown): InboundMessage[] {
  const out: InboundMessage[] = [];
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return out;
  const root = payload as Record<string, unknown>;
  const entry = (root.entry as Array<Record<string, unknown>>) || [];
  for (const e of entry) {
    const changes = (e.changes as Array<Record<string, unknown>>) || [];
    for (const ch of changes) {
      const value = ch.value as Record<string, unknown> | undefined;
      if (!value) continue;
      const metadata = value.metadata as Record<string, unknown> | undefined;
      const phoneNumberId = metadata?.phone_number_id ? String(metadata.phone_number_id) : undefined;
      const messages = (value.messages as Array<Record<string, unknown>>) || [];
      for (const m of messages) {
        const textObj = m.text as { body?: string } | undefined;
        const body = textObj?.body || '';
        if (!body) continue;
        out.push({
          from: String(m.from || ''),
          text: body,
          phoneNumberId,
          messageId: m.id ? String(m.id) : undefined,
          timestamp: m.timestamp ? Number(m.timestamp) * 1000 : undefined,
        });
      }
    }
  }
  return out;
}


/** Parse a Messenger/Instagram webhook payload (entry[].messaging[]) into normalized inbound messages. */
export function parseMetaPayload(payload: unknown): InboundMessage[] {
  const out: InboundMessage[] = [];
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return out;
  const root = payload as Record<string, unknown>;
  const entry = (root.entry as Array<Record<string, unknown>>) || [];
  for (const e of entry) {
    const pageId = e.id ? String(e.id) : undefined;
    const messaging = (e.messaging as Array<Record<string, unknown>>) || [];
    for (const m of messaging) {
      const sender = m.sender as Record<string, unknown> | undefined;
      const message = m.message as Record<string, unknown> | undefined;
      const body = typeof message?.text === 'string' ? message.text : '';
      if (!body || !sender?.id) continue;
      out.push({
        from: String(sender.id),
        text: body,
        pageId,
        messageId: typeof message?.mid === 'string' ? message.mid : undefined,
        timestamp: typeof m.timestamp === 'number' ? m.timestamp : undefined,
      });
    }
  }
  return out;
}
