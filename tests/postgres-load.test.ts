import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';

/*
 * PostgreSQL load / multi-instance / backup-restore integration test.
 *
 * Topology under test (all real processes, real PostgreSQL wire protocol):
 *   - PGlite (real PostgreSQL engine) served over TCP as database A.
 *   - TWO independent app server processes (separate Node/tsx processes,
 *     each with its own pg pool capped at PG_POOL_MAX=4) sharing database A.
 *   - A second PostgreSQL engine (database B) for the logical
 *     backup/restore proof.
 *
 * Verified: shared state across instances, 60-way concurrent writes with a
 * tiny connection pool, mixed cross-instance load, a bounded sustained soak
 * with zero 5xx, migration idempotency across a process restart (no
 * re-application, no data loss), and a full logical copy from A to a fresh
 * B (migrations applied fresh) serving the same data through a third app
 * instance.
 *
 * Honesty boundary: PGlite is the real PostgreSQL binary (WASM) — engine
 * semantics are genuine — but it is single-process and in-memory backed by
 * a temp dir, so absolute throughput numbers are NOT representative of a
 * managed cloud PostgreSQL. Latency figures are logged for the record;
 * correctness under concurrency (no lost writes, no 5xx, pool discipline)
 * is what is asserted.
 */

const repoRoot = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'enjaz-pgload-'));
const require_ = createRequire(import.meta.url);
const { Pool } = require_('pg') as typeof import('pg');

let pgChildA: ChildProcess | null = null;
let pgChildB: ChildProcess | null = null;

async function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address() as { port: number };
      srv.close(() => resolve(addr.port));
    });
  });
}

function startPgServer(): Promise<{ child: ChildProcess; port: number }> {
  return new Promise(async (resolve, reject) => {
    const port = await freePort();
    const child = spawn(process.execPath, [path.join(repoRoot, 'tests/pg-socket-server.mjs'), String(port)], {
      cwd: repoRoot, stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    const timer = setTimeout(() => reject(new Error('pg server start timeout: ' + out)), 60000);
    child.stdout?.on('data', (d) => {
      out += String(d);
      if (out.includes(`READY ${port}`)) { clearTimeout(timer); resolve({ child, port }); }
    });
    child.stderr?.on('data', (d) => { out += String(d); });
    child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`pg server exited early (${code}): ${out.slice(-500)}`)); });
  });
}

interface Instance { base: string; port: number; child: ChildProcess; logs: string[] }

async function startInstance(databaseUrl: string): Promise<Instance> {
  const port = await freePort();
  const logs: string[] = [];
  const child = spawn(path.join(repoRoot, 'node_modules/.bin/tsx'), [path.join(repoRoot, 'src/server.ts')], {
    cwd: repoRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      NODE_ENV: 'production',
      SESSION_SECRET: 'pg-load-test-secret-0123456789abcdef-0123456789',
      PUBLIC_BASE_URL: 'https://load.enjaz.example',
      DATABASE_URL: databaseUrl,
      DATABASE_PATH: path.join(tmpDir, `unused-${port}.db`),
      DOCUMENTS_PATH: path.join(tmpDir, 'documents'),
      AI_PROVIDER: 'rules',
      PG_POOL_MAX: '4',
      // The load test drives thousands of requests from one loopback IP;
      // raise per-IP limits so the DB — not the limiter — is measured.
      RATE_LIMIT_AUTH_MAX: '1000',
      RATE_LIMIT_ORGS_MAX: '100000',
      RATE_LIMIT_CRM_MAX: '1000000',
      RATE_LIMIT_WORKFORCE_MAX: '1000000',
    },
  });
  child.stdout?.on('data', (d) => logs.push(String(d)));
  child.stderr?.on('data', (d) => logs.push(String(d)));
  const inst: Instance = { base: `http://127.0.0.1:${port}`, port, child, logs };
  const deadline = Date.now() + 120000;
  let lastErr = '';
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${inst.base}/api/ready`, { signal: AbortSignal.timeout(3000) });
      if (res.ok) return inst;
      lastErr = `status ${res.status}`;
    } catch (e) { lastErr = e instanceof Error ? e.message : String(e); }
    if (child.exitCode !== null) throw new Error(`instance exited early (${child.exitCode}): ${logs.join('').slice(-1500)}`);
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`instance on ${inst.base} not ready: ${lastErr}; logs: ${logs.join('').slice(-1500)}`);
}

async function stopInstance(inst: Instance | null): Promise<void> {
  if (!inst || inst.child.exitCode !== null) return;
  inst.child.kill('SIGTERM');
  await Promise.race([
    new Promise((r) => inst.child.once('exit', r)),
    new Promise((r) => setTimeout(r, 8000)),
  ]);
  if (inst.child.exitCode === null) inst.child.kill('SIGKILL');
}

class Client {
  cookies = new Map<string, string>();
  constructor(private baseUrl: string) {}
  async req(method: string, p: string, body?: unknown) {
    const headers: Record<string, string> = {};
    if (this.cookies.size) headers.Cookie = [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${this.baseUrl}${p}`, {
      method, headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(60000),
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
}

