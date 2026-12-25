import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import net from 'node:net';
import type { Server } from 'node:http';

/*
 * Real PostgreSQL runtime integration test.
 *
 * Boots an actual PostgreSQL engine (PGlite — the real PostgreSQL compiled
 * to WASM) behind its TCP wire-protocol socket server, points DATABASE_URL
 * at it, initializes the app in PostgreSQL runtime mode (migrations applied
 * over the wire), and then drives the full product surface over HTTP:
 * registration, CRM CRUD, custom objects + validation, internal AI Agent
 * tasks, Digital Employee CRM independence, and automation approval flows.
 * Persistence is verified through a SEPARATE raw pg connection, proving the
 * data round-trips through PostgreSQL itself — not an in-process stand-in.
 * This is the runtime proof the directive demands (migrations alone do not
 * count).
 */

let server: Server;
let base = '';
let pgPort = 0;
let pgChild: import('node:child_process').ChildProcess | null = null;

async function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address() as { port: number };
      srv.close(() => resolve(addr.port));
    });
  });
}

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
let contactId = '';
let analystId = '';

async function rawPgQuery(sql: string, params: unknown[] = []) {
  const { Pool } = await import('pg');
  const pool = new Pool({ connectionString: `postgres://postgres:postgres@127.0.0.1:${pgPort}/postgres` });
  try {
    const res = await pool.query(sql, params);
    return res.rows;
  } finally {
    await pool.end();
  }
}

beforeAll(async () => {
  pgPort = await freePort();
  // Real PostgreSQL (PGlite) over TCP, in a plain-Node child process.
  const { spawn } = await import('node:child_process');
  const child = spawn(process.execPath, ['tests/pg-socket-server.mjs', String(pgPort)], { stdio: ['ignore', 'pipe', 'pipe'] });
  pgChild = child;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('pg socket server start timeout')), 30000);
    child.stdout.on('data', (chunk: Buffer) => {
      if (String(chunk).includes('READY')) { clearTimeout(timer); resolve(); }
    });
    child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`pg socket server exited early (${code})`)); });
  });

  process.env.DATABASE_URL = `postgres://postgres:postgres@127.0.0.1:${pgPort}/postgres`;
  process.env.SESSION_SECRET = 'pg-runtime-test-secret';
  process.env.AI_PROVIDER = 'rules';
  process.env.PG_POOL_MAX = '10';

  const { initPostgresRuntime } = await import('../src/core/postgres.js');
  const { setDbImpl, dbHealth } = await import('../src/core/db.js');
  const impl = await initPostgresRuntime();
  expect(impl).toBeTruthy();
  setDbImpl(impl!);
  const health = await dbHealth();
  expect(health).toMatchObject({ ok: true, engine: 'postgres' });

  const { seedPlatformData } = await import('../src/core/seed.js');
  await seedPlatformData();
  const { createApp } = await import('../src/server.js');
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address() as { port: number };
  base = `http://127.0.0.1:${addr.port}`;

  const ready = await fetch(`${base}/api/ready`).then((r) => r.json());
  expect(ready.status).toBe('ready');
  expect(ready.postgres.configured).toBe(true);
  expect(ready.postgres.ok).toBe(true);
});

afterAll(async () => {
  try {
    const { closePgPool } = await import('../src/core/postgres.js');
    await closePgPool();
  } catch { /* ignore */ }
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (pgChild) { pgChild.kill('SIGTERM'); pgChild = null; }
});

describe('PostgreSQL runtime: identity + tenant isolation over the wire', () => {
  it('registers organizations and persists them in PostgreSQL (verified via raw pg)', async () => {
    const ra = await orgA.post('/api/auth/register', {
      name: 'PG Owner A', email: 'pg-a@example.com', password: 'Password123!', orgName: 'PG Org A',
    });
    expect(ra.status).toBe(201);
    const rb = await orgB.post('/api/auth/register', {
      name: 'PG Owner B', email: 'pg-b@example.com', password: 'Password123!', orgName: 'PG Org B',
    });
    expect(rb.status).toBe(201);

    const users = await rawPgQuery('SELECT email FROM users WHERE email LIKE $1 ORDER BY email', ['pg-%@example.com']);
    expect(users.map((r: any) => r.email)).toEqual(['pg-a@example.com', 'pg-b@example.com']);
    const orgs = await rawPgQuery('SELECT slug FROM organizations WHERE slug IN ($1, $2) ORDER BY slug', ['pg-org-a', 'pg-org-b']);
    expect(orgs.length).toBe(2);
  });
});

