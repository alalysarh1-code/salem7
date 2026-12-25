import { describe, it, expect, vi, afterEach } from 'vitest';
import nodemailer from 'nodemailer';
import crypto from 'node:crypto';
import { analyzeMessage, planForIntent, composeReply, polishWithMeta, embedText, embeddingsConfigured } from '../src/ai/provider.js';
import { verifyWebhook, parseWhatsAppPayload, parseTelegramUpdate, parseMetaPayload, getAdapter, sendEmailMessage, verifySlackSignature, parseSlackEvent } from '../src/connect/channels.js';
import { createStripeCheckoutSession, verifyStripeSignature } from '../src/billing/stripe.js';
import { config, validateProductionConfig } from '../src/core/config.js';

describe('intent analysis (bilingual)', () => {
  it('detects English support issues', () => {
    expect(analyzeMessage('I have a problem, it is not working').intent).toBe('support_issue');
  });
  it('detects Arabic support issues', () => {
    expect(analyzeMessage('لدي مشكلة ولا يعمل التطبيق').intent).toBe('support_issue');
  });
  it('detects orders, appointments, pricing and human requests', () => {
    expect(analyzeMessage('Where is my order? tracking please').intent).toBe('order_status');
    expect(analyzeMessage('أريد حجز موعد').intent).toBe('appointment');
    expect(analyzeMessage('How much is the price?').intent).toBe('pricing');
    expect(analyzeMessage('I want to talk to a human representative').intent).toBe('human');
  });
  it('extracts email/phone entities', () => {
    const a = analyzeMessage('contact me at layla@example.com or +967 700 111 222');
    expect(a.entities.email).toBe('layla@example.com');
    expect(a.entities.phone).toContain('967');
  });
  it('plans tools per intent', () => {
    const a = analyzeMessage('I need help, something is broken');
    const plan = planForIntent(a.intent, a, 'broken');
    expect(plan.some((p) => p.tool === 'crm_create_ticket')).toBe(true);
  });
});

describe('whatsapp helpers', () => {
  it('verifies hub challenge only with correct token', () => {
    expect(verifyWebhook({ 'hub.mode': 'subscribe', 'hub.verify_token': 'tok', 'hub.challenge': 'abc' }, 'tok')).toBe('abc');
    expect(verifyWebhook({ 'hub.mode': 'subscribe', 'hub.verify_token': 'bad', 'hub.challenge': 'abc' }, 'tok')).toBeNull();
  });
  it('parses inbound messages', () => {
    const msgs = parseWhatsAppPayload({
      entry: [{ changes: [{ value: { metadata: { phone_number_id: 'PN1' }, messages: [{ from: '123', id: 'm1', text: { body: 'hi' } }] } }] }],
    });
    expect(msgs.length).toBe(1);
    expect(msgs[0].text).toBe('hi');
    expect(msgs[0].phoneNumberId).toBe('PN1');
  });
});


const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
  config.telegram.botToken = '';
  config.smtp.host = '';
  config.ai.openaiApiKey = '';
  config.ai.openaiBaseUrl = 'https://api.openai.com/v1';
  config.ai.provider = 'rules';
  config.meta.pageAccessToken = '';
  config.billing.stripeSecretKey = '';
  config.billing.stripeWebhookSecret = '';
});

