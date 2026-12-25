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
 * Generic tenant-scoped CRUD (async; SQLite and PostgreSQL engines).
 * Every operation is filtered by org_id so a tenant can never read or
 * write another tenant's records. Column introspection branches on the
 * active engine (PRAGMA for SQLite, information_schema for PostgreSQL).
 */
export function repo<T extends Record<string, unknown> = Record<string, unknown>>(
  table: string,
  opts: { searchFields?: string[]; statusField?: string; orderBy?: string } = {},
) {
  const searchFields = opts.searchFields ?? [];
  const defaultOrderBy = opts.orderBy ?? 'created_at';

  let cachedColumns: Set<string> | null = null;
  async function tableColumns(): Promise<Set<string>> {
    if (cachedColumns) return cachedColumns;
    const cols = new Set<string>();
    if (/^[A-Za-z][A-Za-z0-9_]*$/.test(table)) {
      try {
        const db = getDb();
        if (db.engine === 'postgres') {
          const rows = await db.prepare(
            "SELECT column_name AS name FROM information_schema.columns WHERE table_name = ? AND table_schema = 'public'",
          ).all<{ name: string }>(table);
          for (const r of rows) cols.add(r.name);
        } else {
          const rows = await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
          for (const r of rows) cols.add(r.name);
        }
      } catch { /* fall through to the regex-only check below */ }
    }
    cachedColumns = cols;
    return cols;
  }

  /** ORDER BY column/direction are interpolated into SQL, so they are
   * strictly validated here (defense in depth on top of route allowlists):
   * the column must be a plain identifier AND exist on this table. */
  async function safeOrder(o: ListOpts): Promise<{ column: string; dir: 'ASC' | 'DESC' }> {
    const cols = await tableColumns();
    const wanted = o.orderBy && /^[A-Za-z][A-Za-z0-9_]*$/.test(o.orderBy) ? o.orderBy : '';
    const column = wanted && (!cols.size || cols.has(wanted))
      ? wanted
      : (cols.has(defaultOrderBy) ? defaultOrderBy : (cols.has('created_at') ? 'created_at' : defaultOrderBy));
    return { column, dir: o.orderDir === 'ASC' ? 'ASC' : 'DESC' };
  }

  async function buildWhere(orgId: string, o: ListOpts): Promise<{ where: string[]; params: unknown[] }> {
    const where: string[] = ['org_id = ?'];
    const params: unknown[] = [orgId];
    if (o.filters) {
      const cols = await tableColumns();
      for (const [col, val] of Object.entries(o.filters)) {
        if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(col)) continue;
        if (cols.size && !cols.has(col)) continue;
        where.push(`${col} = ?`);
        params.push(val);
      }
    }
    if (o.search && searchFields.length) {
      const term = `%${o.search.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')}%`;
      // SQLite LIKE is ASCII case-insensitive; match that on PostgreSQL with ILIKE.
      const op = getDb().engine === 'postgres' ? 'ILIKE' : 'LIKE';
      const like = searchFields.map((f) => `${f} ${op} ? ESCAPE '\\'`).join(' OR ');
      where.push(`(${like})`);
      for (let i = 0; i < searchFields.length; i++) params.push(term);
    }
    if (o.status && opts.statusField) {
      where.push(`${opts.statusField} = ?`);
      params.push(o.status);
    }
    return { where, params };
  }

  const api = {
    async list(orgId: string, o: ListOpts = {}): Promise<T[]> {
      const { where, params } = await buildWhere(orgId, o);
      const ord = await safeOrder(o);
      const sql =
        `SELECT * FROM ${table} WHERE ${where.join(' AND ')} ` +
        `ORDER BY ${ord.column} ${ord.dir} LIMIT ? OFFSET ?`;
      params.push(o.limit ?? 50, o.offset ?? 0);
      return getDb().prepare(sql).all(...params) as unknown as Promise<T[]>;
    },
    async count(orgId: string, o: ListOpts = {}): Promise<number> {
      const { where, params } = await buildWhere(orgId, o);
      const row = await getDb()
        .prepare(`SELECT COUNT(*) AS c FROM ${table} WHERE ${where.join(' AND ')}`)
        .get<{ c: number }>(...params);
      return Number(row?.c ?? 0);
    },
    async get(orgId: string, id: string): Promise<T | undefined> {
      return getDb().prepare(`SELECT * FROM ${table} WHERE org_id = ? AND id = ?`).get(orgId, id) as unknown as Promise<T | undefined>;
    },
    async create(orgId: string, data: Record<string, unknown>): Promise<T> {
      const full: Record<string, unknown> = {
        id: uid(table.slice(0, 3)),
        org_id: orgId,
        created_at: now(),
        updated_at: now(),
        ...data,
      };
      // Only insert columns that exist on this table (append-only tables
      // such as activities/pipelines have no updated_at column).
      const available = await tableColumns();
      const cols = Object.keys(full).filter((c) => !available.size || available.has(c));
      const placeholders = cols.map(() => '?').join(', ');
      await getDb()
        .prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`)
        .run(...cols.map((c) => full[c]));
      return Object.fromEntries(cols.map((c) => [c, full[c]])) as unknown as T;
    },
    async update(orgId: string, id: string, data: Record<string, unknown>): Promise<T | undefined> {
      const existing = await api.get(orgId, id);
      if (!existing) return undefined;
      const merged: Record<string, unknown> = { ...(existing as Record<string, unknown>), ...data, updated_at: now() };
      const available = await tableColumns();
      const cols = Object.keys(merged).filter((c) => c !== 'id' && c !== 'org_id' && (!available.size || available.has(c)));
      const set = cols.map((c) => `${c} = ?`).join(', ');
      await getDb()
        .prepare(`UPDATE ${table} SET ${set} WHERE org_id = ? AND id = ?`)
        .run(...cols.map((c) => merged[c]), orgId, id);
      return api.get(orgId, id);
    },
    async remove(orgId: string, id: string): Promise<boolean> {
      const r = await getDb().prepare(`DELETE FROM ${table} WHERE org_id = ? AND id = ?`).run(orgId, id);
      return r.changes > 0;
    },
  };
  return api;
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
