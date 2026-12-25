import { getDb } from '../core/db.js';
import { uid, now, jsonGet, jsonSet } from '../core/util.js';
import { validateRecord } from './validation.js';
import { contactsRepo, leadsRepo, opportunitiesRepo, companiesRepo, ticketsRepo } from './repo.js';

/**
 * Custom Objects — genuine tenant-defined business entities (not JSON
 * dumping): a declared schema (fields, types, required, options,
 * references) drives validation, CRUD, search and reporting over typed
 * records stored per tenant.
 */

export interface CustomFieldDef {
  name: string;
  label: string;
  type: 'text' | 'number' | 'email' | 'phone' | 'select' | 'date' | 'boolean' | 'reference';
  required?: boolean;
  options?: string[];
  /** For type=reference: CRM entity base ('contacts'…) or 'custom:<slug>'. */
  reference?: string;
}

export interface CustomObject {
  id: string;
  org_id: string;
  slug: string;
  label: string;
  label_ar: string | null;
  fields: string; // JSON CustomFieldDef[]
  icon: string | null;
  layout: string | null; // JSON { listFields?: string[] } — display field order
  created_at: number;
  updated_at: number;
}

export interface CustomObjectRecord {
  id: string;
  org_id: string;
  object_id: string;
  data: string; // JSON
  owner_id: string | null;
  created_at: number;
  updated_at: number;
}

export async function slugify(input: string): Promise<string>{
  return input.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

export async function listCustomObjects(orgId: string): Promise<CustomObject[]>{
  return await getDb().prepare('SELECT * FROM custom_objects WHERE org_id = ? ORDER BY created_at ASC').all(orgId) as unknown as CustomObject[];
}

export async function getCustomObjectBySlug(orgId: string, slug: string): Promise<CustomObject | undefined>{
  return await getDb().prepare('SELECT * FROM custom_objects WHERE org_id = ? AND slug = ?').get(orgId, slug) as unknown as CustomObject | undefined;
}

export async function getCustomObjectById(orgId: string, id: string): Promise<CustomObject | undefined>{
  return await getDb().prepare('SELECT * FROM custom_objects WHERE org_id = ? AND id = ?').get(orgId, id) as unknown as CustomObject | undefined;
}

export async function createCustomObject(orgId: string, data: { slug?: string; label: string; label_ar?: string; fields: CustomFieldDef[]; icon?: string; layout?: unknown }): Promise<CustomObject>{
  const slug = await slugify(data.slug || data.label);
  if (!slug) throw new Error('A slug is required (letters, digits, dashes).');
  if (await getCustomObjectBySlug(orgId, slug)) throw new Error(`Custom object '${slug}' already exists.`);
  const id = uid('co');
  const ts = now();
  await getDb().prepare('INSERT INTO custom_objects (id, org_id, slug, label, label_ar, fields, icon, layout, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, orgId, slug, data.label, data.label_ar ?? null, jsonSet(data.fields ?? []), data.icon ?? null, jsonSet(data.layout ?? {}), ts, ts);
  return (await getCustomObjectById(orgId, id))!;
}

export async function deleteCustomObject(orgId: string, id: string): Promise<boolean>{
  const db = getDb();
  return db.transaction(async (tx) => {
    await tx.prepare('DELETE FROM custom_object_records WHERE org_id = ? AND object_id = ?').run(orgId, id);
    const r = await tx.prepare('DELETE FROM custom_objects WHERE org_id = ? AND id = ?').run(orgId, id);
    return r.changes > 0;
  });
}

export function objectFields(obj: CustomObject): CustomFieldDef[] {
  return jsonGet<CustomFieldDef[]>(obj.fields, []);
}

const CRM_REFERENCE_REPOS: Record<string, { get: (orgId: string, id: string) => Promise<unknown> }> = {
  contacts: contactsRepo, leads: leadsRepo, opportunities: opportunitiesRepo,
  companies: companiesRepo, tickets: ticketsRepo,
};

async function referenceExists(orgId: string, reference: string, value: string): Promise<boolean>{
  if (reference.startsWith('custom:')) {
    const target = await getCustomObjectBySlug(orgId, reference.slice(7));
    if (!target) return false;
    const row = await getDb().prepare('SELECT id FROM custom_object_records WHERE org_id = ? AND object_id = ? AND id = ?').get(orgId, target.id, value);
    return Boolean(row);
  }
  const repo = CRM_REFERENCE_REPOS[reference];
  return repo ? Boolean(await repo.get(orgId, value)) : true; // unknown reference targets are not blocked
}

/** Validate + normalize a record payload against the object schema and any
 * tenant validation rules. Returns {data} or {errors}. */
export async function validateCustomRecord(orgId: string, obj: CustomObject, input: Record<string, unknown>, mode: 'create' | 'update'): Promise<{ data?: Record<string, unknown>; errors: string[] }> {
  const errors: string[] = [];
  const data: Record<string, unknown> = { ...input };
  for (const f of objectFields(obj)) {
    const present = f.name in data;
    let v = data[f.name];
    if (f.required && mode === 'create' && (v === undefined || v === null || v === '')) {
      errors.push(`${f.label || f.name} is required`);
      continue;
    }
    if (!present || v === undefined || v === null || v === '') continue;
    switch (f.type) {
      case 'number': {
        const n = Number(v);
        if (!Number.isFinite(n)) { errors.push(`${f.label || f.name} must be a number`); break; }
        data[f.name] = n;
        break;
      }
      case 'boolean':
        data[f.name] = v === true || v === 'true' || v === 1 || v === '1';
        break;
      case 'select':
        if (f.options?.length && !f.options.includes(String(v))) errors.push(`${f.label || f.name} must be one of: ${f.options.join(', ')}`);
        break;
      case 'email':
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v))) errors.push(`${f.label || f.name} must be a valid email`);
        break;
      case 'reference':
        if (f.reference && !await referenceExists(orgId, f.reference, String(v))) errors.push(`${f.label || f.name} references a record that does not exist`);
        break;
      case 'date': {
        const t = typeof v === 'number' ? v : new Date(String(v)).getTime();
        if (!Number.isFinite(t)) { errors.push(`${f.label || f.name} must be a valid date`); break; }
        data[f.name] = t;
        break;
      }
      default:
        data[f.name] = String(v);
        break;
    }
  }
  errors.push(...await validateRecord(orgId, `custom:${obj.slug}`, data, mode));
  return errors.length ? { errors } : { data, errors };
}