describe('telegram helpers & adapter', () => {
  it('parses Telegram updates and ignores non-message payloads', () => {
    const msgs = parseTelegramUpdate({
      update_id: 99,
      message: { message_id: 5, text: 'مرحبا', chat: { id: 4242 }, from: { id: 777 } },
    });
    expect(msgs).toEqual([{ chatId: '4242', fromId: '777', text: 'مرحبا', updateId: 99 }]);
    expect(parseTelegramUpdate({ callback_query: { id: 'x' } })).toEqual([]);
    expect(parseTelegramUpdate(null)).toEqual([]);
  });

  it('reports pending_credentials honestly when no bot token is configured', async () => {
    const integration = { credentials: '{}' } as never;
    const r = await getAdapter('telegram').send(integration, '4242', 'hello');
    expect(r.delivered).toBe(false);
    expect(r.status).toBe('pending_credentials');
  });

  it('posts to the Telegram Bot API with the tenant bot token when configured', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      return new Response(JSON.stringify({ ok: true, result: { message_id: 42 } }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      });
    }) as never;
    const integration = { credentials: JSON.stringify({ bot_token: '123:TESTTOKEN' }) } as never;
    const r = await getAdapter('telegram').send(integration, '4242', 'أهلاً');
    expect(r).toMatchObject({ delivered: true, status: 'sent', providerMessageId: '42' });
    expect(calls[0].url).toBe('https://api.telegram.org/bot123:TESTTOKEN/sendMessage');
    const body = JSON.parse(String(calls[0].init?.body || '{}'));
    expect(body.chat_id).toBe('4242');
    expect(body.text).toBe('أهلاً');
  });
});

describe('email (SMTP) honesty', () => {
  it('never claims delivery when SMTP is not configured', async () => {
    const r = await sendEmailMessage({ to: 'customer@example.com', subject: 'Hi', text: 'Body' });
    expect(r.delivered).toBe(false);
    expect(r.status).toBe('pending_credentials');
    expect(r.detail).toContain('NOT sent');
  });

  it('delivers through a real nodemailer transport when one is configured', async () => {
    const transport = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' });
    const r = await sendEmailMessage({ to: 'customer@example.com', subject: 'Hi', text: 'Body text' }, transport);
    expect(r.delivered).toBe(true);
    expect(r.status).toBe('sent');
    expect(r.providerMessageId).toBeTruthy();
  });

  it('composeReply says the email was NOT sent when the tool failed', () => {
    const a = analyzeMessage('Please send me an email at customer@example.com with the details');
    const reply = composeReply(a, [{ tool: 'send_email', ok: false, error: 'SMTP is not configured' }], {
      agentName: 'Accountant', systemInstruction: null, locale: 'en',
    });
    expect(reply).toContain('NOT been sent');
    expect(reply).not.toContain('sent successfully');
  });
});

