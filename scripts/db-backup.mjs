#!/usr/bin/env node
/*
 * ENJAZ FORCE — SQLite backup (local/dev + single-node production).
 *
 * Usage:  npm run backup            (uses DATABASE_PATH or ./data/enjaz.db)
 *         BACKUP_DIR=/mnt/backups npm run backup
 *
 * What it does:
 *  1. Opens the database and runs `PRAGMA wal_checkpoint(TRUNCATE)` so the
 *     WAL content is folded into the main file (safe while the server runs
 *     briefly; the checkpoint is the documented SQLite online-backup step).
 *  2. Verifies integrity (`PRAGMA integrity_check` must return "ok").
 *  3. Copies the file to BACKUP_DIR/enjaz-<timestamp>.db, writes a .sha256
 *     sidecar, and re-verifies the copy.
 *
 * Restore:
 *  1. Stop the server.
 *  2. Copy the backup over DATABASE_PATH (delete stale -wal/-shm files).
 *  3. Start the server; /api/ready must report schemaVersion >= 2.
 *  4. Optionally run: node -e "import('node:sqlite').then(m=>{const d=new m.DatabaseSync(process.env.DATABASE_PATH);console.log(d.prepare('PRAGMA integrity_check').get())})"
 *
 * For PostgreSQL production: use `pg_dump -Fc "$DATABASE_URL" > backup.dump`
 * and restore with `pg_restore -d "$DATABASE_URL" backup.dump` (see
 * docs/DEPLOYMENT.md). This script covers the SQLite deployment topology.
 */
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const dbPath = path.resolve(process.env.DATABASE_PATH || './data/enjaz.db');
const backupDir = path.resolve(process.env.BACKUP_DIR || './backups');

if (!fs.existsSync(dbPath)) {
  console.error(`[backup] database not found at ${dbPath}`);
  process.exit(1);
}
fs.mkdirSync(backupDir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const dest = path.join(backupDir, `enjaz-${stamp}.db`);

const db = new DatabaseSync(dbPath);
try {
  const check = db.prepare('PRAGMA integrity_check').get();
  const value = Object.values(check)[0];
  if (value !== 'ok') throw new Error(`integrity_check failed: ${value}`);
  try { db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get(); } catch { /* non-WAL dbs */ }
} finally {
  db.close();
}

fs.copyFileSync(dbPath, dest);
const hash = crypto.createHash('sha256').update(fs.readFileSync(dest)).digest('hex');
fs.writeFileSync(`${dest}.sha256`, `${hash}  ${path.basename(dest)}\n`);

const verify = new DatabaseSync(dest, { readOnly: true });
try {
  const check = verify.prepare('PRAGMA integrity_check').get();
  const value = Object.values(check)[0];
  if (value !== 'ok') throw new Error(`backup copy integrity_check failed: ${value}`);
} finally {
  verify.close();
}

console.log(`[backup] created ${dest}`);
console.log(`[backup] sha256 ${hash}`);
console.log('[backup] integrity verified. Store off-host and test restores regularly.');
