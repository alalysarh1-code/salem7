import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';

/*
 * Automation graph-mode tests: workflows saved by the visual builder carry
 * node ids + explicit links (next / next_true / next_false) and must execute
 * through the real backend engine by following those links — conditions
 * branch, loops repeat, approvals pause/resume at the right node — while
 * invalid graphs are rejected at save time and legacy array-order workflows
 * keep working unchanged.
 */

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'enjaz-graph-'));
process.env.DATABASE_PATH = path.join(tmpDir, 'test.db');
process.env.DOCUMENTS_PATH = path.join(tmpDir, 'documents');
process.env.SESSION_SECRET = 'test-secret';
process.env.AI_PROVIDER = 'rules';

let server: Server;
let base = '';
let orgId = '';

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

const org = new Client();

async function taskCount(title?: string): Promise<number> {
  const d = await org.get('/api/crm/tasks?limit=300');
  const items = d.data.items || [];
  return title ? items.filter((t: any) => t.title === title).length : (d.data.total ?? items.length);
}
async function leadCount(): Promise<number> {
  const d = await org.get('/api/crm/leads?limit=300');
  return d.data.total ?? (d.data.items || []).length;
}

beforeAll(async () => {
  const { createApp } = await import('../src/server.js');
  const { seedPlatformData } = await import('../src/core/seed.js');
  await seedPlatformData();
  const app = createApp();
  await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', () => resolve()); });
  const addr = server.address() as { port: number };
  base = `http://127.0.0.1:${addr.port}`;
  const r = await org.post('/api/auth/register', {
    name: 'Graph Owner', email: 'graph@example.com', password: 'Password123!', orgName: 'Graph Org',
  });
  expect(r.status).toBe(201);
  orgId = r.data.org.id;
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('graph execution follows links, not array order', () => {
  it('branches on a condition node via next_true / next_false', async () => {
    const wf = await org.post('/api/automation/workflows', {
      name: 'VIP branch flow',
      trigger: { type: 'manual' },
      status: 'active',
      steps: [
        // Deliberately shuffled: array order must not drive execution.
        { id: 'lead-node', type: 'create_lead', title: 'Standard lead' },
        { id: 'cond', type: 'condition', entry: true, title: 'VIP?', check: { field: 'vip', op: 'eq', value: true }, next_true: 'task-node', next_false: 'lead-node' },
        { id: 'task-node', type: 'create_task', title: 'VIP callback' },
      ],
    });
    expect(wf.status).toBe(201);
    const wid = wf.data.workflow.id;

    const tasksBefore = await taskCount('VIP callback');
    const leadsBefore = await leadCount();
    const runTrue = await org.post(`/api/automation/workflows/${wid}/run`, { trigger_data: { vip: true } });
    expect(runTrue.status).toBe(200);
    expect(runTrue.data.status).toBe('success');
    expect(runTrue.data.log.map((e: any) => e.node)).toEqual(['cond', 'task-node']);
    expect(await taskCount('VIP callback')).toBe(tasksBefore + 1);
    expect(await leadCount()).toBe(leadsBefore);

    const runFalse = await org.post(`/api/automation/workflows/${wid}/run`, { trigger_data: { vip: false } });
    expect(runFalse.data.status).toBe('success');
    expect(runFalse.data.log.map((e: any) => e.node)).toEqual(['cond', 'lead-node']);
    expect(await leadCount()).toBe(leadsBefore + 1);
    expect(await taskCount('VIP callback')).toBe(tasksBefore + 1);
  });

  it('merges branches back together through shared next links', async () => {
    const wf = await org.post('/api/automation/workflows', {
      name: 'Merge flow',
      trigger: { type: 'manual' },
      status: 'active',
      steps: [
        { id: 'join', type: 'notify', title: 'Joined', message: 'branch completed' },
        { id: 'a', type: 'create_task', title: 'Branch A task', next: 'join' },
        { id: 'gate', type: 'condition', entry: true, check: { field: 'mode', op: 'eq', value: 'a' }, next_true: 'a', next_false: 'b' },
        { id: 'b', type: 'create_task', title: 'Branch B task', next: 'join' },
      ],
    });
    expect(wf.status).toBe(201);
    const run = await org.post(`/api/automation/workflows/${wf.data.workflow.id}/run`, { trigger_data: { mode: 'b' } });
    expect(run.data.status).toBe('success');
    expect(run.data.log.map((e: any) => e.node)).toEqual(['gate', 'b', 'join']);
    expect(await taskCount('Branch B task')).toBeGreaterThan(0);
    expect(await taskCount('Branch A task')).toBe(0);
  });

  it('executes a loop node in graph mode and then follows next', async () => {
    const wf = await org.post('/api/automation/workflows', {
      name: 'Graph loop flow',
      trigger: { type: 'manual' },
      status: 'active',
      steps: [
        { id: 'after', type: 'notify', title: 'Loop done', message: 'all iterations finished' },
        { id: 'loop1', type: 'loop', entry: true, title: 'Remind twice', times: 2, next: 'after', steps: [{ type: 'create_task', title: 'Graph loop task' }] },
      ],
    });
    expect(wf.status).toBe(201);
    const before = await taskCount('Graph loop task');
    const run = await org.post(`/api/automation/workflows/${wf.data.workflow.id}/run`, {});
    expect(run.data.status).toBe('success');
    const loopEntries = (run.data.log || []).filter((e: any) => e.type === 'loop');
    expect(loopEntries.length).toBe(2);
    expect(loopEntries.every((e: any) => e.node === 'loop1' && e.status === 'success')).toBe(true);
    expect(await taskCount('Graph loop task')).toBe(before + 2);
    expect(run.data.log[run.data.log.length - 1].node).toBe('after');
  });

  it('pauses at an approval node and resumes at the linked next node', async () => {
    const wf = await org.post('/api/automation/workflows', {
      name: 'Graph approval flow',
      trigger: { type: 'manual' },
      status: 'active',
      steps: [
        { id: 'lead-after', type: 'create_lead', title: 'After approval lead' },
        { id: 'pre', type: 'create_task', title: 'Graph pre-approval task', entry: true, next: 'appr' },
        { id: 'appr', type: 'request_approval', title: 'Approve graph continuation', message: 'Continue?', next: 'lead-after' },
      ],
    });
    expect(wf.status).toBe(201);
    const leadsBefore = await leadCount();
    const run = await org.post(`/api/automation/workflows/${wf.data.workflow.id}/run`, {});
    expect(run.data.status).toBe('waiting_approval');
    expect(await leadCount()).toBe(leadsBefore);

    const approvals = await org.get('/api/workforce/approvals?status=pending');
    const mine = (approvals.data.items || []).find((a: any) => a.type === 'workflow');
    expect(mine).toBeTruthy();
    const resolved = await org.post(`/api/workforce/approvals/${mine.id}/resolve`, { decision: 'approve' });
    expect(resolved.status).toBe(200);
    expect(resolved.data.workflowResume?.status).toBe('success');
    expect(await leadCount()).toBe(leadsBefore + 1);
  });
});

describe('graph validation on save', () => {
  async function expectInvalid(name: string, steps: unknown[], needle: string) {
    const r = await org.post('/api/automation/workflows', { name, trigger: { type: 'manual' }, status: 'draft', steps });
    expect(r.status).toBe(400);
    const details = JSON.stringify(r.data.error?.details || '');
    expect(details).toContain(needle);
  }

  it('rejects dangling link targets', async () => {
    await expectInvalid('dangling', [{ id: 'a', type: 'notify', next: 'ghost' }], 'ghost');
  });

  it('rejects cycles (repetition belongs in bounded loops)', async () => {
    await expectInvalid('cyclic', [
      { id: 'a', type: 'notify', entry: true, next: 'b' },
      { id: 'b', type: 'notify', next: 'a' },
    ], 'cycle');
  });

  it('rejects unreachable nodes', async () => {
    await expectInvalid('unreachable', [
      { id: 'a', type: 'notify', entry: true, next: 'b' },
      { id: 'b', type: 'notify' },
      { id: 'orphan', type: 'notify' },
    ], 'orphan');
  });

  it('rejects a condition missing a branch link', async () => {
    await expectInvalid('half-branch', [
      { id: 'c', type: 'condition', entry: true, check: { field: 'x', op: 'eq', value: 1 }, next_true: 't' },
      { id: 't', type: 'notify' },
    ], 'next_false');
  });

  it('rejects duplicate node ids', async () => {
    await expectInvalid('dupes', [
      { id: 'a', type: 'notify', entry: true, next: 'a2' },
      { id: 'a', type: 'notify' },
      { id: 'a2', type: 'notify' },
    ], 'duplicate');
  });

  it('the engine cycle guard stops a cyclic graph that bypassed the API', async () => {
    const { createWorkflow } = await import('../src/models/platform.js');
    const { runWorkflow } = await import('../src/automation/engine.js');
    const wf = await createWorkflow(orgId, {
      name: 'Direct cycle', trigger: { type: 'manual' }, status: 'active',
      steps: [
        { id: 'a', type: 'notify', entry: true, next: 'b' },
        { id: 'b', type: 'notify', next: 'a' },
      ],
    });
    const result = await runWorkflow(orgId, wf, {});
    expect(result.status).toBe('failed');
    const joined = JSON.stringify(result.log);
    expect(joined).toContain('Cycle guard');
  });
});

describe('legacy array-order workflows still execute', () => {
  it('ifCondition branching works without any node ids', async () => {
    const wf = await org.post('/api/automation/workflows', {
      name: 'Legacy branch flow',
      trigger: { type: 'manual' },
      status: 'active',
      steps: [
        { type: 'condition', check: { field: 'vip', op: 'eq', value: true } },
        { type: 'create_task', title: 'Legacy VIP task', ifCondition: 'true' },
        { type: 'create_task', title: 'Legacy standard task', ifCondition: 'false' },
      ],
    });
    expect(wf.status).toBe(201);
    const run = await org.post(`/api/automation/workflows/${wf.data.workflow.id}/run`, { trigger_data: { vip: true } });
    expect(run.data.status).toBe('success');
    expect(await taskCount('Legacy VIP task')).toBe(1);
    expect(await taskCount('Legacy standard task')).toBe(0);
  });
});