describe('LLM polish (mocked OpenAI-compatible endpoint)', () => {
  it('returns rules metadata when provider is rules', async () => {
    const r = await polishWithMeta({ userText: 'hi', draft: 'draft answer', locale: 'en', provider: 'rules' });
    expect(r).toEqual({ text: 'draft answer', providerUsed: 'rules', modelUsed: 'rules-engine' });
  });

  it('uses the configured model, includes filtered history, and reports provider/model', async () => {
    config.ai.openaiApiKey = 'test-key';
    config.ai.openaiBaseUrl = 'https://llm.example.test/v1';
    let sentBody: any = null;
    globalThis.fetch = vi.fn(async (_url: string, init?: RequestInit) => {
      sentBody = JSON.parse(String(init?.body || '{}'));
      return new Response(JSON.stringify({ choices: [{ message: { content: 'Polished reply' } }] }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      });
    }) as never;
    const r = await polishWithMeta({
      userText: 'hello', draft: 'draft', locale: 'en', provider: 'openai', model: 'model-x',
      history: [
        { role: 'system', content: 'should be filtered out' },
        { role: 'user', content: 'earlier question' },
        { role: 'assistant', content: 'earlier answer' },
      ],
    });
    expect(r).toEqual({ text: 'Polished reply', providerUsed: 'openai', modelUsed: 'model-x' });
    expect(sentBody.model).toBe('model-x');
    expect(sentBody.messages.map((m: any) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
  });

  it('blocks private/loopback LLM base URLs via the SSRF guard without calling fetch', async () => {
    config.ai.openaiApiKey = 'test-key';
    config.ai.openaiBaseUrl = 'http://127.0.0.1:11434/v1';
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as never;
    const r = await polishWithMeta({ userText: 'hi', draft: 'safe draft', locale: 'en', provider: 'openai' });
    expect(r.text).toBe('safe draft');
    expect(r.providerUsed).toBe('rules');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('report intent plans both the summary report and a generated document', () => {
    const a = analyzeMessage('Please generate a business report');
    const plan = planForIntent(a.intent, a, 'Please generate a business report');
    expect(plan.map((p) => p.tool)).toContain('generate_report');
    expect(plan.map((p) => p.tool)).toContain('generate_document');
  });
});


describe('meta messenger/instagram adapter + parser', () => {
  it('parses Meta messaging payloads and ignores garbage', () => {
    const msgs = parseMetaPayload({
      object: 'page',
      entry: [{ id: 'PAGE1', messaging: [{ sender: { id: 'psid9' }, timestamp: 1700000000000, message: { mid: 'm1', text: 'مرحبا' } }] }],
    });
    expect(msgs).toEqual([{ from: 'psid9', text: 'مرحبا', pageId: 'PAGE1', messageId: 'm1', timestamp: 1700000000000 }]);
    expect(parseMetaPayload(null)).toEqual([]);
    expect(parseMetaPayload({ entry: [{ messaging: [{ sender: { id: 'x' } }] }] })).toEqual([]);
  });

  it('reports pending_credentials without a page token', async () => {
    const integration = { credentials: '{}', config: '{}' } as never;
    const r = await getAdapter('facebook').send(integration, 'psid1', 'hello');
    expect(r.delivered).toBe(false);
    expect(r.status).toBe('pending_credentials');
    const ri = await getAdapter('instagram').send(integration, 'ig1', 'hello');
    expect(ri.status).toBe('pending_credentials');
  });

  it('posts to the Meta Send API with the tenant page token', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      return new Response(JSON.stringify({ recipient_id: 'psid1', message_id: 'mid_42' }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      });
    }) as never;
    const integration = { credentials: JSON.stringify({ page_access_token: 'PAGE_TOKEN_XYZ' }), config: '{}' } as never;
    const r = await getAdapter('messenger').send(integration, 'psid1', 'أهلاً بك');
    expect(r).toMatchObject({ delivered: true, status: 'sent', providerMessageId: 'mid_42' });
    expect(calls[0].url).toBe('https://graph.facebook.com/v19.0/me/messages');
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe('Bearer PAGE_TOKEN_XYZ');
    const body = JSON.parse(String(calls[0].init?.body || '{}'));
    expect(body.recipient.id).toBe('psid1');
    expect(body.message.text).toBe('أهلاً بك');
  });
});

describe('generic outbound webhook adapter', () => {
  it('reports pending_credentials without a URL', async () => {
    const integration = { credentials: '{}', config: '{}', id: 'int_1', type: 'webhook' } as never;
    const r = await getAdapter('webhook').send(integration, 'target', 'hello');
    expect(r.status).toBe('pending_credentials');
    expect(r.delivered).toBe(false);
  });

  it('refuses loopback URLs via the SSRF guard without calling fetch', async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as never;
    const integration = { credentials: '{}', config: JSON.stringify({ url: 'http://127.0.0.1:9000/hook' }), id: 'int_1', type: 'webhook' } as never;
    const r = await getAdapter('webhook').send(integration, 'target', 'hello');
    expect(r.status).toBe('failed');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('POSTs signed JSON and reports the provider request id', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json', 'x-request-id': 'req-1' } });
    }) as never;
    const integration = {
      credentials: JSON.stringify({ signing_secret: 's3cr3t' }),
      config: JSON.stringify({ url: 'https://hooks.example.test/enjaz' }),
      id: 'int_9', type: 'webhook',
    } as never;
    const r = await getAdapter('webhook').send(integration, 'dest-1', 'payload text');
    expect(r).toMatchObject({ delivered: true, status: 'sent', providerMessageId: 'req-1' });
    const headers = calls[0].init?.headers as Record<string, string>;
    const body = String(calls[0].init?.body || '');
    const expected = 'sha256=' + crypto.createHmac('sha256', 's3cr3t').update(body).digest('hex');
    expect(headers['X-ENJAZ-Signature']).toBe(expected);
    expect(JSON.parse(body)).toMatchObject({ event: 'message.outbound', integration_id: 'int_9', to: 'dest-1', text: 'payload text' });
  });
});

