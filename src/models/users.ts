import { getDb } from '../core/db.js';
import { uid, now } from '../core/util.js';
import { hashPassword, verifyPassword } from '../core/auth.js';
import type { Locale } from '../core/i18n.js';
import type { User } from '../core/types.js';

export async function createUser(opts: {
  email: string;
  password: string;
  name: string;
  locale?: Locale;
  isPlatformAdmin?: boolean;
}): Promise<User> {
  const db = getDb();
  const id = uid('usr');
  const ts = now();
  await db.prepare(
    `INSERT INTO users (id, email, password_hash, name, locale, is_platform_admin, token_version, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
  ).run(
    id,
    opts.email.toLowerCase(),
    await hashPassword(opts.password),
    opts.name,
    opts.locale ?? 'en',
    opts.isPlatformAdmin ? 1 : 0,
    ts,
    ts,
  );
  return (await getUserById(id))!;
}

export async function getUserById(id: string): Promise<User | undefined>{
  return await getDb().prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as User | undefined;
}

export async function getUserByEmail(email: string): Promise<User | undefined>{
  return await getDb()
    .prepare('SELECT * FROM users WHERE email = ?')
    .get(email.toLowerCase()) as unknown as User | undefined;
}

export async function checkPassword(user: User, password: string): Promise<boolean> {
  return verifyPassword(password, user.password_hash);
}

export async function setLocale(userId: string, locale: Locale): Promise<void>{
  await getDb().prepare('UPDATE users SET locale = ?, updated_at = ? WHERE id = ?').run(locale, now(), userId);
}

/* ---------------- Password change & session revocation ----------------
 * Bumping token_version invalidates every JWT issued before the change
 * (middleware compares payload.tv against users.token_version). */
export async function setPasswordAndRevokeSessions(userId: string, newPassword: string): Promise<number> {
  const hash = await hashPassword(newPassword);
  const db = getDb();
  await db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1, updated_at = ? WHERE id = ?')
    .run(hash, now(), userId);
  const u = await getUserById(userId);
  return u ? Number(u.token_version || 0) : 0;
}

export async function revokeAllSessions(userId: string): Promise<number>{
  await getDb().prepare('UPDATE users SET token_version = token_version + 1, updated_at = ? WHERE id = ?').run(now(), userId);
  const u = await getUserById(userId);
  return u ? Number(u.token_version || 0) : 0;
}

/* ---------------- Login lockout (persistent, per email+IP) ---------------- */
export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_LOCK_MS = 15 * 60 * 1000;

export async function getLoginLock(email: string, ip: string): Promise<{ locked: boolean; lockedUntil: number | null; failures: number }> {
  const r = await getDb().prepare('SELECT failures, locked_until FROM login_attempts WHERE email = ? AND ip = ?')
    .get(email.toLowerCase(), ip) as { failures: number; locked_until: number | null } | undefined;
  if (!r) return { locked: false, lockedUntil: null, failures: 0 };
  const locked = r.locked_until !== null && r.locked_until > now();
  return { locked, lockedUntil: r.locked_until, failures: Number(r.failures || 0) };
}

export async function recordFailedLogin(email: string, ip: string): Promise<{ failures: number; lockedUntil: number | null }> {
  const db = getDb();
  const e = email.toLowerCase();
  const ts = now();
  const existing = await db.prepare('SELECT failures, locked_until FROM login_attempts WHERE email = ? AND ip = ?').get(e, ip) as
    | { failures: number; locked_until: number | null } | undefined;
  // Expired locks reset the counter before counting the new failure.
  const base = existing && (existing.locked_until === null || existing.locked_until <= ts) ? Number(existing.failures || 0) : 0;
  const failures = base + 1;
  const lockedUntil = failures >= LOGIN_MAX_FAILURES ? ts + LOGIN_LOCK_MS : null;
  await db.prepare(
    `INSERT INTO login_attempts (email, ip, failures, locked_until, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(email, ip) DO UPDATE SET failures = excluded.failures, locked_until = excluded.locked_until, updated_at = excluded.updated_at`,
  ).run(e, ip, failures, lockedUntil, ts);
  return { failures, lockedUntil };
}

export async function resetLoginAttempts(email: string, ip: string): Promise<void>{
  await getDb().prepare('DELETE FROM login_attempts WHERE email = ? AND ip = ?').run(email.toLowerCase(), ip);
}


/* ---------------- Password reset tokens (hashed at rest) ----------------
 * Only the SHA-256 hash of the emailed token is stored. Tokens are
 * single-use, expire quickly, and issuing a new one invalidates older
 * unused tokens for the same user. */
export interface PasswordResetRow {
  id: string; user_id: string; email: string; token_hash: string;
  expires_at: number; used_at: number | null; created_at: number;
}

export async function createPasswordReset(userId: string, email: string, tokenHash: string, expiresAt: number): Promise<string>{
  const db = getDb();
  const ts = now();
  await db.prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(ts, userId);
  const id = uid('pwr');
  await db.prepare('INSERT INTO password_resets (id, user_id, email, token_hash, expires_at, used_at, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)')
    .run(id, userId, email.toLowerCase(), tokenHash, expiresAt, ts);
  return id;
}

export async function getPasswordResetByHash(tokenHash: string): Promise<PasswordResetRow | undefined>{
  return await getDb().prepare('SELECT * FROM password_resets WHERE token_hash = ?').get(tokenHash) as unknown as PasswordResetRow | undefined;
}

export async function markPasswordResetUsed(id: string): Promise<void>{
  await getDb().prepare('UPDATE password_resets SET used_at = ? WHERE id = ?').run(now(), id);
}

export async function invalidatePasswordResets(userId: string, exceptId?: string): Promise<void>{
  const db = getDb();
  if (exceptId) {
    await db.prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL AND id != ?').run(now(), userId, exceptId);
  } else {
    await db.prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(now(), userId);
  }
}
