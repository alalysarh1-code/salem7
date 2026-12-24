import { getDb } from '../core/db.js';
import { uid, now } from '../core/util.js';

export interface ListOpts {
  search?: string;
  searchFields?: string[];
  status?: string;
  statusField?: string;
  limit?: number;
  offset?: number;
  orderBy?: string;
  orderDir?: 'ASC' | 'DESC';
}

/**
 * Generic tenant-scoped CRUD. Every operation is filtered by org_id so a
 * tenant can never read or write another tenant's records.
 */
export function repo<T extends Record<string, unknown> = Record<string, unknown>>(
  table: string,
  opts: { searchFields?: string[]; statusField?: string; orderBy?: string } = {},
) {
  const db = () => getDb();
  const searchFields = opts.searchFields ?? [];
  const statusField = opts.statusField ?? 'status';
  const orderBy = opts.orderBy ?? 'created_at';

  return {
    list(orgId: string, o: ListOpts = {}): T[] {
      const where: string[] = ['org_id = ?'];
      const params: unknown[] = [orgId];
      if (o.search && searchFields.length) {
        const like = searchFields.map((f) => `${f} LIKE ?`).join(' OR ');
        where.push(`(${like})`);
        for (let i = 0; i < searchFields.length; i++) params.push(`%${o.search}%`);
      }
      if (o.status && opts.statusField) {
        where.push(`${statusField} = ?`);
        params.push(o.status);
      }
      const sql =
        `SELECT * FROM ${table} WHERE ${where.join(' AND ')} ` +
        `ORDER BY ${orderBy} ${o.orderDir ?? 'DESC'} LIMIT ? OFFSET ?`;
      params.push(o.limit ?? 50, o.offset ?? 0);
      return db().prepare(sql).all(...(params as never[])) as unknown as T[];
    },
    count(orgId: string, o: ListOpts = {}): number {
      const where: string[] = ['org_id = ?'];
      const params: unknown[] = [orgId];
      if (o.search && searchFields.length) {
        const like = searchFields.map((f) => `${f} LIKE ?`).join(' OR ');
        where.push(`(${like})`);
        for (let i = 0; i < searchFields.length; i++) params.push(`%${o.search}%`);
      }
      if (o.status && opts.statusField) {
        where.push(`${statusField} = ?`);
        params.push(o.status);
      }
      const row = db()
        .prepare(`SELECT COUNT(*) AS c FROM ${table} WHERE ${where.join(' AND ')}`)
        .get(...(params as never[])) as { c: number };
      return row.c;
    },
    get(orgId: string, id: string): T | undefined {
      return db().prepare(`SELECT * FROM ${table} WHERE org_id = ? AND id = ?`).get(orgId, id) as unknown as T | undefined;
    },
    create(orgId: string, data: Record<string, unknown>): T {
      const full: Record<string, unknown> = {
        id: uid(table.slice(0, 3)),
        org_id: orgId,
        created_at: now(),
        updated_at: now(),
        ...data,
      };
      const cols = Object.keys(full);
      const placeholders = cols.map(() => '?').join(', ');
      db()
        .prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`)
        .run(...(cols.map((c) => full[c]) as never[]));
      return full as unknown as T;
    },
    update(orgId: string, id: string, data: Record<string, unknown>): T | undefined {
      const existing = this.get(orgId, id);
      if (!existing) return undefined;
      const merged: Record<string, unknown> = { ...(existing as Record<string, unknown>), ...data, updated_at: now() };
      const cols = Object.keys(merged).filter((c) => c !== 'id' && c !== 'org_id');
      const set = cols.map((c) => `${c} = ?`).join(', ');
      db()
        .prepare(`UPDATE ${table} SET ${set} WHERE org_id = ? AND id = ?`)
        .run(...(cols.map((c) => merged[c]) as never[]), orgId, id);
      return this.get(orgId, id) as unknown as T | undefined;
    },
    remove(orgId: string, id: string): boolean {
      const r = db().prepare(`DELETE FROM ${table} WHERE org_id = ? AND id = ?`).run(orgId, id);
      return r.changes > 0;
    },
  };
}

export const contactsRepo = repo('contacts', { searchFields: ['first_name', 'last_name', 'email', 'company', 'phone'] });
export const companiesRepo = repo('companies', { searchFields: ['name', 'industry', 'email', 'website'] });
export const leadsRepo = repo('leads', { searchFields: ['status', 'source'], statusField: 'status' });
export const opportunitiesRepo = repo('opportunities', { searchFields: ['name', 'stage'], statusField: 'stage' });
export const tasksRepo = repo('tasks', { searchFields: ['title'], statusField: 'status' });
export const ticketsRepo = repo('tickets', { searchFields: ['subject', 'status'], statusField: 'status' });
export const productsRepo = repo('products', { searchFields: ['name', 'sku'] });
export const quotationsRepo = repo('quotations', { searchFields: ['number', 'status'], statusField: 'status' });
export const campaignsRepo = repo('campaigns', { searchFields: ['name', 'channel'], statusField: 'status' });
export const pipelinesRepo = repo('pipelines');