describe('stripe billing adapter', () => {
  it('verifies webhook signatures and rejects tampered/expired ones', () => {
    const secret = 'whsec_test_456';
    const payload = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed' });
    const t = Math.floor(Date.now() / 1000);
    const sig = crypto.createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex');
    const header = `t=${t},v1=${sig}`;
    expect(verifyStripeSignature(payload, header, secret)).toBe(true);
    expect(verifyStripeSignature(payload + 'x', header, secret)).toBe(false);
    expect(verifyStripeSignature(payload, header, 'wrong-secret')).toBe(false);
    const oldT = t - 1000;
    const oldSig = crypto.createHmac('sha256', secret).update(`${oldT}.${payload}`).digest('hex');
    expect(verifyStripeSignature(payload, `t=${oldT},v1=${oldSig}`, secret)).toBe(false);
    expect(verifyStripeSignature(payload, 'garbage', secret)).toBe(false);
  });

  it('creates a checkout session with the configured key (mocked Stripe API)', async () => {
    config.billing.stripeSecretKey = 'sk_test_123';
    let seenUrl = '';
    let seenAuth = '';
    let seenParams: URLSearchParams | null = null;
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      seenUrl = String(url);
      seenAuth = String((init?.headers as Record<string, string>)?.Authorization || '');
      seenParams = new URLSearchParams(String(init?.body || ''));
      return new Response(JSON.stringify({ id: 'cs_1', url: 'https://checkout.stripe.com/c/pay/cs_1' }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      });
    }) as never;
    const s = await createStripeCheckoutSession({
      invoiceId: 'inv_9', orgId: 'org_9', planSlug: 'growth', planName: 'Growth',
      amount: 149, currency: 'USD', successUrl: 'https://app.example/#billing?paid=1', cancelUrl: 'https://app.example/#billing?canceled=1',
    });
    expect(s).toEqual({ id: 'cs_1', url: 'https://checkout.stripe.com/c/pay/cs_1' });
    expect(seenUrl).toBe('https://api.stripe.com/v1/checkout/sessions');
    expect(seenAuth).toBe('Bearer sk_test_123');
    expect(seenParams?.get('mode')).toBe('payment');
    expect(seenParams?.get('metadata[invoice_id]')).toBe('inv_9');
    expect(seenParams?.get('line_items[0][price_data][unit_amount]')).toBe('14900');
  });

  it('refuses to create a session without a secret key (no fake success)', async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as never;
    await expect(createStripeCheckoutSession({
      invoiceId: 'inv_9', orgId: 'org_9', planSlug: 'growth', planName: 'Growth',
      amount: 149, currency: 'USD', successUrl: 'https://x/', cancelUrl: 'https://x/',
    })).rejects.toThrow('not configured');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});


describe('production config validation', () => {
  it('refuses stripe billing without a secret key in production', () => {
    const problems = validateProductionConfig({
      ...config,
      nodeEnv: 'production',
      sessionSecret: 'x'.repeat(40),
      publicBaseUrl: 'https://app.example.test',
      billing: { ...config.billing, provider: 'stripe', stripeSecretKey: '' },
    });
    expect(problems.some((x) => x.field === 'STRIPE_SECRET_KEY')).toBe(true);
    const okProblems = validateProductionConfig({
      ...config,
      nodeEnv: 'production',
      sessionSecret: 'x'.repeat(40),
      publicBaseUrl: 'https://app.example.test',
      billing: { ...config.billing, provider: 'stripe', stripeSecretKey: 'sk_live_example' },
    });
    expect(okProblems.some((x) => x.field === 'STRIPE_SECRET_KEY')).toBe(false);
  });
});