describe('PostgreSQL runtime: CRM CRUD + custom objects + validation', () => {
  it('creates/reads CRM records through the pg pool and enforces tenant isolation', async () => {
    const sub = await orgA.post('/api/billing/subscription', { plan_slug: 'growth' });
    expect(sub.status).toBe(200);

    const company = await orgA.post('/api/crm/companies', { name: 'PG Acme', industry: 'Retail' });
    expect(company.status).toBe(201);
    const contact = await orgA.post('/api/crm/contacts', {
      first_name: 'Omar', last_name: 'PG', email: 'omar@pg.example', company_id: company.data.item.id,
    });
    expect(contact.status).toBe(201);
    contactId = contact.data.item.id;

    const list = await orgA.get('/api/crm/contacts?search=omar@pg.example');
    expect(list.status).toBe(200);
    expect(list.data.items.some((c: any) => c.id === contactId)).toBe(true);

    const cross = await orgB.get(`/api/crm/contacts/${contactId}`);
    expect(cross.status).toBe(404);

    const rows = await rawPgQuery('SELECT id, email FROM contacts WHERE id = $1', [contactId]);
    expect(rows.length).toBe(1);
    expect(rows[0].email).toBe('omar@pg.example');
  });

  it('handles concurrent inserts through the pool without loss or duplication', async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => orgA.post('/api/crm/contacts', { first_name: `Bulk${i}`, email: `bulk${i}@pg.example` })),
    );
    expect(results.every((r) => r.status === 201)).toBe(true);
    const ids = new Set(results.map((r) => r.data.item.id));
    expect(ids.size).toBe(10);
    const rows = await rawPgQuery("SELECT COUNT(*)::int AS c FROM contacts WHERE email LIKE 'bulk%@pg.example'");
    expect(Number(rows[0].c)).toBe(10);
  });

  it('defines custom objects and enforces validation rules on PostgreSQL', async () => {
    const obj = await orgA.post('/api/crm/custom-objects', {
      label: 'PgShipments',
      fields: [
        { name: 'tracking_code', label: 'Tracking', type: 'text', required: true },
        { name: 'primary_contact', label: 'Customer', type: 'reference', reference: 'contacts' },
      ],
    });
    expect(obj.status).toBe(201);
    const rec = await orgA.post('/api/crm/custom-objects/pgshipments/records', {
      data: { tracking_code: 'TRK-PG-1', primary_contact: contactId },
    });
    expect(rec.status).toBe(201);
    const badRef = await orgA.post('/api/crm/custom-objects/pgshipments/records', {
      data: { tracking_code: 'TRK-PG-2', primary_contact: 'nope' },
    });
    expect(badRef.status).toBe(400);

    const rule = await orgA.post('/api/crm/validation-rules', { entity: 'contacts', field: 'email', rule: 'email' });
    expect(rule.status).toBe(201);
    const bad = await orgA.post('/api/crm/contacts', { first_name: 'Bad', email: 'not-an-email' });
    expect(bad.status).toBe(400);
    await orgA.del(`/api/crm/validation-rules/${rule.data.item.id}`);

    const rows = await rawPgQuery('SELECT slug FROM custom_objects WHERE org_id IN (SELECT id FROM organizations WHERE slug = $1)', ['pg-org-a']);
    expect(rows.length).toBe(1);
  });
});