function percentile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor(q * sorted.length));
  return sorted[idx];
}

let instA: Instance, instB: Instance, instB2: Instance | null = null, instC: Instance | null = null;
let pgUrlA = '', pgUrlB = '';
let orgId = '';
const userA = { email: 'load@example.com', password: 'LoadPass123!' };
let clientA: Client, clientB: Client;

beforeAll(async () => {
  const pgA = await startPgServer();
  pgChildA = pgA.child;
  pgUrlA = `postgres://postgres:postgres@127.0.0.1:${pgA.port}/postgres`;

  instA = await startInstance(pgUrlA);
  clientA = new Client(instA.base);
  const reg = await clientA.post('/api/auth/register', { name: 'Load Owner', email: userA.email, password: userA.password, orgName: 'Load Org' });
  expect(reg.status).toBe(201);
  orgId = reg.data.org.id;

  instB = await startInstance(pgUrlA);
  clientB = new Client(instB.base);
  const login = await clientB.post('/api/auth/login', userA);
  expect(login.status).toBe(200);
}, 600000);

afterAll(async () => {
  await stopInstance(instC);
  await stopInstance(instB2);
  await stopInstance(instB);
  await stopInstance(instA);
  pgChildA?.kill('SIGTERM');
  pgChildB?.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 500));
  try { pgChildA?.kill('SIGKILL'); } catch { /* noop */ }
  try { pgChildB?.kill('SIGKILL'); } catch { /* noop */ }
  fs.rmSync(tmpDir, { recursive: true, force: true });
}, 120000);

