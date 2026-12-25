#!/usr/bin/env node
/* Execute every db/migrations/postgres/*.sql file (in filename order) against an embedded real
 * PostgreSQL engine (PGlite WASM) and verify the resulting schema.
 * Usage: node scripts/verify-postgres-migration.mjs */
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve('db/migrations/postgres');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const db = new PGlite();
try {
  for (const f of files) {
    await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
    console.log(`[pg] applied ${f}`);
  }
  const tables = await db.query(
    "SELECT count(*)::int AS c FROM information_schema.tables WHERE table_schema='public'",
  );
  const migrations = await db.query('SELECT version, name FROM schema_migrations ORDER BY version');
  const cols = await db.query(
    "SELECT count(*)::int AS c FROM information_schema.columns WHERE table_name='users' AND column_name='token_version'",
  );
  console.log(`[pg] tables=${tables.rows[0].c} migrations=${migrations.rows.map((r) => r.version).join(',')} users.token_version=${cols.rows[0].c}`);
  if (Number(tables.rows[0].c) < 30) throw new Error('expected >=30 tables');
  if (Number(cols.rows[0].c) !== 1) throw new Error('users.token_version missing');
  const resets = await db.query(
    "SELECT count(*)::int AS c FROM information_schema.tables WHERE table_schema='public' AND table_name='password_resets'",
  );
  if (Number(resets.rows[0].c) !== 1) throw new Error('password_resets table missing (migration v3)');
  const v5 = await db.query(
    "SELECT count(*)::int AS c FROM information_schema.tables WHERE table_schema='public' AND table_name='custom_objects'",
  );
  if (Number(v5.rows[0].c) !== 1) throw new Error('custom_objects table missing (migration v5)');
  const v5cols = await db.query(
    "SELECT count(*)::int AS c FROM information_schema.columns WHERE (table_name='installed_agents' AND column_name='kind') OR (table_name='workflow_runs' AND column_name='idempotency_key')",
  );
  if (Number(v5cols.rows[0].c) !== 2) throw new Error('v5 four-product columns missing');
  console.log('[pg] migration verified OK');
} finally {
  await db.close();
}
