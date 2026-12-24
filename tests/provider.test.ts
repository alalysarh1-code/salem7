import { describe, it, expect } from 'vitest';
import { analyzeMessage, planForIntent } from '../src/ai/provider.js';
import { verifyWebhook, parseWhatsAppPayload } from '../src/connect/channels.js';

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
