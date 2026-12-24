#!/usr/bin/env node
/* Execute db/migrations/postgres/001_initial.sql against an embedded real
 * PostgreSQL engine (PGlite WASM) and verify the resulting schema.
 * Usage: node scripts/verify-postgres-migration.mjs */
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';

const file = path.resolve('db/migrations/postgres/001_initial.sql');
const sql = fs.readFileSync(file, 'utf8');
const db = new PGlite();
try {
  await db.exec(sql);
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
  console.log('[pg] migration verified OK');
} finally {
  await db.close();
}