describe('multi-instance PostgreSQL', () => {
  it('two app processes share one database (register on A, read/write on B)', async () => {
    const created = await clientB.post('/api/crm/contacts', { first_name: 'Shared', last_name: 'State', email: 'shared@load.example' });
    expect(created.status).toBe(201);
    const read = await clientA.get('/api/crm/contacts?limit=50');
    expect(read.status).toBe(200);
    const found = (read.data.items || []).some((c: any) => c.email === 'shared@load.example');
    expect(found).toBe(true);
  });

  it('60 concurrent writes succeed through a 4-connection pool with no 5xx and no lost rows', async () => {
    const N = 60;
    const durs: number[] = [];
    const results = await Promise.all(Array.from({ length: N }, async (_, i) => {
      const t0 = Date.now();
      const r = await clientA.post('/api/crm/contacts', { first_name: `Load${i}`, last_name: 'Concurrent', email: `load${i}@load.example` });
      durs.push(Date.now() - t0);
      return r;
    }));
    const statuses = results.map((r) => r.status);
    const failures = statuses.filter((s) => s >= 500);
    expect(failures).toEqual([]);
    expect(statuses.every((s) => s === 201)).toBe(true);
    durs.sort((a, b) => a - b);
    const p50 = percentile(durs, 0.5), p95 = percentile(durs, 0.95), max = durs[durs.length - 1];
    console.log(`[pg-load] concurrent x${N}: p50=${p50}ms p95=${p95}ms max=${max}ms failures=${failures.length}/${N}`);

    const pool = new Pool({ connectionString: pgUrlA, max: 2 });
    try {
      const c = await pool.query('SELECT COUNT(*)::int AS c FROM contacts WHERE org_id = $1 AND email LIKE $2', [orgId, 'load%@load.example']);
      expect(c.rows[0].c).toBe(N);
    } finally { await pool.end(); }
  }, 300000);

  it('mixed cross-instance load: interleaved writes on both processes stay consistent', async () => {
    const jobs: Array<Promise<{ status: number; data: any }>> = [];
    for (let i = 0; i < 24; i++) {
      jobs.push(clientA.post('/api/crm/tasks', { title: `Mixed A ${i}`, status: 'open', priority: 'normal' }));
      jobs.push(clientB.post('/api/crm/contacts', { first_name: `Mixed${i}`, last_name: 'B', email: `mixed${i}@load.example` }));
    }
    const results = await Promise.all(jobs);
    const bad = results.filter((r) => r.status >= 400);
    expect(bad.map((r) => r.status)).toEqual([]);
    const pool = new Pool({ connectionString: pgUrlA, max: 2 });
    try {
      const t = await pool.query('SELECT COUNT(*)::int AS c FROM tasks WHERE org_id = $1 AND title LIKE $2', [orgId, 'Mixed A %']);
      const c = await pool.query('SELECT COUNT(*)::int AS c FROM contacts WHERE org_id = $1 AND email LIKE $2', [orgId, 'mixed%@load.example']);
      expect(t.rows[0].c).toBe(24);
      expect(c.rows[0].c).toBe(24);
    } finally { await pool.end(); }
  }, 300000);

  it('bounded sustained soak: zero 5xx across both instances', async () => {
    const t0 = Date.now();
    const soakMs = 25000;
    let ops = 0, errors = 0;
    const clients = [clientA, clientB];
    let ok2xx = 0, limited429 = 0, serverErr = 0, thrown = 0;
    const attempt = async (promise: Promise<{ status: number }>): Promise<void> => {
      ops++;
      try {
        const r = await promise;
        if (r.status === 429) limited429++;
        else if (r.status >= 500) serverErr++;
        else if (r.status >= 200 && r.status < 300) ok2xx++;
        else errors++;
      } catch { thrown++; }
    };
    while (Date.now() - t0 < soakMs) {
      await Promise.all(clients.flatMap((cl, ci) => [
        attempt(cl.get('/api/crm/contacts?limit=5')),
        attempt(cl.post('/api/crm/tasks', { title: `Soak ${ci}-${ops}`, status: 'open', priority: 'low' })),
        attempt(cl.get('/api/crm/pipeline/board')),
        attempt(cl.post('/api/crm/tasks', { title: `SoakB ${ci}-${ops}`, status: 'open', priority: 'low' })),
      ]));
    }
    const secs = (Date.now() - t0) / 1000;
    console.log(`[pg-soak] ops=${ops} ok2xx=${ok2xx} limited429=${limited429} serverErr=${serverErr} thrown=${thrown} other4xx=${errors} over ${secs.toFixed(1)}s (${(ok2xx / secs).toFixed(1)} ok/s)`);
    expect(ok2xx).toBeGreaterThan(150);
    expect(serverErr).toBe(0);
    expect(thrown).toBe(0);
    expect(limited429).toBe(0);
  }, 300000);

  it('process restart: migrations are idempotent and data survives', async () => {
    const pool = new Pool({ connectionString: pgUrlA, max: 2 });
    let countBefore = 0;
    try {
      countBefore = (await pool.query('SELECT COUNT(*)::int AS c FROM contacts WHERE org_id = $1', [orgId])).rows[0].c as number;
    } finally { await pool.end(); }
    expect(countBefore).toBeGreaterThan(80);
    await stopInstance(instB);
    instB2 = await startInstance(pgUrlA);
    const clientB2 = new Client(instB2.base);
    const login = await clientB2.post('/api/auth/login', userA);
    expect(login.status).toBe(200);
    const after = await clientB2.get('/api/crm/contacts?limit=300');
    expect(after.status).toBe(200);
    expect(after.data.items?.length).toBe(countBefore);
  }, 300000);
});

