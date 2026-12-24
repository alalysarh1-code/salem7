import { getDb } from '../core/db.js';
import { uid, now, slugify } from '../core/util.js';
import type { Locale } from '../core/i18n.js';
import type { Org, OrgMember } from '../core/types.js';

function uniqueSlug(base: string): string {
  const db = getDb();
  let slug = slugify(base) || 'org';
  let n = 1;
  while (db.prepare('SELECT 1 FROM organizations WHERE slug = ?').get(slug)) {
    slug = `${slugify(base) || 'org'}-${n++}`;
  }
  return slug;
}

export function createOrg(opts: { name: string; locale?: Locale; planId?: string | null }): Org {
  const db = getDb();
  const id = uid('org');
  const ts = now();
  const slug = uniqueSlug(opts.name);
  db.prepare(
    `INSERT INTO organizations (id, name, slug, plan_id, status, locale, settings, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'active', ?, '{}', ?, ?)`,
  ).run(id, opts.name, slug, opts.planId ?? null, opts.locale ?? 'en', ts, ts);
  return getOrgById(id)!;
}

export function getOrgById(id: string): Org | undefined {
  return getDb().prepare('SELECT * FROM organizations WHERE id = ?').get(id) as unknown as Org | undefined;
}

export function getOrgBySlug(slug: string): Org | undefined {
  return getDb().prepare('SELECT * FROM organizations WHERE slug = ?').get(slug) as unknown as Org | undefined;
}

export function listUserOrgs(userId: string): Array<Org & { role: string }> {
  return getDb()
    .prepare(
      `SELECT o.*, m.role FROM organizations o
       JOIN org_members m ON m.org_id = o.id
       WHERE m.user_id = ?
       ORDER BY o.created_at DESC`,
    )
    .all(userId) as unknown as Array<Org & { role: string }>;
}

export function addMember(orgId: string, userId: string, role: string): OrgMember {
  const db = getDb();
  const id = uid('mem');
  db.prepare('INSERT OR IGNORE INTO org_members (id, org_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)').run(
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

export function getMembership(orgId: string, userId: string): OrgMember | undefined {
  return getDb()
    .prepare('SELECT * FROM org_members WHERE org_id = ? AND user_id = ?')
    .get(orgId, userId) as unknown as OrgMember | undefined;
}

export function listMembers(orgId: string): Array<OrgMember & { email: string; name: string }> {
  return getDb()
    .prepare(
      `SELECT m.*, u.email, u.name FROM org_members m
       JOIN users u ON u.id = m.user_id
       WHERE m.org_id = ?
       ORDER BY m.role DESC, u.name ASC`,
    )
    .all(orgId) as unknown as Array<OrgMember & { email: string; name: string }>;
}

export function updateOrg(id: string, patch: Partial<Pick<Org, 'name' | 'locale' | 'plan_id' | 'status' | 'settings'>>): void {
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
  db.prepare(`UPDATE organizations SET ${sets.join(', ')} WHERE id = ?`).run(...(vals as never[]));
}

/* ---------------- Invitations ---------------- */
export function createInvitation(orgId: string, email: string, role: string): { token: string; id: string } {
  const db = getDb();
  const id = uid('inv');
  const token = uid('tok');
  const ts = now();
  db.prepare(
    `INSERT INTO invitations (id, org_id, email, role, token, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, orgId, email.toLowerCase(), role, token, ts + 1000 * 60 * 60 * 72, ts);
  return { token, id };
}

export function getInvitationByToken(token: string): { id: string; org_id: string; email: string; role: string; expires_at: number; used_at: number | null } | undefined {
  return getDb().prepare('SELECT * FROM invitations WHERE token = ?').get(token) as
    | { id: string; org_id: string; email: string; role: string; expires_at: number; used_at: number | null }
    | undefined;
}

export function countPendingInvitations(orgId: string): number {
  const r = getDb().prepare('SELECT COUNT(*) AS c FROM invitations WHERE org_id = ? AND used_at IS NULL AND expires_at > ?').get(orgId, now()) as { c: number };
  return r.c;
}

export function markInvitationUsed(token: string): void {
  getDb().prepare('UPDATE invitations SET used_at = ? WHERE token = ?').run(now(), token);
}

/* ---------------- Membership administration (platform / org admins) ---------------- */
export function setMemberRole(orgId: string, userId: string, role: string): OrgMember | undefined {
  const db = getDb();
  db.prepare('UPDATE org_members SET role = ? WHERE org_id = ? AND user_id = ?').run(role, orgId, userId);
  return db.prepare('SELECT * FROM org_members WHERE org_id = ? AND user_id = ?').get(orgId, userId) as unknown as OrgMember | undefined;
}

export function removeMember(orgId: string, userId: string): boolean {
  return getDb().prepare('DELETE FROM org_members WHERE org_id = ? AND user_id = ?').run(orgId, userId).changes > 0;
}

export function countMembersByRole(orgId: string, role: string): number {
  const r = getDb().prepare('SELECT COUNT(*) AS c FROM org_members WHERE org_id = ? AND role = ?').get(orgId, role) as { c: number };
  return r.c;
}
