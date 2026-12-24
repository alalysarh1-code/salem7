import { getDb } from '../core/db.js';
import { uid, now } from '../core/util.js';

export interface ListOpts {
  search?: string;
  searchFields?: string[];
  status?: string;
  statusField?: string;
  /** Equality filters on real table columns only (validated like ORDER BY). */
  filters?: Record<string, string>;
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
  const defaultOrderBy = opts.orderBy ?? 'created_at';

  let cachedColumns: Set<string> | null = null;
  function tableColumns(): Set<string> {
    if (cachedColumns) return cachedColumns;
    const cols = new Set<string>();
    if (/^[A-Za-z][A-Za-z0-9_]*$/.test(table)) {
      try {
        const rows = db().prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
        for (const r of rows) cols.add(r.name);
      } catch { /* fall through to the regex-only check below */ }
    }
    cachedColumns = cols;
    return cols;
  }

  /** ORDER BY column/direction are interpolated into SQL, so they are
   * strictly validated here (defense in depth on top of route allowlists):
   * the column must be a plain identifier AND exist on this table. */
  function safeOrder(o: ListOpts): { column: string; dir: 'ASC' | 'DESC' } {
    const cols = tableColumns();
    const wanted = o.orderBy && /^[A-Za-z][A-Za-z0-9_]*$/.test(o.orderBy) ? o.orderBy : '';
    const column = wanted && (!cols.size || cols.has(wanted))
      ? wanted
      : (cols.has(defaultOrderBy) ? defaultOrderBy : (cols.has('created_at') ? 'created_at' : defaultOrderBy));
    return { column, dir: o.orderDir === 'ASC' ? 'ASC' : 'DESC' };
  }

  function buildWhere(orgId: string, o: ListOpts): { where: string[]; params: unknown[] } {
    const where: string[] = ['org_id = ?'];
    const params: unknown[] = [orgId];
    if (o.filters) {
      const cols = tableColumns();
      for (const [col, val] of Object.entries(o.filters)) {
        if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(col)) continue;
        if (cols.size && !cols.has(col)) continue;
        where.push(`${col} = ?`);
        params.push(val);
      }
    }
    if (o.search && searchFields.length) {
      const term = `%${o.search.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')}%`;
      const like = searchFields.map((f) => `${f} LIKE ? ESCAPE '\\'`).join(' OR ');
      where.push(`(${like})`);
      for (let i = 0; i < searchFields.length; i++) params.push(term);
    }
    if (o.status && opts.statusField) {
      where.push(`${statusField} = ?`);
      params.push(o.status);
    }
    return { where, params };
  }

  return {
    list(orgId: string, o: ListOpts = {}): T[] {
      const { where, params } = buildWhere(orgId, o);
      const ord = safeOrder(o);
      const sql =
        `SELECT * FROM ${table} WHERE ${where.join(' AND ')} ` +
        `ORDER BY ${ord.column} ${ord.dir} LIMIT ? OFFSET ?`;
      params.push(o.limit ?? 50, o.offset ?? 0);
      return db().prepare(sql).all(...(params as never[])) as unknown as T[];
    },
    count(orgId: string, o: ListOpts = {}): number {
      const { where, params } = buildWhere(orgId, o);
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
      // Only insert columns that exist on this table (append-only tables
      // such as activities/pipelines have no updated_at column).
      const available = tableColumns();
      const cols = Object.keys(full).filter((c) => !available.size || available.has(c));
      const placeholders = cols.map(() => '?').join(', ');
      db()
        .prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`)
        .run(...(cols.map((c) => full[c]) as never[]));
      return Object.fromEntries(cols.map((c) => [c, full[c]])) as unknown as T;
    },
    update(orgId: string, id: string, data: Record<string, unknown>): T | undefined {
      const existing = this.get(orgId, id);
      if (!existing) return undefined;
      const merged: Record<string, unknown> = { ...(existing as Record<string, unknown>), ...data, updated_at: now() };
      const available = tableColumns();
      const cols = Object.keys(merged).filter((c) => c !== 'id' && c !== 'org_id' && (!available.size || available.has(c)));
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