describe('logical backup/restore to a fresh PostgreSQL', () => {
  it('copies every table A -> B (fresh migrations) and serves identical data from a new instance', async () => {
    const pgB = await startPgServer();
    pgChildB = pgB.child;
    pgUrlB = `postgres://postgres:postgres@127.0.0.1:${pgB.port}/postgres`;
    process.env.DATABASE_URL = pgUrlB;
    process.env.DATABASE_PATH = path.join(tmpDir, 'inprocess-unused.db');
    process.env.DOCUMENTS_PATH = path.join(tmpDir, 'documents');

    const { applyPostgresMigrations, closePgPool } = await import('../src/core/postgres.js');
    await applyPostgresMigrations();

    const poolA = new Pool({ connectionString: pgUrlA, max: 2 });
    const poolB = new Pool({ connectionString: pgUrlB, max: 2 });
    try {
      const tables = (await poolA.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name <> 'schema_migrations' ORDER BY table_name",
      )).rows.map((r: any) => r.table_name as string);
      expect(tables.length).toBeGreaterThan(40);

      const client = await poolB.connect();
      try {
        await client.query('SET session_replication_role = replica');
        const counts: Array<[string, number, number]> = [];
        for (const table of tables) {
          const cols = (await poolA.query(
            'SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2 ORDER BY ordinal_position', ['public', table],
          )).rows.map((r: any) => r.column_name as string);
          const rows = (await poolA.query(`SELECT * FROM "${table}"`)).rows as Array<Record<string, unknown>>;
          const colList = cols.map((c) => `"${c}"`).join(', ');
          const placeholders = cols.map((_: string, i: number) => `$${i + 1}`).join(', ');
          const insertSql = `INSERT INTO "${table}" (${colList}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`;
          for (const row of rows) {
            await client.query(insertSql, cols.map((c) => row[c] ?? null));
          }
          const countB = (await client.query(`SELECT COUNT(*)::int AS c FROM "${table}"`)).rows[0].c as number;
          counts.push([table, rows.length, countB]);
        }
        await client.query('SET session_replication_role = origin');
        const mismatches = counts.filter(([, a, b]) => a !== b);
        console.log(`[pg-restore] tables=${counts.length} mismatches=${JSON.stringify(mismatches)}`);
        expect(mismatches).toEqual([]);
      } finally {
        client.release();
      }

      // Serve the restored database through a fresh app instance.
      instC = await startInstance(pgUrlB);
      const clientC = new Client(instC.base);
      const login = await clientC.post('/api/auth/login', userA);
      expect(login.status).toBe(200);
      const contactsC = await clientC.get('/api/crm/contacts?limit=300');
      expect(contactsC.status).toBe(200);
      const rawCountA = (await poolA.query('SELECT COUNT(*)::int AS c FROM contacts WHERE org_id = $1', [orgId])).rows[0].c as number;
      expect(contactsC.data.items?.length).toBe(rawCountA);
      expect((contactsC.data.items || []).some((c: any) => c.email === 'shared@load.example')).toBe(true);
    } finally {
      await poolA.end();
      await poolB.end();
      await closePgPool();
    }
  }, 600000);
});
