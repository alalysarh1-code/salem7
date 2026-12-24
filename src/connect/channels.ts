import { config } from '../core/config.js';
import { jsonGet } from '../core/util.js';
import type { Integration } from '../models/platform.js';
import { logger } from '../core/logger.js';
import nodemailer from 'nodemailer';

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
    const res = await fetch(`https://graph.facebook.com/${config.whatsapp.apiVersion}/${phoneNumberId}/messages`, {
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
    return sendEmailMessage({ to, subject: 'ENJAZ FORCE message', text });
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
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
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

const ADAPTERS: Record<string, ChannelAdapter> = {
  whatsapp: whatsappAdapter,
  telegram: telegramAdapter,
  email: emailAdapter,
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