describe('PostgreSQL runtime: AI Agent tasks + employee independence + automation approval', () => {
  it('runs an internal AI Agent pipeline task with real tool execution on PostgreSQL', async () => {
    const inst = await orgA.post('/api/store/templates/data-analyst/install', { name: 'PG Analyst', kind: 'ai_agent' });
    expect(inst.status).toBe(201);
    analystId = inst.data.agent.id;
    const act = await orgA.post(`/api/workforce/agents/${analystId}/activate`, {});
    expect(act.data.agent.status).toBe('activated');
    const grant = await orgA.patch(`/api/workforce/agents/${analystId}`, {
      permissions: ['report:generate', 'crm:read', 'knowledge:read', 'crm:write'],
    });
    expect(grant.status).toBe(200);

    const opp = await orgA.post('/api/crm/opportunities', {
      name: 'PG Stale Deal', amount: 42000, probability: 8, stage: 'qualification',
      close_date: Date.now() - 3 * 24 * 60 * 60 * 1000,
    });
    expect(opp.status).toBe(201);

    const task = await orgA.post(`/api/workforce/agents/${analystId}/task`, {
      objective: 'Analyze the sales pipeline and create follow-up tasks for at-risk deals',
    });
    expect(task.status).toBe(200);
    expect(task.data.steps.some((s: any) => s.tool === 'analyze_pipeline' && s.ok)).toBe(true);
    expect(task.data.steps.some((s: any) => s.tool === 'crm_create_task' && s.ok)).toBe(true);

    const rows = await rawPgQuery("SELECT title FROM tasks WHERE title LIKE '%PG Stale Deal%'");
    expect(rows.length).toBeGreaterThanOrEqual(1);
  });

  it('blocks CRM tools for an independent digital employee (PostgreSQL state unchanged)', async () => {
    const inst = await orgA.post('/api/store/templates/sales-employee/install', {
      name: 'PG Independent', kind: 'digital_employee', crm_connected: 0,
    });
    expect(inst.status).toBe(201);
    const before = await rawPgQuery('SELECT COUNT(*)::int AS c FROM leads');
    const r = await orgA.post('/api/connect/test-message', {
      agent_id: inst.data.agent.id, customer_identifier: '+967211100001',
      text: 'I am interested, please create a lead for me', channel: 'test',
    });
    expect(r.status).toBe(200);
    expect((r.data.toolsUsed || []).some((t: any) => !t.ok && String(t.error || '').includes('CRM not connected'))).toBe(true);
    const after = await rawPgQuery('SELECT COUNT(*)::int AS c FROM leads');
    expect(Number(after[0].c)).toBe(Number(before[0].c));
  });

  it('pauses and resumes an automation approval flow on PostgreSQL', async () => {
    const wf = await orgA.post('/api/automation/workflows', {
      name: 'PG approval flow',
      trigger: { type: 'manual' },
      steps: [
        { type: 'create_lead', title: 'PG lead', source: 'pg-test' },
        { type: 'request_approval', title: 'Approve?', message: 'Approve task creation?' },
        { type: 'create_task', title: 'PG approved follow-up', priority: 'high' },
      ],
      status: 'active',
    });
    expect(wf.status).toBe(201);
    const run = await orgA.post(`/api/automation/workflows/${wf.data.workflow.id}/run`, {});
    expect(run.data.status).toBe('waiting_approval');

    const approvals = await orgA.get('/api/workforce/approvals?status=pending');
    const mine = (approvals.data.items || []).find((a: any) => a.type === 'workflow');
    expect(mine).toBeTruthy();
    const resolved = await orgA.post(`/api/workforce/approvals/${mine.id}/resolve`, { decision: 'approve' });
    expect(resolved.data.workflowResume?.status).toBe('success');

    const rows = await rawPgQuery("SELECT status FROM workflow_runs WHERE workflow_id = $1 ORDER BY started_at DESC LIMIT 1", [wf.data.workflow.id]);
    expect(rows[0].status).toBe('success');
    const tasks = await rawPgQuery("SELECT id FROM tasks WHERE title = 'PG approved follow-up'");
    expect(tasks.length).toBe(1);
  });
});
