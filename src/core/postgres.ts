import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { logger } from './logger.js';
import type { Db, DbStatement } from './db.js';

/*
 * PostgreSQL runtime adapter.
 *
 * When DATABASE_URL is configured, startup applies the SQL migrations in
 * db/migrations/postgres/ and installs PgDb as the active Db implementation
 * (see core/db.ts). Every repository then executes over the pg pool with
 *one guarantee: statements are async and MUST be awaited by callers — there is no
 * synchronous mode, by design, so unresolved Promises can never leak into
 * API responses unnoticed. SQLite (node:sqlite) remains the zero-config
 * dev/test engine behind the same interface.
 *
 * Dialect notes: shared repository SQL uses `?` placeholders (converted to
 * $n here), INTEGER flags (booleans are normalized to 1/0), and avoids
 * SQLite-only syntax. Column introspection branches on Db.engine.
 */
type PgPool = import('pg').Pool;
type PgPoolClient = import('pg').PoolClient;

let _pool: PgPool | null = null;

export function isPostgresConfigured(): boolean {
  return Boolean(config.databaseUrl);
}

export function getPgPool(): PgPool {
  if (_pool) return _pool;
  if (!config.databaseUrl) throw new Error('DATABASE_URL is not configured.');
  const require = createRequire(import.meta.url);
  const { Pool } = require('pg') as typeof import('pg');
  const max = Number(process.env.PG_POOL_MAX || '10');
  _pool = new Pool({
    connectionString: config.databaseUrl,
    max: Number.isFinite(max) && max > 0 ? max : 10,
    ssl: process.env.PGSSLMODE === 'require' ? { rejectUnauthorized: true } : undefined,
  });
  _pool.on('error', (err) => logger.error('postgres pool error', { error: err.message }));
  return _pool;
}

export async function postgresHealth(timeoutMs = 2000): Promise<{ configured: boolean; ok: boolean; detail?: string }> {
  if (!isPostgresConfigured()) return { configured: false, ok: false, detail: 'DATABASE_URL not set' };
  try {
    const pool = getPgPool();
    await Promise.race([
      pool.query('SELECT 1'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('postgres health timeout')), timeoutMs)),
    ]);
    return { configured: true, ok: true };
  } catch (e) {
    return { configured: true, ok: false, detail: e instanceof Error ? e.message : 'unreachable' };
  }
}

export async function closePgPool(): Promise<void> {
  if (_pool) {
    try { await _pool.end(); } catch { /* ignore shutdown errors */ }
    _pool = null;
  }
}

/* ---------------- PgDb: the async Db implementation over pg ---------------- */

interface PgRunner {
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[]; rowCount: number | null }>;
}

function toPgSql(sql: string): string {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

function normPgParams(params: unknown[]): unknown[] {
  return params.map((v) => {
    if (v === undefined) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    return v;
  });
}

export class PgDb implements Db {
  readonly engine = 'postgres' as const;
  private txDepth = 0;

  constructor(
    private runner: PgRunner,
    private pool: PgPool | null = null,
  ) {}

  prepare(sql: string): DbStatement {
    const query = toPgSql(sql);
    const runner = this.runner;
    return {
      get: async (...params: unknown[]) => {
        const r = await runner.query(query, normPgParams(params));
        return r.rows[0] as never;
      },
      all: async (...params: unknown[]) => {
        const r = await runner.query(query, normPgParams(params));
        return r.rows as never[];
      },
      run: async (...params: unknown[]) => {
        const r = await runner.query(query, normPgParams(params));
        return { changes: r.rowCount ?? 0 };
      },
    };
  }

  async exec(sql: string): Promise<void> {
    await this.runner.query(sql);
  }

  async get<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | undefined> {
    return this.prepare(sql).get<T>(...params);
  }

  async all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]> {
    return this.prepare(sql).all<T>(...params);
  }

  async run(sql: string, ...params: unknown[]): Promise<{ changes: number }> {
    return this.prepare(sql).run(...params);
  }

  async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
    if (this.pool) {
      const client: PgPoolClient = await this.pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(new PgDb(client, null));
        await client.query('COMMIT');
        return result;
      } catch (e) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw e;
      } finally {
        client.release();
      }
    }
    // Already on a pinned client: nest via SAVEPOINT.
    const depth = ++this.txDepth;
    await this.runner.query(`SAVEPOINT sp${depth}`);
    try {
      const result = await fn(this);
      await this.runner.query(`RELEASE sp${depth}`);
      return result;
    } catch (e) {
      await this.runner.query(`ROLLBACK TO sp${depth}`).catch(() => undefined);
      throw e;
    } finally {
      this.txDepth--;
    }
  }
}

export async function applyPostgresMigrations(): Promise<number[]> {
  const pool = getPgPool();
  // Must match db/migrations/postgres/001_initial.sql (applied_at BIGINT epoch-ms).
  await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (version BIGINT PRIMARY KEY, name TEXT NOT NULL, applied_at BIGINT NOT NULL)');
  const migDir = path.resolve(process.cwd(), 'db/migrations/postgres');
  const files = fs.existsSync(migDir)
    ? fs.readdirSync(migDir).filter((f) => /^\d+_.*\.sql$/.test(f)).sort()
    : [];
  const applied: number[] = [];
  for (const file of files) {
    const version = parseInt(file.slice(0, 3), 10);
    // Track by filename: file numbers (001..005) intentionally differ from the
    // canonical schema versions recorded inside the files (1..6), so a
    // version-based check would wrongly skip files.
    const existing = await pool.query('SELECT version FROM schema_migrations WHERE name = $1', [file]);
    if (existing.rows.length) { applied.push(version); continue; }
    const sql = fs.readFileSync(path.join(migDir, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (version, name, applied_at) VALUES ($1, $2, $3) ON CONFLICT (version) DO NOTHING', [version, file, Date.now()]);
      await client.query('COMMIT');
      applied.push(version);
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw new Error(`Postgres migration ${file} failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      client.release();
    }
  }
  return applied;
}

/** Initialize PostgreSQL runtime mode. Returns the PgDb implementation to install, or null when not configured. */
export async function initPostgresRuntime(): Promise<PgDb | null> {
  if (!isPostgresConfigured()) return null;
  const applied = await applyPostgresMigrations();
  logger.info('postgres runtime initialized', { migrations: applied.join(',') });
  const pool = getPgPool();
  return new PgDb(pool, pool);
}
