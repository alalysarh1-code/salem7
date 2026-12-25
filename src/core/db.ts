import { createRequire } from 'node:module';
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';
import fs from 'node:fs';

/*
 * node:sqlite is loaded via createRequire so bundlers/test runners (Vite)
 * don't try to resolve the experimental builtin statically. Type-only
 * import above keeps full type safety.
 */
const _require = createRequire(import.meta.url);
const { DatabaseSync } = _require('node:sqlite') as typeof import('node:sqlite');
export type { DatabaseSyncType };
import path from 'node:path';
import { config } from './config.js';
import { logger } from './logger.js';

export type DB = DatabaseSyncType;

let _db: DatabaseSyncType | null = null;

function schemaSql(): string {
  return `
PRAGMA foreign_keys = ON;

/* ---------------- Platform / global ---------------- */
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL DEFAULT 'en',
  is_platform_admin INTEGER NOT NULL DEFAULT 0,
  token_version INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  plan_id TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  locale TEXT NOT NULL DEFAULT 'en',
  settings TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orgs_slug ON organizations(slug);

CREATE TABLE IF NOT EXISTS org_members (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE(org_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_members_user ON org_members(user_id);
CREATE INDEX IF NOT EXISTS idx_members_org ON org_members(org_id);

CREATE TABLE IF NOT EXISTS invitations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL,
  token TEXT UNIQUE NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);

/* ---------------- CRM (tenant scoped) ---------------- */
CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, first_name TEXT, last_name TEXT,
  email TEXT, phone TEXT, company TEXT, job_title TEXT, lifecycle_stage TEXT DEFAULT 'lead',
  owner_id TEXT, tags TEXT DEFAULT '[]', custom_fields TEXT DEFAULT '{}',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_contacts_org ON contacts(org_id);
CREATE INDEX IF NOT EXISTS idx_contacts_email ON contacts(email);

CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, name TEXT NOT NULL, industry TEXT,
  website TEXT, phone TEXT, email TEXT, address TEXT, custom_fields TEXT DEFAULT '{}',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_companies_org ON companies(org_id);

CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, contact_id TEXT, company_id TEXT,
  status TEXT DEFAULT 'new', score INTEGER DEFAULT 0, source TEXT, owner_id TEXT,
  notes TEXT, custom_fields TEXT DEFAULT '{}', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_leads_org ON leads(org_id);

CREATE TABLE IF NOT EXISTS pipelines (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, name TEXT NOT NULL, stages TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pipelines_org ON pipelines(org_id);

CREATE TABLE IF NOT EXISTS opportunities (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, pipeline_id TEXT, name TEXT NOT NULL,
  contact_id TEXT, company_id TEXT, stage TEXT, amount REAL DEFAULT 0, probability INTEGER DEFAULT 0,
  owner_id TEXT, close_date INTEGER, custom_fields TEXT DEFAULT '{}',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_opps_org ON opportunities(org_id);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, title TEXT NOT NULL, description TEXT,
  status TEXT DEFAULT 'open', priority TEXT DEFAULT 'normal', due_date INTEGER,
  assignee_id TEXT, related_type TEXT, related_id TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tasks_org ON tasks(org_id);

CREATE TABLE IF NOT EXISTS activities (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, type TEXT, subject TEXT, body TEXT,
  related_type TEXT, related_id TEXT, owner_id TEXT, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activities_org ON activities(org_id);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, name TEXT NOT NULL, description TEXT,
  sku TEXT, price REAL DEFAULT 0, currency TEXT DEFAULT 'USD', tax_rate REAL DEFAULT 0,
  active INTEGER DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_products_org ON products(org_id);

CREATE TABLE IF NOT EXISTS quotations (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, number TEXT, contact_id TEXT, company_id TEXT,
  status TEXT DEFAULT 'draft', items TEXT DEFAULT '[]', subtotal REAL DEFAULT 0,
  tax REAL DEFAULT 0, total REAL DEFAULT 0, valid_until INTEGER,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_quotes_org ON quotations(org_id);

CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, number TEXT, contact_id TEXT, subject TEXT,
  description TEXT, status TEXT DEFAULT 'open', priority TEXT DEFAULT 'normal',
  channel TEXT DEFAULT 'other', assigned_to TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tickets_org ON tickets(org_id);

CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, name TEXT NOT NULL, channel TEXT,
  status TEXT DEFAULT 'draft', audience TEXT DEFAULT '{}', schedule TEXT DEFAULT '{}',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_campaigns_org ON campaigns(org_id);

CREATE TABLE IF NOT EXISTS custom_fields (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, entity TEXT NOT NULL, name TEXT NOT NULL,
  label TEXT NOT NULL, type TEXT NOT NULL, options TEXT DEFAULT '[]', required INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cf_org ON custom_fields(org_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, user_id TEXT, action TEXT, entity TEXT,
  entity_id TEXT, meta TEXT DEFAULT '{}', created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_org ON audit_logs(org_id);

/* ---------------- AI / Agents ---------------- */
CREATE TABLE IF NOT EXISTS agent_templates (
  id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL, name_ar TEXT,
  category TEXT NOT NULL, sector TEXT DEFAULT 'general', summary TEXT, summary_ar TEXT,
  job_description TEXT, responsibilities TEXT DEFAULT '[]', system_instruction TEXT,
  policies TEXT DEFAULT '[]', tools TEXT DEFAULT '[]', integrations TEXT DEFAULT '[]',
  permissions TEXT DEFAULT '[]', knowledge_sources TEXT DEFAULT '[]', memory_config TEXT DEFAULT '{}',
  pricing TEXT DEFAULT '[]', rating REAL DEFAULT 0, reviews_count INTEGER DEFAULT 0,
  version TEXT DEFAULT '1.0.0', status TEXT DEFAULT 'published', created_by TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_templates_slug ON agent_templates(slug);
CREATE INDEX IF NOT EXISTS idx_templates_cat ON agent_templates(category);

CREATE TABLE IF NOT EXISTS agent_reviews (
  id TEXT PRIMARY KEY, template_id TEXT NOT NULL, user_id TEXT, org_id TEXT,
  rating INTEGER NOT NULL, title TEXT, comment TEXT, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reviews_tmpl ON agent_reviews(template_id);

CREATE TABLE IF NOT EXISTS installed_agents (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, template_id TEXT, name TEXT NOT NULL,
  status TEXT DEFAULT 'draft', config TEXT DEFAULT '{}', knowledge TEXT DEFAULT '[]',
  permissions TEXT DEFAULT '[]', tool_overrides TEXT DEFAULT '[]', version TEXT,
  monthly_budget REAL DEFAULT 0, used_budget REAL DEFAULT 0, created_by TEXT,
  created_at INTEGER NOT NULL, activated_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_agents_org ON installed_agents(org_id);

CREATE TABLE IF NOT EXISTS agent_executions (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, agent_id TEXT, thread_id TEXT, channel TEXT,
  customer_identifier TEXT, intent TEXT, input TEXT, output TEXT, tools_used TEXT DEFAULT '[]',
  status TEXT DEFAULT 'success', cost REAL DEFAULT 0, tokens INTEGER DEFAULT 0, duration_ms INTEGER,
  provider TEXT, model TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_exec_org ON agent_executions(org_id);
CREATE INDEX IF NOT EXISTS idx_exec_agent ON agent_executions(agent_id);

CREATE TABLE IF NOT EXISTS agent_threads (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, agent_id TEXT, customer_identifier TEXT,
  channel TEXT, status TEXT DEFAULT 'open', crm_contact_id TEXT, last_message_at INTEGER,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_threads_org ON agent_threads(org_id);

CREATE TABLE IF NOT EXISTS agent_messages (
  id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, org_id TEXT NOT NULL, role TEXT NOT NULL,
  content TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_msgs_thread ON agent_messages(thread_id);

CREATE TABLE IF NOT EXISTS agent_approvals (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, agent_id TEXT, execution_id TEXT, type TEXT,
  payload TEXT DEFAULT '{}', status TEXT DEFAULT 'pending', resolved_by TEXT,
  created_at INTEGER NOT NULL, resolved_at INTEGER, expires_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_approvals_org ON agent_approvals(org_id);

CREATE TABLE IF NOT EXISTS agent_memory (
  org_id TEXT NOT NULL, agent_id TEXT NOT NULL, key TEXT NOT NULL, value TEXT DEFAULT '{}',
  updated_at INTEGER NOT NULL, PRIMARY KEY(org_id, agent_id, key)
);

CREATE TABLE IF NOT EXISTS knowledge_sources (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, agent_id TEXT, name TEXT NOT NULL,
  type TEXT NOT NULL, content TEXT DEFAULT '{}', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_kb_org ON knowledge_sources(org_id);

/* ---------------- Integrations / Connect---------------- */
CREATE TABLE IF NOT EXISTS integrations (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, type TEXT NOT NULL, name TEXT NOT NULL,
  status TEXT DEFAULT 'pending', config TEXT DEFAULT '{}', credentials TEXT DEFAULT '{}',
  last_sync_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_int_org ON integrations(org_id);

CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY, org_id TEXT, integration_id TEXT, event_type TEXT, payload TEXT DEFAULT '{}',
  received_at INTEGER NOT NULL, processed_at INTEGER, status TEXT DEFAULT 'received', error TEXT
);
CREATE INDEX IF NOT EXISTS idx_wh_org ON webhook_events(org_id);

/* ---------------- Automation---------------- */
CREATE TABLE IF NOT EXISTS workflows (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, name TEXT NOT NULL, description TEXT,
  trigger TEXT DEFAULT '{}', steps TEXT DEFAULT '[]', status TEXT DEFAULT 'draft',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wf_org ON workflows(org_id);

CREATE TABLE IF NOT EXISTS workflow_runs (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, workflow_id TEXT, status TEXT DEFAULT 'running',
  trigger_data TEXT DEFAULT '{}', log TEXT DEFAULT '[]', started_at INTEGER NOT NULL, finished_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_wfr_org ON workflow_runs(org_id);

/* ---------------- Billing / Commercial---------------- */
CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL, name_ar TEXT,
  description TEXT, price_monthly REAL DEFAULT 0, currency TEXT DEFAULT 'USD', interval TEXT DEFAULT 'month',
  features TEXT DEFAULT '[]', limits TEXT DEFAULT '{}', trial_days INTEGER DEFAULT 0, status TEXT DEFAULT 'active',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_plans_slug ON plans(slug);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, plan_id TEXT, status TEXT DEFAULT 'active',
  current_period_start INTEGER, current_period_end INTEGER, cancel_at_period_end INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_subs_org ON subscriptions(org_id);

CREATE TABLE IF NOT EXISTS agent_subscriptions (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, agent_id TEXT, plan TEXT, status TEXT DEFAULT 'active',
  started_at INTEGER NOT NULL, renewal_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_asub_org ON agent_subscriptions(org_id);

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, number TEXT, amount REAL DEFAULT 0, currency TEXT DEFAULT 'USD',
  status TEXT DEFAULT 'draft', issued_at INTEGER, due_at INTEGER, paid_at INTEGER, items TEXT DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS idx_inv_org ON invoices(org_id);

CREATE TABLE IF NOT EXISTS usage_records (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, metric TEXT, quantity REAL DEFAULT 0,
  cost REAL DEFAULT 0, period TEXT, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_usage_org ON usage_records(org_id);

CREATE TABLE IF NOT EXISTS billing_events (
  id TEXT PRIMARY KEY, org_id TEXT, type TEXT, amount REAL DEFAULT 0, currency TEXT DEFAULT 'USD',
  meta TEXT DEFAULT '{}', created_at INTEGER NOT NULL
);

/* ---------------- Platform governance---------------- */
CREATE TABLE IF NOT EXISTS security_events (
  id TEXT PRIMARY KEY, org_id TEXT, type TEXT, severity TEXT DEFAULT 'info',
  detail TEXT DEFAULT '{}', created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS platform_settings (
  id TEXT PRIMARY KEY, value TEXT DEFAULT '{}', updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS login_attempts (
  email TEXT NOT NULL, ip TEXT NOT NULL, failures INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER, updated_at INTEGER NOT NULL,
  PRIMARY KEY(email, ip)
);
CREATE TABLE IF NOT EXISTS password_resets (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, email TEXT NOT NULL,
  token_hash TEXT NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pwreset_hash ON password_resets(token_hash);
CREATE INDEX IF NOT EXISTS idx_pwreset_user ON password_resets(user_id);
`;
}

