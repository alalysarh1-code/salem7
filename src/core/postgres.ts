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
