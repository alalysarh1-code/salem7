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
  db.prepare(
    `INSERT INTO users (id, email, password_hash, name, locale, is_platform_admin, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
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
  return getUserById(id)!;
}

export function getUserById(id: string): User | undefined {
  return getDb().prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as User | undefined;
}

export function getUserByEmail(email: string): User | undefined {
  return getDb()
    .prepare('SELECT * FROM users WHERE email = ?')
    .get(email.toLowerCase()) as unknown as User | undefined;
}

export async function checkPassword(user: User, password: string): Promise<boolean> {
  return verifyPassword(password, user.password_hash);
}

export function setLocale(userId: string, locale: Locale): void {
  getDb().prepare('UPDATE users SET locale = ?, updated_at = ? WHERE id = ?').run(locale, now(), userId);
}
