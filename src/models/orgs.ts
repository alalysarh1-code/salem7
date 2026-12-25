import { getDb } from '../core/db.js';
import { uid, now, slugify } from '../core/util.js';
import type { Locale } from '../core/i18n.js';
import type { Org, OrgMember } from '../core/types.js';

async function uniqueSlug(base: string): Promise<string>{
  const db = getDb();
  let slug = await slugify(base) || 'org';
  let n = 1;
  while (await db.prepare('SELECT 1 FROM organizations WHERE slug = ?').get(slug)) {
    slug = `${await slugify(base) || 'org'}-${n++}`;
  }
  return slug;
}

export async function createOrg(opts: { name: string; locale?: Locale; planId?: string | null }): Promise<Org>{
  const db = getDb();
  const id = uid('org');
  const ts = now();
  const slug = await uniqueSlug(opts.name);
  await db.prepare(
    `INSERT INTO organizations (id, name, slug, plan_id, status, locale, settings, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'active', ?, '{}', ?, ?)`,
  ).run(id, opts.name, slug, opts.planId ?? null, opts.locale ?? 'en', ts, ts);
  return (await getOrgById(id))!;
}

export async function getOrgById(id: string): Promise<Org | undefined>{
  return await getDb().prepare('SELECT * FROM organizations WHERE id = ?').get(id) as unknown as Org | undefined;
}

export async function getOrgBySlug(slug: string): Promise<Org | undefined>{
  return await getDb().prepare('SELECT * FROM organizations WHERE slug = ?').get(slug) as unknown as Org | undefined;
}

export async function listUserOrgs(userId: string): Promise<Array<Org & { role: string }>> {
  return await getDb()
    .prepare(
      `SELECT o.*, m.role FROM organizations o
       JOIN org_members m ON m.org_id = o.id
       WHERE m.user_id = ?
       ORDER BY o.created_at DESC`,
    )
    .all(userId) as unknown as Array<Org & { role: string }>;
}

export async function addMember(orgId: string, userId: string, role: string): Promise<OrgMember>{
  const db = getDb();
  const id = uid('mem');
  // INSERT OR IGNORE is SQLite-only syntax; PostgreSQL uses ON CONFLICT DO NOTHING.
  const insertSql = db.engine === 'postgres'
    ? 'INSERT INTO org_members (id, org_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING'
    : 'INSERT OR IGNORE INTO org_members (id, org_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)';
  await db.prepare(insertSql).run(
    id,
    orgId,
    userId,
    role,
    now(),
  );
  return db
    .prepare('SELECT * FROM org_members WHERE org_id = ? AND user_id = ?')
    .get(orgId, userId) as unknown as OrgMember;
}

export async function getMembership(orgId: string, userId: string): Promise<OrgMember | undefined>{
  return await getDb()
    .prepare('SELECT * FROM org_members WHERE org_id = ? AND user_id = ?')
    .get(orgId, userId) as unknown as OrgMember | undefined;
}

export async function listMembers(orgId: string): Promise<Array<OrgMember & { email: string; name: string }>> {
  return await getDb()
    .prepare(
      `SELECT m.*, u.email, u.name FROM org_members m
       JOIN users u ON u.id = m.user_id
       WHERE m.org_id = ?
       ORDER BY m.role DESC, u.name ASC`,
    )
    .all(orgId) as unknown as Array<OrgMember & { email: string; name: string }>;
}

export async function updateOrg(id: string, patch: Partial<Pick<Org, 'name' | 'locale' | 'plan_id' | 'status' | 'settings'>>): Promise<void>{
  const db = getDb();
  const sets: string[] = [];
  const vals: unknown[] = [];
  for (const k of ['name', 'locale', 'plan_id', 'status', 'settings'] as const) {
    if (k in patch && patch[k] !== undefined) {
      sets.push(`${k} = ?`);
      vals.push(patch[k] as unknown);
    }
  }
  if (!sets.length) return;
  sets.push('updated_at = ?');
  vals.push(now(), id);
  await db.prepare(`UPDATE organizations SET ${sets.join(', ')} WHERE id = ?`).run(...(vals as never[]));
}

/* ---------------- Invitations ---------------- */
export async function createInvitation(orgId: string, email: string, role: string): Promise<{ token: string; id: string }> {
  const db = getDb();
  const id = uid('inv');
  const token = uid('tok');
  const ts = now();
  await db.prepare(
    `INSERT INTO invitations (id, org_id, email, role, token, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, orgId, email.toLowerCase(), role, token, ts + 1000 * 60 * 60 * 72, ts);
  return { token, id };
}

export async function getInvitationByToken(token: string): Promise<{ id: string; org_id: string; email: string; role: string; expires_at: number; used_at: number | null } | undefined> {
  return await getDb().prepare('SELECT * FROM invitations WHERE token = ?').get(token) as
    | { id: string; org_id: string; email: string; role: string; expires_at: number; used_at: number | null }
    | undefined;
}

export async function countPendingInvitations(orgId: string): Promise<number>{
  const r = await getDb().prepare('SELECT COUNT(*) AS c FROM invitations WHERE org_id = ? AND used_at IS NULL AND expires_at > ?').get(orgId, now()) as { c: number };
  return r.c;
}

export async function markInvitationUsed(token: string): Promise<void>{
  await getDb().prepare('UPDATE invitations SET used_at = ? WHERE token = ?').run(now(), token);
}

/* ---------------- Membership administration (platform / org admins) ---------------- */
export async function setMemberRole(orgId: string, userId: string, role: string): Promise<OrgMember | undefined>{
  const db = getDb();
  await db.prepare('UPDATE org_members SET role = ? WHERE org_id = ? AND user_id = ?').run(role, orgId, userId);
  return await db.prepare('SELECT * FROM org_members WHERE org_id = ? AND user_id = ?').get(orgId, userId) as unknown as OrgMember | undefined;
}

export async function removeMember(orgId: string, userId: string): Promise<boolean>{
  return (await getDb().prepare('DELETE FROM org_members WHERE org_id = ? AND user_id = ?').run(orgId, userId)).changes > 0;
}

export async function countMembersByRole(orgId: string, role: string): Promise<number>{
  const r = await getDb().prepare('SELECT COUNT(*) AS c FROM org_members WHERE org_id = ? AND role = ?').get(orgId, role) as { c: number };
  return r.c;
}
