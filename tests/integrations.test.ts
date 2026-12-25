import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import crypto from 'node:crypto';
import type { Server } from 'node:http';

/*
 * External-integration tests against protocol-faithful LOCAL stand-ins.
 *
 * A loopback HTTP server implements the exact request/response shapes of
 * the real vendor APIs — Meta WhatsApp Cloud API, Telegram Bot API, Slack
 * Web API, Meta Send API (Messenger), Stripe Checkout + webhooks,
 * OpenAI-compatible chat completions + embeddings — and a minimal SMTP
 * server implements the wire dialogue nodemailer speaks. The app's real
 * adapters and HTTP layers run against them (base URLs are env-configurable,
 * and ALLOW_PRIVATE_OUTBOUND_URLS permits loopback in this test process).
 *
 * Honesty boundary: these tests prove OUR client code (auth headers,
 * payloads, response parsing, error mapping, webhook verification)
 * against faithful protocol doubles. They do NOT prove the live vendor
 * services — that requires real vendor credentials, which are not
 * available here. Nothing below claims a live-service pass.
 */

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'enjaz-integ-'));

let server: Server;
let mockHttp: Server;
let smtpServer: net.Server;
let base = '';
let orgId = '';

interface SeenRequest { method: string; url: string; headers: http.IncomingHttpHeaders; body: string }
const seen: SeenRequest[] = [];
const smtpMessages: string[] = [];

