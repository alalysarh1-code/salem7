import crypto from 'node:crypto';

export function uid(prefix = ''): string {
  const id = crypto.randomUUID().replace(/-/g, '');
  return prefix ? `${prefix}_${id}` : id;
}

export function now(): number {
  return Date.now();
}

export function jsonGet<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'object') return value as T;
  try {
    return JSON.parse(String(value)) as T;
  } catch {
    return fallback;
  }
}

export function jsonSet(value: unknown): string {
  return JSON.stringify(value ?? null);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/* ---------------- Role based access control ---------------- */
export type OrgRole = 'owner' | 'admin' | 'manager' | 'agent' | 'member';

const ROLE_RANK: Record<OrgRole, number> = {
  owner: 100,
  admin: 80,
  manager: 60,
  agent: 40,
  member: 20,
};

export function roleRank(role: string): number {
  return ROLE_RANK[role as OrgRole] ?? 0;
}

/** Returns true if `actor` outranks or equals `target` role (for invitations etc). */
export function atLeast(actor: string, target: OrgRole): boolean {
  return roleRank(actor) >= roleRank(target);
}

/** Capability checks for common operations within an org. */
export function can(role: string, action: AppAction): boolean {
  const rank = roleRank(role);
  const minimums: Record<AppAction, number> = {
    view_org: 20,
    edit_crm: 40,
    manage_team: 80,
    manage_billing: 80,
    manage_integrations: 60,
    manage_agents: 60,
    manage_automation: 60,
    admin_org: 80,
    platform_admin: 999,
  };
  return rank >= (minimums[action] ?? 999);
}

export type AppAction =
  | 'view_org'
  | 'edit_crm'
  | 'manage_team'
  | 'manage_billing'
  | 'manage_integrations'
  | 'manage_agents'
  | 'manage_automation'
  | 'admin_org'
  | 'platform_admin';

/* ---------------- Misc helpers ---------------- */
export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function pick<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {
  const out = {} as Pick<T, K>;
  for (const k of keys) if (k in obj) out[k] = obj[k];
  return out;
}

export function omit<T extends object, K extends keyof T>(obj: T, keys: K[]): Omit<T, K> {
  const out = { ...obj };
  for (const k of keys) delete out[k];
  return out;
}
