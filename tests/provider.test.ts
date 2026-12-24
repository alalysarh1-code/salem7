import { describe, it, expect, vi, afterEach } from 'vitest';
import nodemailer from 'nodemailer';
import { analyzeMessage, planForIntent, composeReply, polishWithMeta } from '../src/ai/provider.js';
import { verifyWebhook, parseWhatsAppPayload, parseTelegramUpdate, getAdapter, sendEmailMessage } from '../src/connect/channels.js';
import { config } from '../src/core/config.js';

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