describe('slack adapter & signatures', () => {
  it('posts to chat.postMessage with the bot token; pending without one', async () => {
    config.slack.botToken = '';
    const spy = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    globalThis.fetch = spy as never;
    const integration: any = { credentials: JSON.stringify({ bot_token: 'xoxb-test-token' }), config: '{}' };
    const sent = await getAdapter('slack').send(integration, 'C123', 'Hello from ENJAZ');
    expect(sent.status).toBe('sent');
    expect(sent.delivered).toBe(true);
    const url = String(spy.mock.calls[0][0]);
    expect(url).toBe('https://slack.com/api/chat.postMessage');
    const init = spy.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer xoxb-test-token');
    const body = JSON.parse(String(init.body));
    expect(body.channel).toBe('C123');
    expect(body.text).toBe('Hello from ENJAZ');
    // No token anywhere → honest pending, no network call.
    spy.mockClear();
    const pending = await getAdapter('slack').send({ credentials: '{}', config: '{}' } as any, 'C123', 'hi');
    expect(pending.status).toBe('pending_credentials');
    expect(pending.delivered).toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });

  it('verifies v0 signatures and rejects tampering/expiry', () => {
    const secret = 'slack-secret';
    const ts = String(Math.floor(Date.now() / 1000));
    const raw = '{"type":"url_verification","challenge":"x"}';
    const sig = 'v0=' + crypto.createHmac('sha256', secret).update(`v0:${ts}:${raw}`).digest('hex');
    expect(verifySlackSignature(secret, ts, raw, sig)).toBe(true);
    expect(verifySlackSignature(secret, ts, raw + ' ', sig)).toBe(false);
    expect(verifySlackSignature(secret, String(Math.floor(Date.now() / 1000) - 3600), raw, sig)).toBe(false);
    expect(verifySlackSignature('wrong-secret', ts, raw, sig)).toBe(false);
    expect(verifySlackSignature(secret, ts, raw, '')).toBe(false);
  });

  it('parses Slack events, strips mentions, and ignores bots', () => {
    const msg = parseSlackEvent({ type: 'event_callback', event: { type: 'message', user: 'U1', channel: 'C1', text: 'hello there' } });
    expect(msg).toEqual({ channel: 'C1', user: 'U1', text: 'hello there' });
    const mention = parseSlackEvent({ type: 'event_callback', event: { type: 'app_mention', user: 'U2', channel: 'C2', text: '<@U999> status please' } });
    expect(mention?.text).toBe('status please');
    expect(parseSlackEvent({ type: 'event_callback', event: { type: 'message', bot_id: 'B1', user: 'U1', channel: 'C1', text: 'bot noise' } })).toBeNull();
    expect(parseSlackEvent({ type: 'url_verification', challenge: 'x' })).toBeNull();
    expect(parseSlackEvent(null)).toBeNull();
  });
});

describe('embeddings provider', () => {
  it('embeds via the OpenAI-compatible endpoint when a key is configured', async () => {
    config.ai.openaiApiKey = 'sk-test';
    config.ai.openaiBaseUrl = 'https://api.openai.com/v1';
    expect(embeddingsConfigured()).toBe(true);
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      expect(String(url)).toBe('https://api.openai.com/v1/embeddings');
      expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
      const body = JSON.parse(String(init?.body));
      expect(body.model).toBe('text-embedding-3-small');
      expect(body.input).toContain('warranty');
      return new Response(JSON.stringify({ data: [{ embedding: [0.1, 0.2, 0.3] }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as never;
    await expect(embedText('warranty policy text')).resolves.toEqual([0.1, 0.2, 0.3]);
  });

  it('returns null without a key or with an SSRF-unsafe base URL', async () => {
    config.ai.openaiApiKey = '';
    expect(embeddingsConfigured()).toBe(false);
    await expect(embedText('anything')).resolves.toBeNull();
    config.ai.openaiApiKey = 'sk-test';
    config.ai.openaiBaseUrl = 'http://127.0.0.1:11434/v1';
    expect(embeddingsConfigured()).toBe(false);
    await expect(embedText('anything')).resolves.toBeNull();
    config.ai.openaiBaseUrl = 'https://api.openai.com/v1';
  });
});