export async function createCustomRecord(orgId: string, obj: CustomObject, data: Record<string, unknown>, ownerId?: string | null): Promise<CustomObjectRecord>{
  const id = uid('cor');
  const ts = now();
  await getDb().prepare('INSERT INTO custom_object_records (id, org_id, object_id, data, owner_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, orgId, obj.id, jsonSet(data), ownerId ?? null, ts, ts);
  return (await getCustomRecord(orgId, obj, id))!;
}

export async function getCustomRecord(orgId: string, obj: CustomObject, id: string): Promise<CustomObjectRecord | undefined>{
  return await getDb().prepare('SELECT * FROM custom_object_records WHERE org_id = ? AND object_id = ? AND id = ?').get(orgId, obj.id, id) as unknown as CustomObjectRecord | undefined;
}

export async function listCustomRecords(orgId: string, obj: CustomObject, opts: { search?: string; limit?: number; offset?: number } = {}): Promise<{ items: CustomObjectRecord[]; total: number }> {
  const db = getDb();
  const search = (opts.search || '').trim();
  const where = search ? ' AND data LIKE ?' : '';
  const like = `%${search.replace(/[%_]/g, '\\$&')}%`;
  const params: unknown[] = search ? [orgId, obj.id, like, opts.limit ?? 100, opts.offset ?? 0] : [orgId, obj.id, opts.limit ?? 100, opts.offset ?? 0];
  const countParams: unknown[] = search ? [orgId, obj.id, like] : [orgId, obj.id];
  const items = await db.prepare(`SELECT * FROM custom_object_records WHERE org_id = ? AND object_id = ?${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...(params as never[])) as unknown as CustomObjectRecord[];
  const total = (await db.prepare(`SELECT COUNT(*) AS c FROM custom_object_records WHERE org_id = ? AND object_id = ?${where}`).get(...(countParams as never[])) as { c: number }).c;
  return { items, total };
}

export async function updateCustomRecord(orgId: string, obj: CustomObject, id: string, data: Record<string, unknown>): Promise<CustomObjectRecord | undefined>{
  const existing = await getCustomRecord(orgId, obj, id);
  if (!existing) return undefined;
  const merged = { ...jsonGet<Record<string, unknown>>(existing.data, {}), ...data };
  await getDb().prepare('UPDATE custom_object_records SET data = ?, updated_at = ? WHERE org_id = ? AND object_id = ? AND id = ?')
    .run(jsonSet(merged), now(), orgId, obj.id, id);
  return await getCustomRecord(orgId, obj, id);
}

export async function deleteCustomRecord(orgId: string, obj: CustomObject, id: string): Promise<boolean>{
  return (await getDb().prepare('DELETE FROM custom_object_records WHERE org_id = ? AND object_id = ? AND id = ?').run(orgId, obj.id, id)).changes > 0;
}

/** Present a record with parsed data for API responses. */
export function presentRecord(obj: CustomObject, record: CustomObjectRecord): Record<string, unknown> {
  return {
    id: record.id, object_slug: obj.slug, owner_id: record.owner_id,
    data: jsonGet<Record<string, unknown>>(record.data, {}),
    created_at: record.created_at, updated_at: record.updated_at,
  };
}