class Client {
  cookies = new Map<string, string>();
  async req(method: string, p: string, body?: unknown, rawHeaders?: Record<string, string>) {
    const headers: Record<string, string> = { ...(rawHeaders || {}) };
    if (this.cookies.size) headers.Cookie = [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
    const isRaw = typeof body === 'string';
    if (body !== undefined && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${base}${p}`, {
      method, headers,
      body: body !== undefined ? (isRaw ? (body as string) : JSON.stringify(body)) : undefined,
    });
    const setCookies = (res.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
    for (const sc of setCookies) {
      const [pair] = sc.split(';');
      const idx = pair.indexOf('=');
      if (idx > 0) this.cookies.set(pair.slice(0, idx).trim(), pair.slice(idx + 1).trim());
    }
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data: data as Record<string, any> };
  }
  get(p: string) { return this.req('GET', p); }
  post(p: string, body?: unknown) { return this.req('POST', p, body ?? {}); }
}
const org = new Client();

function startMockHttp(): Promise<number> {
  return new Promise((resolve) => {
    mockHttp = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c) => chunks.push(c as Buffer));
      req.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        const url = req.url || '';
        seen.push({ method: req.method || '', url, headers: req.headers, body });
        const send = (status: number, obj: unknown) => {
          res.writeHead(status, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(obj));
        };
        // Meta Send API (Messenger/Instagram) must match before the WhatsApp
        // pattern (whose phone segment would otherwise swallow "me").
        if (req.method === 'POST' && /^\/v[\d.]+\/me\/messages$/.test(url)) {
          return send(200, { recipient_id: 'user-1', message_id: 'mid.mock1' });
        }
        // Meta WhatsApp Cloud API: POST /{version}/{phone_number_id}/messages
        const waMatch = url.match(/^\/v[\d.]+\/([^/]+)\/messages$/);
        if (req.method === 'POST' && waMatch) {
          if (waMatch[1] === 'BADPHONE') return send(400, { error: { message: 'Invalid OAuth access token.', type: 'OAuthException', code: 190 } });
          return send(200, { messaging_product: 'whatsapp', contacts: [{ input: '967770000111', wa_id: '967770000111' }], messages: [{ id: 'wamid.mock123' }] });
        }
        // Telegram Bot API: POST /bot{token}/sendMessage
        if (req.method === 'POST' && /^\/bot[^/]+\/sendMessage$/.test(url)) {
          return send(200, { ok: true, result: { message_id: 777, chat: { id: 555 }, text: 'mock' } });
        }
        // Slack Web API: POST /api/chat.postMessage
        if (req.method === 'POST' && url === '/api/chat.postMessage') {
          return send(200, { ok: true, channel: 'C123', ts: '1700000000.1' });
        }
        // Stripe: POST /v1/checkout/sessions
        if (req.method === 'POST' && url === '/v1/checkout/sessions') {
          return send(200, { id: 'cs_test_mock123', object: 'checkout.session', url: 'https://checkout.stripe.com/pay/cs_test_mock123', payment_status: 'unpaid', status: 'open' });
        }
        // OpenAI-compatible chat completions
        if (req.method === 'POST' && url === '/v1/chat/completions') {
          return send(200, {
            id: 'chatcmpl-mock', object: 'chat.completion', model: 'mock-model',
            choices: [{ index: 0, message: { role: 'assistant', content: 'Mock polished reply from the local OpenAI-compatible server.' }, finish_reason: 'stop' }],
          });
        }
        // OpenAI-compatible embeddings
        if (req.method === 'POST' && url === '/v1/embeddings') {
          return send(200, { object: 'list', data: [{ object: 'embedding', index: 0, embedding: [0.1, 0.2, 0.3, 0.4] }], model: 'mock-embedding' });
        }
        return send(404, { error: `mock: no route for ${req.method} ${url}` });
      });
    });
    mockHttp.listen(0, '127.0.0.1', () => {
      resolve((mockHttp.address() as { port: number }).port);
    });
  });
}

function startSmtp(): Promise<number> {
  return new Promise((resolve) => {
    smtpServer = net.createServer((socket) => {
      socket.write('220 mock-smtp ESMTP ready\r\n');
      let buf = '';
      let inData = false;
      let dataBuf = '';
      socket.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        let idx: number;
        while ((idx = buf.indexOf('\r\n')) >= 0) {
          const line = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          const upper = line.toUpperCase();
          if (inData) {
            if (line === '.') {
              inData = false;
              smtpMessages.push(dataBuf);
              dataBuf = '';
              socket.write('250 OK: message queued\r\n');
            } else {
              dataBuf += line + '\n';
            }
            continue;
          }
          if (upper.startsWith('EHLO') || upper.startsWith('HELO')) socket.write('250-mock-smtp greets you\r\n250 OK\r\n');
          else if (upper.startsWith('MAIL FROM')) socket.write('250 OK\r\n');
          else if (upper.startsWith('RCPT TO')) socket.write('250 OK\r\n');
          else if (upper.startsWith('DATA')) { inData = true; dataBuf = ''; socket.write('354 End data with <CR><LF>.<CR><LF>\r\n'); }
          else if (upper.startsWith('QUIT')) { socket.write('221 Bye\r\n'); socket.end(); }
          else socket.write('250 OK\r\n');
        }
      });
      socket.on('error', () => { /* client went away */ });
    });
    smtpServer.listen(0, '127.0.0.1', () => resolve((smtpServer.address() as { port: number }).port));
  });
}

function fakeIntegration(type: string, config: Record<string, unknown>, credentials: Record<string, unknown>) {
  return {
    id: 'int_mock', org_id: orgId, type, name: 'mock', status: 'active',
    config: JSON.stringify(config), credentials: JSON.stringify(credentials),
  } as any;
}
function lastSeen(urlIncludes: string): SeenRequest {
  const hits = seen.filter((r) => r.url.includes(urlIncludes));
  if (!hits.length) throw new Error(`mock saw no request matching ${urlIncludes}`);
  return hits[hits.length - 1];
}

beforeAll(async () => {
  const mockPort = await startMockHttp();
  const smtpPort = await startSmtp();
  const mockBase = `http://127.0.0.1:${mockPort}`;
  process.env.DATABASE_PATH = path.join(tmpDir, 'test.db');
  process.env.DOCUMENTS_PATH = path.join(tmpDir, 'documents');
  process.env.SESSION_SECRET = 'test-secret';
  process.env.AI_PROVIDER = 'openai';
  process.env.OPENAI_API_KEY = 'sk-mock-test';
  process.env.OPENAI_BASE_URL = `${mockBase}/v1`;
  process.env.OPENAI_MODEL = 'mock-model';
  process.env.WHATSAPP_ACCESS_TOKEN = 'mock-wa-token';
  delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  process.env.WHATSAPP_API_BASE_URL = mockBase;
  process.env.TELEGRAM_API_BASE_URL = mockBase;
  process.env.META_API_BASE_URL = mockBase;
  process.env.SLACK_API_BASE_URL = `${mockBase}/api`;
  process.env.STRIPE_API_BASE_URL = mockBase;
  process.env.BILLING_PROVIDER = 'stripe';
  process.env.STRIPE_SECRET_KEY = 'sk_test_mock_123';
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_mock_123';
  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_PORT = String(smtpPort);
  process.env.SMTP_SECURE = 'false';
  process.env.SMTP_FROM = 'ENJAZ FORCE <no-reply@enjaz.force>';
  process.env.ALLOW_PRIVATE_OUTBOUND_URLS = 'true';

  const { createApp } = await import('../src/server.js');
  const { seedPlatformData } = await import('../src/core/seed.js');
  await seedPlatformData();
  const app = createApp();
  await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', () => resolve()); });
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  const r = await org.post('/api/auth/register', {
    name: 'Integ Owner', email: 'integ@example.com', password: 'Password123!', orgName: 'Integ Org',
  });
  expect(r.status).toBe(201);
  orgId = r.data.org.id;
}, 120000);

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (mockHttp) await new Promise<void>((resolve) => mockHttp.close(() => resolve()));
  if (smtpServer) await new Promise<void>((resolve) => smtpServer.close(() => resolve()));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('channel adapters against protocol-faithful mocks', () => {
  it('WhatsApp: sends Cloud API payload with bearer auth and returns provider id', async () => {
    const { getAdapter } = await import('../src/connect/channels.js');
    const int = fakeIntegration('whatsapp', { phone_number_id: '12345' }, {});
    const res = await getAdapter('whatsapp').send(int, '+967 770 000 111', 'Hello via mock WhatsApp');
    expect(res.status).toBe('sent');
    expect(res.delivered).toBe(true);
    expect(res.providerMessageId).toBe('wamid.mock123');
    const req = lastSeen('/12345/messages');
    expect(req.headers.authorization).toBe('Bearer mock-wa-token');
    const body = JSON.parse(req.body);
    expect(body.messaging_product).toBe('whatsapp');
    expect(body.to).toBe('967770000111');
    expect(body.text.body).toBe('Hello via mock WhatsApp');
  });

  it('WhatsApp: maps a provider 400 to a failed delivery (no fake success)', async () => {
    const { getAdapter } = await import('../src/connect/channels.js');
    const int = fakeIntegration('whatsapp', { phone_number_id: 'BADPHONE' }, {});
    const res = await getAdapter('whatsapp').send(int, '967770000111', 'hi');
    expect(res.status).toBe('failed');
    expect(res.delivered).toBe(false);
  });

  it('WhatsApp: without a phone number id it honestly reports pending_credentials', async () => {
    const { getAdapter } = await import('../src/connect/channels.js');
    const int = fakeIntegration('whatsapp', {}, {});
    const res = await getAdapter('whatsapp').send(int, '967770000111', 'hi');
    expect(res.status).toBe('pending_credentials');
    expect(res.delivered).toBe(false);
  });

  it('Telegram: posts to the bot endpoint with the integration token', async () => {
    const { getAdapter } = await import('../src/connect/channels.js');
    const int = fakeIntegration('telegram', {}, { bot_token: '111:mock-token' });
    const res = await getAdapter('telegram').send(int, '555', 'Ping from ENJAZ');
    expect(res.status).toBe('sent');
    expect(res.providerMessageId).toBe('777');
    const req = lastSeen('/bot111:mock-token/sendMessage');
    const body = JSON.parse(req.body);
    expect(body.chat_id).toBe('555');
    expect(body.text).toBe('Ping from ENJAZ');
  });

  it('Slack: posts chat.postMessage with the bot token', async () => {
    const { getAdapter } = await import('../src/connect/channels.js');
    const int = fakeIntegration('slack', {}, { bot_token: 'xoxb-mock' });
    const res = await getAdapter('slack').send(int, '#general', 'Deploys done');
    expect(res.status).toBe('sent');
    const req = lastSeen('/api/chat.postMessage');
    expect(req.headers.authorization).toBe('Bearer xoxb-mock');
    const body = JSON.parse(req.body);
    expect(body.channel).toBe('#general');
    expect(body.text).toBe('Deploys done');
  });

  it('Messenger (Meta Send API): posts recipient + message and returns message id', async () => {
    const { getAdapter } = await import('../src/connect/channels.js');
    const int = fakeIntegration('facebook', {}, { page_access_token: 'mock-page-token' });
    const res = await getAdapter('facebook').send(int, 'user-1', 'Hello there');
    expect(res.status).toBe('sent');
    expect(res.providerMessageId).toBe('mid.mock1');
    const req = lastSeen('/me/messages');
    expect(req.headers.authorization).toBe('Bearer mock-page-token');
    const body = JSON.parse(req.body);
    expect(body.recipient.id).toBe('user-1');
    expect(body.message.text).toBe('Hello there');
  });

  it('SMTP: delivers a real message through the SMTP wire dialogue', async () => {
    const { sendEmailMessage } = await import('../src/connect/channels.js');
    const before = smtpMessages.length;
    const res = await sendEmailMessage({ to: 'buyer@example.com', subject: 'Invoice ready', text: 'Your ENJAZ invoice is ready.' });
    expect(res.status).toBe('sent');
    expect(res.delivered).toBe(true);
    expect(smtpMessages.length).toBe(before + 1);
    const captured = smtpMessages[smtpMessages.length - 1];
    expect(captured).toContain('buyer@example.com');
    expect(captured).toContain('Invoice ready');
    expect(captured).toContain('Your ENJAZ invoice is ready.');
  });
});

describe('OpenAI-compatible provider against a local mock', () => {
  it('polishes a draft via chat completions with the configured key/model', async () => {
    const { polishWithMeta, embeddingsConfigured } = await import('../src/ai/provider.js');
    expect(embeddingsConfigured()).toBe(true);
    const r = await polishWithMeta({ userText: 'hello', draft: 'original draft', locale: 'en', provider: 'openai' });
    expect(r.providerUsed).toBe('openai');
    expect(r.modelUsed).toBe('mock-model');
    expect(r.text).toContain('Mock polished reply');
    const req = lastSeen('/v1/chat/completions');
    expect(req.headers.authorization).toBe('Bearer sk-mock-test');
    const body = JSON.parse(req.body);
    expect(body.model).toBe('mock-model');
    expect(JSON.stringify(body.messages)).toContain('original draft');
  });

  it('embeds text via the embeddings endpoint', async () => {
    const { embedText } = await import('../src/ai/provider.js');
    const emb = await embedText('hello world');
    expect(emb).toEqual([0.1, 0.2, 0.3, 0.4]);
    expect(lastSeen('/v1/embeddings').headers.authorization).toBe('Bearer sk-mock-test');
  });
});

describe('Stripe billing against a local mock + signed webhook route', () => {
  it('creates a checkout session with the right form fields', async () => {
    const { createStripeCheckoutSession } = await import('../src/billing/stripe.js');
    const s = await createStripeCheckoutSession({
      invoiceId: 'inv_1', orgId: 'org_x', planSlug: 'growth', planName: 'Growth',
      amount: 149, currency: 'USD', successUrl: 'https://app.example/ok', cancelUrl: 'https://app.example/no',
    });
    expect(s.id).toBe('cs_test_mock123');
    expect(s.url).toContain('checkout.stripe.com');
    const req = lastSeen('/v1/checkout/sessions');
    expect(req.headers.authorization).toBe('Bearer sk_test_mock_123');
    const form = new URLSearchParams(req.body);
    expect(form.get('metadata[invoice_id]')).toBe('inv_1');
    expect(form.get('line_items[0][price_data][unit_amount]')).toBe('14900');
    expect(form.get('mode')).toBe('payment');
  });

  it('full HTTP flow: subscribe -> checkout -> signed webhook marks invoice paid; bad signature rejected', async () => {
    const sub = await org.post('/api/billing/subscription', { plan_slug: 'growth' });
    expect(sub.status).toBe(200);
    expect(String(sub.data.checkout_url)).toContain('cs_test_mock123');
    const invoiceId = String(sub.data.invoice.id);

    const sign = (raw: string) => {
      const ts = String(Math.floor(Date.now() / 1000));
      const sig = crypto.createHmac('sha256', 'whsec_mock_123').update(`${ts}.${raw}`).digest('hex');
      return `t=${ts},v1=${sig}`;
    };
    const payload = JSON.stringify({
      id: 'evt_mock', type: 'checkout.session.completed',
      data: { object: { id: 'cs_test_mock123', metadata: { invoice_id: invoiceId, org_id: orgId } } },
    });

    const bad = await org.req('POST', '/api/billing/webhooks/stripe', payload, { 'stripe-signature': 't=1,v1=deadbeef' });
    expect(bad.status).toBe(400);

    const before = await org.get('/api/billing/invoices');
    const invBefore = (before.data.items || []).find((i: any) => String(i.id) === invoiceId);
    expect(invBefore.status).toBe('draft');

    const good = await org.req('POST', '/api/billing/webhooks/stripe', payload, { 'stripe-signature': sign(payload) });
    expect(good.status).toBe(200);
    expect(good.data.received).toBe(true);

    const after = await org.get('/api/billing/invoices');
    const invAfter = (after.data.items || []).find((i: any) => String(i.id) === invoiceId);
    expect(invAfter.status).toBe('paid');
  });
});

describe('automation send_webhook step delivers through a real adapter (mock-backed)', () => {
  it('runs a workflow whose send_webhook step posts to Telegram via the integration', async () => {
    const created = await org.post('/api/connect/integrations', {
      type: 'telegram', name: 'TG Mock', config: {}, credentials: { bot_token: '222:mock-token' },
    });
    expect(created.status).toBe(201);
    const integrationId = created.data.integration.id;

    const wf = await org.post('/api/automation/workflows', {
      name: 'Telegram ping flow', trigger: { type: 'manual' }, status: 'active',
      steps: [{ type: 'send_webhook', title: 'Ping telegram', integration_id: integrationId, to: '999', text: 'Automation ping from ENJAZ' }],
    });
    expect(wf.status).toBe(201);
    const run = await org.post(`/api/automation/workflows/${wf.data.workflow.id}/run`, {});
    expect(run.data.status).toBe('success');
    expect(JSON.stringify(run.data.log)).toContain('Delivery via telegram: sent');
    const req = lastSeen('/bot222:mock-token/sendMessage');
    expect(JSON.parse(req.body).text).toBe('Automation ping from ENJAZ');
  });
});
