import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Server } from 'node:http';

/*
 * Four-product acceptance suite (scenarios A–H of the ENJAZ directive):
 *  A CRM incl. genuine custom objects + validation rules + related records
 *  B Internal AI Agent (objective task, grounded steps, evaluation, versions)
 *  C Digital Employee in INDEPENDENT mode (no ENJAZ CRM access at all)
 *  D Digital Employee with CRM connected (tools execute for real)
 *  E Automation (approval pause/resume, idempotency, signed webhook)
 *  F Cross-product (message event triggers a workflow)
 *  G Multi-tenant isolation for every new surface
 *  H Resilience honesty (unsafe external call fails, duplicates deduped,
 *    credentials encrypted at rest)
 */

/* Isolated temp DB must be configured BEFORE importing app modules. */
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'enjaz-fp-test-'));
process.env.DATABASE_PATH = path.join(tmpDir, 'test.db');
process.env.DOCUMENTS_PATH = path.join(tmpDir, 'documents');
process.env.SESSION_SECRET = 'test-secret';
process.env.AI_PROVIDER = 'rules';

let server: Server;
let base = '';

class Client {
  cookies = new Map<string, string>();
  async req(method: string, p: string, body?: unknown) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.cookies.size) {
      headers.Cookie = [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
    }
    const res = await fetch(`${base}${p}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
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
  patch(p: string, body?: unknown) { return this.req('PATCH', p, body ?? {}); }
  del(p: string) { return this.req('DELETE', p); }
}

const orgA = new Client();
const orgB = new Client();
let contactA = '';
let analystAgent = '';
let independentSales = '';
let supportAgent = '';

beforeAll(async () => {
  const { createApp } = await import('../src/server.js');
  const { seedPlatformData } = await import('../src/core/seed.js');
  seedPlatformData();
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address() as { port: number };
  base = `http://127.0.0.1:${addr.port}`;
  const ra = await orgA.post('/api/auth/register', {
    name: 'Owner A', email: 'fp-a@example.com', password: 'Password123!', orgName: 'FP Org A',
  });
  expect(ra.status).toBe(201);
  const sub = await orgA.post('/api/billing/subscription', { plan_slug: 'growth' });
  expect(sub.status).toBe(200);
  const rb = await orgB.post('/api/auth/register', {
    name: 'Owner B', email: 'fp-b@example.com', password: 'Password123!', orgName: 'FP Org B',
  });
  expect(rb.status).toBe(201);
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('A — CRM: custom objects, validation rules, related records', () => {
  it('defines a tenant custom object with typed fields and a CRM reference', async () => {
    const c = await orgA.post('/api/crm/contacts', { first_name: 'Sara', last_name: 'Ali', email: 'sara@example.com' });
    expect(c.status).toBe(201);
    contactA = c.data.item.id;

    const obj = await orgA.post('/api/crm/custom-objects', {
      label: 'Shipments',
      layout: { listFields: ['tracking_code', 'weight_kg'] },
      fields: [
        { name: 'tracking_code', label: 'Tracking code', type: 'text', required: true },
        { name: 'weight_kg', label: 'Weight', type: 'number' },
        { name: 'primary_contact', label: 'Customer', type: 'reference', reference: 'contacts' },
      ],
    });
    expect(obj.status).toBe(201);
    expect(obj.data.item.slug).toBe('shipments');
    expect(obj.data.item.layout.listFields).toEqual(['tracking_code', 'weight_kg']);

    const ok = await orgA.post('/api/crm/custom-objects/shipments/records', {
      data: { tracking_code: 'TRK-1', weight_kg: 2.5, primary_contact: contactA },
    });
    expect(ok.status).toBe(201);
    expect(ok.data.item.data.tracking_code).toBe('TRK-1');

    const missing = await orgA.post('/api/crm/custom-objects/shipments/records', { data: { weight_kg: 1 } });
    expect(missing.status).toBe(400);

    const badRef = await orgA.post('/api/crm/custom-objects/shipments/records', {
      data: { tracking_code: 'TRK-2', primary_contact: 'does-not-exist' },
    });
    expect(badRef.status).toBe(400);

    const badType = await orgA.post('/api/crm/custom-objects/shipments/records', {
      data: { tracking_code: 'TRK-3', weight_kg: 'heavy' },
    });
    expect(badType.status).toBe(400);
  });

  it('enforces tenant validation rules on standard CRM records', async () => {
    const rule = await orgA.post('/api/crm/validation-rules', { entity: 'contacts', field: 'email', rule: 'email' });
    expect(rule.status).toBe(201);
    const bad = await orgA.post('/api/crm/contacts', { first_name: 'Bad', email: 'not-an-email' });
    expect(bad.status).toBe(400);
    const del = await orgA.del(`/api/crm/validation-rules/${rule.data.item.id}`);
    expect(del.status).toBe(200);
    const good = await orgA.post('/api/crm/contacts', { first_name: 'Good', email: 'good@example.com' });
    expect(good.status).toBe(201);
  });

  it('returns related records for a contact (leads, opportunities, activities)', async () => {
    const lead = await orgA.post('/api/crm/leads', { contact_id: contactA, source: 'website' });
    expect(lead.status).toBe(201);
    const rel = await orgA.get(`/api/crm/contacts/${contactA}/related`);
    expect(rel.status).toBe(200);
    expect(Array.isArray(rel.data.related.leads)).toBe(true);
    expect(rel.data.related.leads.some((l: any) => l.id === lead.data.item.id)).toBe(true);
    const missing = await orgA.get('/api/crm/contacts/nope-id/related');
    expect(missing.status).toBe(404);
  });
});

describe('B — ENJAZ AI Agents: internal objective execution + evaluation + versions', () => {
  it('installs an ai_agent, activates it, and runs a grounded pipeline task', async () => {
    const inst = await orgA.post('/api/store/templates/data-analyst/install', {
      name: 'Pipeline Analyst (AI Agent)', kind: 'ai_agent',
    });
    expect(inst.status).toBe(201);
    analystAgent = inst.data.agent.id;
    expect(inst.data.agent.kind).toBe('ai_agent');
    const act = await orgA.post(`/api/workforce/agents/${analystAgent}/activate`, {});
    expect(act.data.agent.status).toBe('activated');
    // Least privilege in action: the analyst template has no crm:write, so an
    // admin must explicitly grant it before the agent may create tasks.
    const grant = await orgA.patch(`/api/workforce/agents/${analystAgent}`, {
      permissions: ['report:generate', 'crm:read', 'knowledge:read', 'crm:write'],
    });
    expect(grant.status).toBe(200);

    // One at-risk deal: overdue close, low probability, open stage.
    const opp = await orgA.post('/api/crm/opportunities', {
      name: 'Stale Enterprise Deal', amount: 50000, probability: 10, stage: 'qualification',
      close_date: Date.now() - 7 * 24 * 60 * 60 * 1000,
    });
    expect(opp.status).toBe(201);

    const task = await orgA.post(`/api/workforce/agents/${analystAgent}/task`, {
      objective: 'Analyze the sales pipeline and create follow-up tasks for at-risk deals',
    });
    expect(task.status).toBe(200);
    expect(task.data.steps.some((s: any) => s.tool === 'analyze_pipeline' && s.ok)).toBe(true);
    expect(task.data.steps.some((s: any) => s.tool === 'crm_create_task' && s.ok)).toBe(true);
    const tasks = await orgA.get('/api/crm/tasks?limit=100');
    expect(tasks.data.items.some((t: any) => String(t.title).includes('Stale Enterprise Deal'))).toBe(true);
  });

  it('refuses internal tasks for a non-activated agent', async () => {
    const inst = await orgA.post('/api/store/templates/sales-employee/install', {
      name: 'Draft Agent', kind: 'ai_agent',
    });
    expect(inst.status).toBe(201);
    const task = await orgA.post(`/api/workforce/agents/${inst.data.agent.id}/task`, { objective: 'Analyze pipeline' });
    expect(task.status).toBe(400);
    expect(task.data.blockedReason).toContain('not activated');
  });

  it('evaluates agent behaviour against expected intent/tool cases', async () => {
    const inst2 = await orgA.post('/api/store/templates/customer-support/install', { name: 'Support (AI Agent)', kind: 'ai_agent' });
    expect(inst2.status).toBe(201);
    supportAgent = inst2.data.agent.id;
    const ev = await orgA.post(`/api/workforce/agents/${supportAgent}/evaluate`, {
      cases: [{ input: 'The service is broken and I need help urgently', expect_intent: 'support_issue' }],
    });
    expect(ev.status).toBe(200);
    expect(ev.data.total).toBe(1);
    expect(ev.data.results[0].intent).toBe('support_issue');
  });

  it('snapshots agent versions on configuration change', async () => {
    const before = await orgA.get(`/api/workforce/agents/${analystAgent}/versions`);
    expect(before.status).toBe(200);
    const v0 = before.data.items.length;
    const patch = await orgA.patch(`/api/workforce/agents/${analystAgent}`, {
      config: { instructions: 'Be concise and cite numbers.' },
    });
    expect(patch.status).toBe(200);
    const after = await orgA.get(`/api/workforce/agents/${analystAgent}/versions`);
    expect(after.data.items.length).toBeGreaterThan(v0);
    expect(after.data.current_version).toMatch(/^v\d+$/);
  });
});

describe('C/D — ENJAZ Digital Employees: independent vs CRM-connected', () => {
  it('blocks CRM tools entirely when crm_connected=0 (works without ENJAZ CRM)', async () => {
    const inst = await orgA.post('/api/store/templates/sales-employee/install', {
      name: 'Independent Sales Rep', kind: 'digital_employee', crm_connected: 0,
    });
    expect(inst.status).toBe(201);
    independentSales = inst.data.agent.id;
    expect(inst.data.agent.crm_connected).toBe(0);

    const before = await orgA.get('/api/crm/leads?limit=200');
    const beforeCount = before.data.total ?? before.data.items.length;

    const r = await orgA.post('/api/connect/test-message', {
      agent_id: independentSales, customer_identifier: '+967799900001',
      text: 'I am interested in your product, please create a lead for me', channel: 'test',
    });
    expect(r.status).toBe(200);
    const blocked = (r.data.toolsUsed || []).filter((t: any) => !t.ok && String(t.error || '').includes('CRM not connected'));
    expect(blocked.length).toBeGreaterThan(0);

    const after = await orgA.get('/api/crm/leads?limit=200');
    const afterCount = after.data.total ?? after.data.items.length;
    expect(afterCount).toBe(beforeCount);
  });

  it('executes CRM tools for real once the employee is CRM-connected', async () => {
    const patch = await orgA.patch(`/api/workforce/agents/${independentSales}`, { crm_connected: 1 });
    expect(patch.status).toBe(200);
    expect(patch.data.agent.crm_connected).toBe(1);
    const r = await orgA.post('/api/connect/test-message', {
      agent_id: independentSales, customer_identifier: '+967799900002',
      text: 'I am interested in your product, please create a lead for me', channel: 'test',
    });
    expect(r.status).toBe(200);
    expect((r.data.toolsUsed || []).some((t: any) => t.tool === 'crm_create_lead' && t.ok)).toBe(true);
  });
});

describe('E — ENJAZ Automation: approval pause/resume, idempotency, signed webhook', () => {
  let wfId = '';
  it('pauses at a human-approval step and resumes on approval', async () => {
    const wf = await orgA.post('/api/automation/workflows', {
      name: 'Lead approval flow',
      trigger: { type: 'manual' },
      steps: [
        { type: 'create_lead', title: 'Capture lead', source: 'automation-test' },
        { type: 'request_approval', title: 'Approve follow-up', message: 'Approve creating the follow-up task?' },
        { type: 'create_task', title: 'Follow up automation lead', priority: 'high' },
      ],
      status: 'active',
    });
    expect(wf.status).toBe(201);
    wfId = wf.data.workflow.id;

    const tasksBefore = await orgA.get('/api/crm/tasks?limit=200');
    const countBefore = tasksBefore.data.total ?? tasksBefore.data.items.length;

    const run = await orgA.post(`/api/automation/workflows/${wfId}/run`, {});
    expect(run.status).toBe(200);
    expect(run.data.status).toBe('waiting_approval');

    const mid = await orgA.get('/api/crm/tasks?limit=200');
    expect(mid.data.total ?? mid.data.items.length).toBe(countBefore);

    const approvals = await orgA.get('/api/workforce/approvals?status=pending');
    expect(approvals.status).toBe(200);
    const mine = (approvals.data.items || []).find((a: any) => a.type === 'workflow');
    expect(mine).toBeTruthy();

    const resolved = await orgA.post(`/api/workforce/approvals/${mine.id}/resolve`, { decision: 'approve' });
    expect(resolved.status).toBe(200);
    expect(resolved.data.workflowResume?.status).toBe('success');

    const after = await orgA.get('/api/crm/tasks?limit=200');
    expect(after.data.total ?? after.data.items.length).toBe(countBefore + 1);
  });

  it('deduplicates manual runs with the same idempotency key', async () => {
    const wf = await orgA.post('/api/automation/workflows', {
      name: 'Idempotent lead flow',
      trigger: { type: 'manual' },
      steps: [{ type: 'create_lead', title: 'Lead once', source: 'idem-test' }],
      status: 'active',
    });
    const id = wf.data.workflow.id;
    const r1 = await orgA.post(`/api/automation/workflows/${id}/run`, { idempotency_key: 'delivery-42' });
    const r2 = await orgA.post(`/api/automation/workflows/${id}/run`, { idempotency_key: 'delivery-42' });
    expect(r1.data.runId).toBe(r2.data.runId);
  });

  it('executes a bounded loop step and reports each iteration honestly', async () => {
    const wf = await orgA.post('/api/automation/workflows', {
      name: 'Loop follow-up flow',
      trigger: { type: 'manual' },
      steps: [
        { type: 'loop', title: 'Create three reminders', times: 3, steps: [{ type: 'create_task', title: 'Loop reminder task', priority: 'low' }] },
      ],
      status: 'active',
    });
    expect(wf.status).toBe(201);
    const before = await orgA.get('/api/crm/tasks?limit=300');
    const beforeCount = before.data.total ?? before.data.items.length;
    const run = await orgA.post(`/api/automation/workflows/${wf.data.workflow.id}/run`, {});
    expect(run.status).toBe(200);
    expect(run.data.status).toBe('success');
    const loopEntries = (run.data.log || []).filter((e: any) => e.type === 'loop');
    expect(loopEntries.length).toBe(3);
    expect(loopEntries.every((e: any) => e.status === 'success')).toBe(true);
    const after = await orgA.get('/api/crm/tasks?limit=300');
    expect(after.data.total ?? after.data.items.length).toBe(beforeCount + 3);
  });

  it('accepts a correctly signed webhook and rejects a bad signature', async () => {
    const wf = await orgA.post('/api/automation/workflows', {
      name: 'Inbound webhook flow',
      trigger: { type: 'webhook', webhook_secret: 'whsec_fp_test' },
      steps: [{ type: 'create_lead', title: 'Webhook lead', source: 'webhook-test' }],
      status: 'active',
    });
    const id = wf.data.workflow.id;
    const payload = JSON.stringify({ customer_identifier: 'wh-customer-1' });
    const sign = (body: string) => crypto.createHmac('sha256', 'whsec_fp_test').update(body).digest('hex');

    const bad = await fetch(`${base}/api/automation/webhook/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-enjaz-signature': 'deadbeef', 'x-enjaz-timestamp': String(Date.now()) },
      body: payload,
    });
    expect(bad.status).toBeGreaterThanOrEqual(400);

    const good = await fetch(`${base}/api/automation/webhook/${id}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-enjaz-signature': `sha256=${sign(payload)}`,
        'x-enjaz-timestamp': String(Date.now()),
        'x-enjaz-delivery-id': 'wh-delivery-1',
      },
      body: payload,
    });
    const goodBody = await good.json().catch(() => ({}));
    expect(good.status).toBe(200);
    expect((goodBody as any).status).toBe('success');

    // Replay of the same delivery id must not create a second run.
    const replay = await fetch(`${base}/api/automation/webhook/${id}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-enjaz-signature': `sha256=${sign(payload)}`,
        'x-enjaz-timestamp': String(Date.now()),
        'x-enjaz-delivery-id': 'wh-delivery-1',
      },
      body: payload,
    });
    const replayBody = await replay.json().catch(() => ({}));
    expect((replayBody as any).runId).toBe((goodBody as any).runId);
  });
});

describe('F — Cross-product: a handled customer message triggers automation', () => {
  it('fires message.received workflow after a support conversation', async () => {
    const wf = await orgA.post('/api/automation/workflows', {
      name: 'Post-message follow-up',
      trigger: { type: 'event', event: 'message.received' },
      steps: [{ type: 'create_task', title: 'Review customer conversation', priority: 'normal' }],
      status: 'active',
    });
    expect(wf.status).toBe(201);
    const act = await orgA.post(`/api/workforce/agents/${supportAgent}/activate`, {});
    expect(act.status).toBe(200);

    const r = await orgA.post('/api/connect/test-message', {
      agent_id: supportAgent, customer_identifier: '+967799900003',
      text: 'Hello, I have a question about pricing', channel: 'test',
    });
    expect(r.status).toBe(200);

    // The engine emits the event asynchronously; give the loop a beat.
    await new Promise((res) => setTimeout(res, 1500));
    const tasks = await orgA.get('/api/crm/tasks?limit=200');
    expect(tasks.data.items.some((t: any) => String(t.title).includes('Review customer conversation'))).toBe(true);
  });
});

describe('G — Multi-tenant isolation on the new surfaces', () => {
  it('hides another tenant\u2019s custom objects, agents and workflows', async () => {
    const recs = await orgB.get('/api/crm/custom-objects/shipments/records');
    expect(recs.status).toBe(404);
    const vers = await orgB.get(`/api/workforce/agents/${analystAgent}/versions`);
    expect(vers.status).toBe(404);
    const task = await orgB.post(`/api/workforce/agents/${analystAgent}/task`, { objective: 'Analyze pipeline' });
    expect(task.status).toBe(404);
    const rules = await orgB.get('/api/crm/validation-rules');
    expect(rules.status).toBe(200);
    expect((rules.data.items || []).length).toBe(0);
  });
});

describe('H — Resilience & honesty guards', () => {
  it('fails an unsafe external API step instead of claiming success', async () => {
    const wf = await orgA.post('/api/automation/workflows', {
      name: 'Unsafe API flow',
      trigger: { type: 'manual' },
      steps: [{ type: 'call_api', title: 'Call loopback', url: 'http://127.0.0.1:9/hook', method: 'POST' }],
      status: 'active',
    });
    const run = await orgA.post(`/api/automation/workflows/${wf.data.workflow.id}/run`, {});
    expect(run.status).toBe(200);
    expect(run.data.status).toBe('failed');
  });

  it('stores integration credentials encrypted at rest and decrypts on read', async () => {
    const { createIntegration, getIntegrationById } = await import('../src/models/platform.js');
    const { getDb } = await import('../src/core/db.js');
    const orgs = await orgA.get('/api/auth/me');
    const orgId = orgs.data.org.id;
    const created = await createIntegration(orgId, {
      type: 'whatsapp', provider: 'meta', name: 'WA test',
      credentials: { access_token: 'SUPER-SECRET-TOKEN-123' },
    } as never);
    const raw = await getDb().prepare('SELECT credentials FROM integrations WHERE id = ?').get(created.id) as { credentials: string };
    expect(raw.credentials).not.toContain('SUPER-SECRET-TOKEN-123');
    expect(raw.credentials).toContain('enc:v1:');
    const read = await getIntegrationById(created.id) as unknown as { credentials: string | { access_token?: string } };
    const creds = typeof read.credentials === 'string' ? JSON.parse(read.credentials) : read.credentials;
    expect(creds.access_token).toBe('SUPER-SECRET-TOKEN-123');
  });
});
