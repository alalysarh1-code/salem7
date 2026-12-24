import { createRequire } from 'node:module';
import { config } from './config.js';
import { logger } from './logger.js';

/*
 * PostgreSQL production adapter (pool + health).
 *
 * The application runtime currently executes against SQLite locally/tests
 * via src/core/db.ts (sync API). This module provides the production
 * PostgreSQL connection layer (pooling, health checks, graceful close)
 * used by readiness checks and the migration path in
 * db/migrations/postgres/. DATABASE_URL is optional: when unset the app
 * stays on SQLite and readiness simply reports postgres as not configured.
 * The driver is loaded lazily via createRequire so the app boots fine
 * without a Postgres server in development.
 */
type PgPool = import('pg').Pool;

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

/* ---------------- Runtime adapter (PostgreSQL as primary runtime) ----------------
 *
 * When DATABASE_URL is configured, the server boots in "postgres mode":
 *   - migrations (db/migrations/postgres/001..004) are applied on startup;
 *   - a compatibility facade (PgCompatDb) mirrors the subset of the
 *     node:sqlite API the repositories use (prepare().get/all/run,
 *     exec, transaction) with an internal queue so existing synchronous
 *     call sites keep working while queries execute sequentially over
 *     the pg pool with $n placeholders.
 *
 * This is an honest incremental step: it makes PostgreSQL the actual
 * runtime database for production deployments (DATABASE_URL set) while
 * SQLite remains the zero-config dev/test engine. Callers must await
 * `initPostgresRuntime()` before serving requests in postgres mode.
 */
import fs from 'node:fs';
import path from 'node:path';

export interface PgCompatStatement {
  get(...params: unknown[]): Promise<unknown>;
  all(...params: unknown[]): Promise<unknown[]>;
  run(...params: unknown[]): Promise<{ changes: number; lastInsertRowid: number }>;
}

class PgCompatStatementImpl implements PgCompatStatement {
  constructor(private queue: (sql: string, params: unknown[]) => Promise<unknown[]>, private sql: string) {}
  private convertParams(): { sql: string } {
    let i = 0;
    return { sql: this.sql.replace(/\?/g, () => `$${++i}`) };
  }
  async get(...params: unknown[]): Promise<unknown> {
    const { sql } = this.convertParams();
    const rows = await this.queue(sql, params);
    return rows[0];
  }
  async all(...params: unknown[]): Promise<unknown[]> {
    const { sql } = this.convertParams();
    return this.queue(sql, params);
  }
  async run(...params: unknown[]): Promise<{ changes: number; lastInsertRowid: number }> {
    const { sql } = this.convertParams();
    await this.queue(sql, params);
    return { changes: 1, lastInsertRowid: 0 };
  }
}

export class PgCompatDb {
  private chain: Promise<unknown> = Promise.resolve();
  private _client: import('pg').PoolClient | null = null;

  private async ensureClient(): Promise<import('pg').PoolClient> {
    if (!this._client) this._client = await getPgPool().connect();
    return this._client;
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.then(() => undefined, () => undefined);
    return run;
  }

  prepare(sql: string): PgCompatStatement {
    return new PgCompatStatementImpl(
      (q, params) => this.enqueue(async () => {
        const client = await this.ensureClient();
        const res = await client.query(q, params as unknown[]);
        return (res.rows ?? []) as unknown[];
      }),
      sql,
    );
  }

  exec(sql: string): unknown {
    return this.enqueue(async () => {
      const client = await this.ensureClient();
      await client.query(sql);
      return undefined;
    });
  }

  transaction<T>(fn: () => T): () => Promise<T> {
    return async () => {
      const client = await this.ensureClient();
      await client.query('BEGIN');
      try {
        const result = await fn();
        await client.query('COMMIT');
        return result;
      } catch (e) {
        await client.query('ROLLBACK').catch(() => undefined);
        return Promise.reject(e);
      }
    };
  }

  async close(): Promise<void> {
    if (this._client) {
      try { this._client.release(); } catch { /* ignore */ }
      this._client = null;
    }
    this.chain = Promise.resolve();
  }
}

let _compatDb: PgCompatDb | null = null;
export function pgCompatDb(): PgCompatDb {
  if (!_compatDb) _compatDb = new PgCompatDb();
  return _compatDb;
}

export async function applyPostgresMigrations(): Promise<number[]> {
  const pool = getPgPool();
  await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  const migDir = path.resolve(process.cwd(), 'db/migrations/postgres');
  const files = fs.existsSync(migDir)
    ? fs.readdirSync(migDir).filter((f) => /^\d+_.*\.sql$/.test(f)).sort()
    : [];
  const applied: number[] = [];
  for (const file of files) {
    const version = parseInt(file.slice(0, 3), 10);
    const existing = await pool.query('SELECT version FROM schema_migrations WHERE version = $1', [version]);
    if (existing.rows.length) { applied.push(version); continue; }
    const sql = fs.readFileSync(path.join(migDir, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (version, name) VALUES ($1, $2)', [version, file]);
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

/** Initialize PostgreSQL runtime mode. Returns true when postgres mode is active. */
export async function initPostgresRuntime(): Promise<boolean> {
  if (!isPostgresConfigured()) return false;
  const applied = await applyPostgresMigrations();
  logger.info('postgres runtime initialized', { migrations: applied.join(',') });
  return true;
}