/* ---------------- Migrations (versioned, idempotent) ----------------
 * v1: baseline schema (schemaSql above, applied via IF NOT EXISTS).
 * v2: token_version (session revocation), approvals.expires_at,
 *     executions.provider/model, login_attempts lockout table.
 * v3: password_resets table (hashed, expiring, single-use reset tokens).
 * Additive column changes are guarded by PRAGMA table_info so re-runs and
 * upgrades of existing databases are safe. A failing migration aborts boot
 * instead of leaving a half-migrated schema silently in place. */
export const CURRENT_SCHEMA_VERSION = 6;

function columnExists(db: DatabaseSyncType, table: string, column: string): boolean {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return rows.some((r) => r.name === column);
}

function addColumnIfMissing(db: DatabaseSyncType, table: string, column: string, ddl: string): void {
  if (!columnExists(db, table, column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}

export function getMigrationVersion(db: DatabaseSyncType): number {
  try {
    const r = db.prepare('SELECT MAX(version) AS v FROM schema_migrations').get() as { v: number | null };
    return r?.v ?? 0;
  } catch {
    return 0;
  }
}

export function applyMigrations(db: DatabaseSyncType): number {
  const applied = getMigrationVersion(db);
  const nowMs = Date.now();
  const record = (version: number, name: string) =>
    db.prepare('INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(version, name, nowMs);
  if (applied < 1) record(1, 'baseline');
  if (applied < 2) {
    addColumnIfMissing(db, 'users', 'token_version', 'INTEGER NOT NULL DEFAULT 0');
    addColumnIfMissing(db, 'agent_approvals', 'expires_at', 'INTEGER');
    addColumnIfMissing(db, 'agent_executions', 'provider', 'TEXT');
    addColumnIfMissing(db, 'agent_executions', 'model', 'TEXT');
    db.exec('CREATE TABLE IF NOT EXISTS login_attempts (email TEXT NOT NULL, ip TEXT NOT NULL, failures INTEGER NOT NULL DEFAULT 0, locked_until INTEGER, updated_at INTEGER NOT NULL, PRIMARY KEY(email, ip))');
    record(2, 'session-revocation-approvals-expiry-lockout');
  }
  if (applied < 3) {
    db.exec(`CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, email TEXT NOT NULL,
      token_hash TEXT NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER,
      created_at INTEGER NOT NULL
    )`);
    db.exec('CREATE INDEX IF NOT EXISTS idx_pwreset_hash ON password_resets(token_hash)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_pwreset_user ON password_resets(user_id)');
    record(3, 'password-resets');
  }
  if (applied < 4) {
    // World-class platform upgrade: campaign members, activity scheduling,
    // lead grades, forecast categories, ticket SLAs, inbox assignment,
    // semantic knowledge embeddings, and organization API tokens.
    addColumnIfMissing(db, 'campaigns', 'budget', 'REAL DEFAULT 0');
    addColumnIfMissing(db, 'campaigns', 'expected_revenue', 'REAL DEFAULT 0');
    addColumnIfMissing(db, 'campaigns', 'actual_cost', 'REAL DEFAULT 0');
    addColumnIfMissing(db, 'activities', 'due_at', 'INTEGER');
    addColumnIfMissing(db, 'activities', 'done_at', 'INTEGER');
    addColumnIfMissing(db, 'leads', 'grade', "TEXT DEFAULT 'D'");
    addColumnIfMissing(db, 'opportunities', 'forecast_category', "TEXT DEFAULT 'pipeline'");
    addColumnIfMissing(db, 'tickets', 'sla_due_at', 'INTEGER');
    addColumnIfMissing(db, 'agent_threads', 'assigned_member_id', 'TEXT');
    addColumnIfMissing(db, 'agent_threads', 'priority', "TEXT DEFAULT 'normal'");
    addColumnIfMissing(db, 'knowledge_sources', 'embedding', 'TEXT');
    db.exec(`CREATE TABLE IF NOT EXISTS campaign_members (
      id TEXT PRIMARY KEY, org_id TEXT NOT NULL, campaign_id TEXT NOT NULL,
      member_type TEXT NOT NULL, member_id TEXT NOT NULL, status TEXT DEFAULT 'sent',
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
      UNIQUE(campaign_id, member_type, member_id)
    )`);
    db.exec('CREATE INDEX IF NOT EXISTS idx_cm_org ON campaign_members(org_id)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_cm_campaign ON campaign_members(campaign_id)');
    db.exec(`CREATE TABLE IF NOT EXISTS thread_notes (
      id TEXT PRIMARY KEY, org_id TEXT NOT NULL, thread_id TEXT NOT NULL,
      author_id TEXT, body TEXT NOT NULL, created_at INTEGER NOT NULL
    )`);
    db.exec('CREATE INDEX IF NOT EXISTS idx_tn_thread ON thread_notes(thread_id)');
    db.exec(`CREATE TABLE IF NOT EXISTS api_tokens (
      id TEXT PRIMARY KEY, org_id TEXT NOT NULL, name TEXT NOT NULL,
      token_hash TEXT NOT NULL, scopes TEXT NOT NULL DEFAULT '["read"]',
      created_by TEXT, last_used_at INTEGER, expires_at INTEGER, revoked_at INTEGER,
      created_at INTEGER NOT NULL
    )`);
    db.exec('CREATE INDEX IF NOT EXISTS idx_apitok_hash ON api_tokens(token_hash)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_apitok_org ON api_tokens(org_id)');
    record(4, 'world-class-crm-inbox-tokens');
  }
  if (applied < 5) {
    // Four-product architecture: agent kinds (ai_agent vs digital_employee),
    // CRM-independence flag, workflow/agent versioning, approval-suspended
    // run context, custom objects, and validation rules.
    addColumnIfMissing(db, 'installed_agents', 'kind', "TEXT DEFAULT 'digital_employee'");
    addColumnIfMissing(db, 'installed_agents', 'crm_connected', 'INTEGER DEFAULT 1');
    addColumnIfMissing(db, 'workflows', 'version', 'INTEGER DEFAULT 1');
    addColumnIfMissing(db, 'workflow_runs', 'idempotency_key', 'TEXT');
    addColumnIfMissing(db, 'workflow_runs', 'context', 'TEXT');
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_wfr_idem ON workflow_runs(workflow_id, idempotency_key) WHERE idempotency_key IS NOT NULL');
    db.exec(`CREATE TABLE IF NOT EXISTS workflow_versions (
      id TEXT PRIMARY KEY, org_id TEXT NOT NULL, workflow_id TEXT NOT NULL,
      version INTEGER NOT NULL, trigger TEXT DEFAULT '{}', steps TEXT DEFAULT '[]',
      status TEXT DEFAULT 'draft', created_at INTEGER NOT NULL
    )`);
    db.exec('CREATE INDEX IF NOT EXISTS idx_wv_org ON workflow_versions(org_id)');
    db.exec(`CREATE TABLE IF NOT EXISTS agent_versions (
      id TEXT PRIMARY KEY, org_id TEXT NOT NULL, agent_id TEXT NOT NULL,
      version TEXT, snapshot TEXT DEFAULT '{}', created_at INTEGER NOT NULL
    )`);
    db.exec('CREATE INDEX IF NOT EXISTS idx_av_agent ON agent_versions(agent_id)');
    db.exec(`CREATE TABLE IF NOT EXISTS custom_objects (
      id TEXT PRIMARY KEY, org_id TEXT NOT NULL, slug TEXT NOT NULL,
      label TEXT NOT NULL, label_ar TEXT, fields TEXT DEFAULT '[]', icon TEXT,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
      UNIQUE(org_id, slug)
    )`);
    db.exec('CREATE INDEX IF NOT EXISTS idx_cos_org ON custom_objects(org_id)');
    db.exec(`CREATE TABLE IF NOT EXISTS custom_object_records (
      id TEXT PRIMARY KEY, org_id TEXT NOT NULL, object_id TEXT NOT NULL,
      data TEXT DEFAULT '{}', owner_id TEXT,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )`);
    db.exec('CREATE INDEX IF NOT EXISTS idx_cor_org ON custom_object_records(org_id)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_cor_object ON custom_object_records(object_id)');
    db.exec(`CREATE TABLE IF NOT EXISTS validation_rules (
      id TEXT PRIMARY KEY, org_id TEXT NOT NULL, entity TEXT NOT NULL, field TEXT NOT NULL,
      rule TEXT NOT NULL, param TEXT, message TEXT, active INTEGER DEFAULT 1,
      created_at INTEGER NOT NULL
    )`);
    db.exec('CREATE INDEX IF NOT EXISTS idx_vr_org ON validation_rules(org_id)');
    record(5, 'four-product-architecture');
  }
  if (applied < 6) {
    // Custom-object layouts: per-object ordered list/detail field selection.
    addColumnIfMissing(db, 'custom_objects', 'layout', 'TEXT');
    record(6, 'custom-object-layouts');
  }
  return getMigrationVersion(db);
}

/* ---------------- Async Db facade (SQLite + PostgreSQL) ----------------
 * All repositories run against this async interface. SQLite (node:sqlite,
 * synchronous under the hood) and PostgreSQL (pg pool, see core/postgres.ts)
 * both implement it. Statements are async: callers MUST await every call.
 * SQL uses `?` placeholders on both engines (the PostgreSQL implementation
 * converts them to $n); shared SQL must avoid engine-specific syntax. */

export type DbEngine = 'sqlite' | 'postgres';

export interface DbStatement {
  get<T = Record<string, unknown>>(...params: unknown[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(...params: unknown[]): Promise<T[]>;
  run(...params: unknown[]): Promise<{ changes: number }>;
}

export interface Db {
  readonly engine: DbEngine;
  prepare(sql: string): DbStatement;
  exec(sql: string): Promise<void>;
  get<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]>;
  run(sql: string, ...params: unknown[]): Promise<{ changes: number }>;
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
}

function normParams(params: unknown[]): unknown[] {
  return params.map((v) => (v === undefined ? null : v));
}

class SqliteDb implements Db {
  readonly engine = 'sqlite' as const;
  private txDepth = 0;
  constructor(private raw: DatabaseSyncType) {}

  prepare(sql: string): DbStatement {
    const stmt = this.raw.prepare(sql);
    return {
      get: async (...params: unknown[]) => stmt.get(...(normParams(params) as never[])) as never,
      all: async (...params: unknown[]) => stmt.all(...(normParams(params) as never[])) as never[],
      run: async (...params: unknown[]) => {
        const r = stmt.run(...(normParams(params) as never[]));
        return { changes: Number(r.changes ?? 0) };
      },
    };
  }
  async exec(sql: string): Promise<void> { this.raw.exec(sql); }
  async get<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | undefined> {
    return this.prepare(sql).get<T>(...params);
  }
  async all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]> {
    return this.prepare(sql).all<T>(...params);
  }
  async run(sql: string, ...params: unknown[]): Promise<{ changes: number }> {
    return this.prepare(sql).run(...params);
  }
  async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
    const depth = ++this.txDepth;
    this.raw.exec(depth === 1 ? 'BEGIN' : `SAVEPOINT sp${depth}`);
    try {
      const result = await fn(this);
      this.raw.exec(depth === 1 ? 'COMMIT' : `RELEASE sp${depth}`);
      return result;
    } catch (e) {
      try { this.raw.exec(depth === 1 ? 'ROLLBACK' : `ROLLBACK TO sp${depth}`); } catch { /* ignore */ }
      throw e;
    } finally {
      this.txDepth--;
    }
  }
}

let _impl: Db | null = null;
let _sqliteVersion = 0;

/** Install the active engine implementation (PostgreSQL runtime mode). */
export function setDbImpl(impl: Db): void { _impl = impl; }
export function dbEngine(): DbEngine { return _impl ? _impl.engine : 'sqlite'; }

function openSqlite(): DatabaseSyncType {
  if (_db) return _db;
  const dbPath = config.databasePath;
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA busy_timeout = 5000');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(schemaSql());
  _sqliteVersion = applyMigrations(db);
  _db = db;
  logger.info('database ready (node:sqlite)', { path: dbPath, schemaVersion: _sqliteVersion });
  return db;
}

/** Active database facade. In PostgreSQL mode (set at boot) this is the pg-backed implementation. */
export function getDb(): Db {
  if (_impl) return _impl;
  _impl = new SqliteDb(openSqlite());
  return _impl;
}

export async function dbHealth(): Promise<{ ok: boolean; schemaVersion: number; engine: DbEngine }> {
  try {
    const db = getDb();
    const r = await db.prepare('SELECT COUNT(*) AS c FROM users').get<{ c: number | string }>();
    return {
      // PostgreSQL returns int8 (COUNT) as a string via the pg driver.
      ok: r !== undefined && Number.isFinite(Number(r.c)),
      schemaVersion: db.engine === 'postgres' ? CURRENT_SCHEMA_VERSION : (_sqliteVersion || CURRENT_SCHEMA_VERSION),
      engine: db.engine,
    };
  } catch {
    return { ok: false, schemaVersion: 0, engine: dbEngine() };
  }
}

export async function closeDb(): Promise<void> {
  if (_db) {
    try { _db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch { /* ignore */ }
    try { _db.close(); } catch { /* ignore */ }
    _db = null;
  }
  _impl = null;
}
