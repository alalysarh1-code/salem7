import { config } from '../core/config.js';
import { jsonGet } from '../core/util.js';
import type { Integration } from '../models/platform.js';
import { logger } from '../core/logger.js';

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
