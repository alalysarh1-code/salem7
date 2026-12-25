import crypto from 'node:crypto';
import { getDb } from '../core/db.js';
import { jsonGet, jsonSet, uid, now } from '../core/util.js';

/**
 * Organization API tokens — long-lived bearer credentials for programmatic
 * access to this tenant's REST API (CRM, workforce, automation, connect).
 * Only the SHA-256 hash is stored; the plaintext secret is shown exactly
 * once at creation. Tokens carry scopes: "read" (GET only) and/or "write".
 */
export interface ApiTokenRecord {
  id: string;
  org_id: string;
  name: string;
  scopes: string[];
  created_by: string | null;
  last_used_at: number | null;
  expires_at: number | null;
  revoked_at: number | null;
  created_at: number;
}

export const TOKEN_PREFIX = 'enf_';

async function hashToken(raw: string): Promise<string>{
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function present(row: Record<string, unknown>): ApiTokenRecord {
  return {
    id: String(row.id),
    org_id: String(row.org_id),
    name: String(row.name),
    scopes: jsonGet<string[]>(row.scopes, ['read']),
    created_by: (row.created_by as string | null) ?? null,
    last_used_at: (row.last_used_at as number | null) ?? null,
    expires_at: (row.expires_at as number | null) ?? null,
    revoked_at: (row.revoked_at as number | null) ?? null,
    created_at: Number(row.created_at),
  };
}

export async function createApiToken(
  orgId: string,
  opts: { name: string; scopes?: string[]; createdBy?: string | null; expiresInDays?: number | null },
): Promise<{ token: string; record: ApiTokenRecord }> {
  const scopes = (opts.scopes && opts.scopes.length ? opts.scopes : ['read']).filter((s) => s === 'read' || s === 'write');
  const raw = TOKEN_PREFIX + crypto.randomBytes(32).toString('base64url');
  const id = uid('tok');
  const ts = now();
  const expiresAt = opts.expiresInDays && opts.expiresInDays > 0 ? ts + opts.expiresInDays * 24 * 60 * 60 * 1000 : null;
  await getDb().prepare(
    `INSERT INTO api_tokens (id, org_id, name, token_hash, scopes, created_by, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, orgId, opts.name, await hashToken(raw), jsonSet(scopes.length ? scopes : ['read']), opts.createdBy ?? null, expiresAt, ts);
  const row = await getDb().prepare('SELECT * FROM api_tokens WHERE id = ?').get(id) as Record<string, unknown>;
  return { token: raw, record: await present(row) };
}

export async function verifyApiToken(raw: string): Promise<ApiTokenRecord | undefined>{
  if (!raw || !raw.startsWith(TOKEN_PREFIX)) return undefined;
  const row = await getDb().prepare('SELECT * FROM api_tokens WHERE token_hash = ?').get(await hashToken(raw)) as Record<string, unknown> | undefined;
  if (!row || row.revoked_at) return undefined;
  if (row.expires_at && Number(row.expires_at) < now()) return undefined;
  // Best-effort last-used touch (throttled to once per minute per token).
  const last = Number(row.last_used_at || 0);
  if (now() - last > 60_000) await getDb().prepare('UPDATE api_tokens SET last_used_at = ? WHERE id = ?').run(now(), String(row.id));
  return await present(row);
}

export async function listApiTokens(orgId: string): Promise<ApiTokenRecord[]>{
  const rows = await getDb().prepare('SELECT * FROM api_tokens WHERE org_id = ? ORDER BY created_at DESC').all(orgId) as Array<Record<string, unknown>>;
  return rows.map(present);
}

export async function revokeApiToken(orgId: string, id: string): Promise<boolean>{
  const r = await getDb().prepare('UPDATE api_tokens SET revoked_at = ? WHERE org_id = ? AND id = ? AND revoked_at IS NULL').run(now(), orgId, id);
  return r.changes > 0;
}
