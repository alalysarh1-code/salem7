/* Standalone real-PostgreSQL (PGlite) TCP socket server for the PG runtime
 * integration test. Run under plain Node (not Vitest) to sidestep CJS/ESM
 * interop issues in the transformer. Usage: node tests/pg-socket-server.mjs <port>
 * Prints READY <port> on stdout once listening; SIGTERM/SIGINT shut down.
 *
 * Note: @electric-sql/pglite-socket@0.3.5 ships a broken ESM entry (its
 * PGliteSocketServer export resolves to undefined through the package
 * entrypoint). We import the bundled chunk directly and use its `h` export
 * (verified: a constructor function), with a clear fallback to the package
 * entrypoint if upstream fixes the build. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const distDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'node_modules', '@electric-sql', 'pglite-socket', 'dist');
let PGliteSocketServer = null;
try {
  const entry = await import(path.join(distDir, 'index.js'));
  if (typeof entry.PGliteSocketServer === 'function') PGliteSocketServer = entry.PGliteSocketServer;
} catch { /* fall through to chunk import */ }
if (!PGliteSocketServer) {
  const chunkFile = fs.readdirSync(distDir).find((f) => f.startsWith('chunk-') && f.endsWith('.js'));
  if (!chunkFile) throw new Error('pglite-socket chunk not found');
  const chunk = await import(path.join(distDir, chunkFile));
  PGliteSocketServer = chunk.h;
}
if (typeof PGliteSocketServer !== 'function') throw new Error('PGliteSocketServer constructor unavailable');

const port = Number(process.argv[2] || '55432');
const db = new PGlite();
const server = new PGliteSocketServer({ db, port, host: '127.0.0.1', maxConnections: 20 });
await server.start();
process.stdout.write(`READY ${port}\n`);

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  try { await server.stop(); } catch { /* ignore */ }
  try { await db.close(); } catch { /* ignore */ }
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
