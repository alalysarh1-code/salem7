-- =====================================================================
-- ENJAZ FORCE — PostgreSQL initial schema (migration 001)
-- Generated from the SQLite baseline in src/core/db.ts with type mapping:
--   INTEGER (epoch-ms / counts) -> BIGINT (epoch ms exceeds int4 range)
--   TEXT / REAL                 -> unchanged (PG equivalents)
-- Apply:  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f 001_initial.sql
-- Verify: node scripts/verify-postgres-migration.mjs   (PGlite WASM check)
-- =====================================================================

-- foreign keys are declared inline where applicable

/* ---------------- Platform / global ---------------- */
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL DEFAULT 'en',
  is_platform_admin BIGINT NOT NULL DEFAULT 0,
  token_version BIGINT NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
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
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orgs_slug ON organizations(slug);

CREATE TABLE IF NOT EXISTS org_members (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL,
  created_at BIGINT NOT NULL,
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
  expires_at BIGINT NOT NULL,
  used_at BIGINT,
  created_at BIGINT NOT NULL
);

/* ---------------- CRM (tenant scoped) ---------------- */
CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, first_name TEXT, last_name TEXT,
  email TEXT, phone TEXT, company TEXT, job_title TEXT, lifecycle_stage TEXT DEFAULT 'lead',
  owner_id TEXT, tags TEXT DEFAULT '[]', custom_fields TEXT DEFAULT '{}',
  created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_contacts_org ON contacts(org_id);
CREATE INDEX IF NOT EXISTS idx_contacts_email ON contacts(email);

CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, name TEXT NOT NULL, industry TEXT,
  website TEXT, phone TEXT, email TEXT, address TEXT, custom_fields TEXT DEFAULT '{}',
  created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_companies_org ON companies(org_id);

CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, contact_id TEXT, company_id TEXT,
  status TEXT DEFAULT 'new', score BIGINT DEFAULT 0, source TEXT, owner_id TEXT,
  notes TEXT, custom_fields TEXT DEFAULT '{}', created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_leads_org ON leads(org_id);

CREATE TABLE IF NOT EXISTS pipelines (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, name TEXT NOT NULL, stages TEXT NOT NULL DEFAULT '[]',
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pipelines_org ON pipelines(org_id);

CREATE TABLE IF NOT EXISTS opportunities (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, pipeline_id TEXT, name TEXT NOT NULL,
  contact_id TEXT, company_id TEXT, stage TEXT, amount REAL DEFAULT 0, probability BIGINT DEFAULT 0,
  owner_id TEXT, close_date BIGINT, custom_fields TEXT DEFAULT '{}',
  created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_opps_org ON opportunities(org_id);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, title TEXT NOT NULL, description TEXT,
  status TEXT DEFAULT 'open', priority TEXT DEFAULT 'normal', due_date BIGINT,
  assignee_id TEXT, related_type TEXT, related_id TEXT,
  created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tasks_org ON tasks(org_id);

CREATE TABLE IF NOT EXISTS activities (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, type TEXT, subject TEXT, body TEXT,
  related_type TEXT, related_id TEXT, owner_id TEXT, created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activities_org ON activities(org_id);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, name TEXT NOT NULL, description TEXT,
  sku TEXT, price REAL DEFAULT 0, currency TEXT DEFAULT 'USD', tax_rate REAL DEFAULT 0,
  active BIGINT DEFAULT 1, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_products_org ON products(org_id);

CREATE TABLE IF NOT EXISTS quotations (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, number TEXT, contact_id TEXT, company_id TEXT,
  status TEXT DEFAULT 'draft', items TEXT DEFAULT '[]', subtotal REAL DEFAULT 0,
  tax REAL DEFAULT 0, total REAL DEFAULT 0, valid_until BIGINT,
  created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_quotes_org ON quotations(org_id);

CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, number TEXT, contact_id TEXT, subject TEXT,
  description TEXT, status TEXT DEFAULT 'open', priority TEXT DEFAULT 'normal',
  channel TEXT DEFAULT 'other', assigned_to TEXT, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tickets_org ON tickets(org_id);

CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, name TEXT NOT NULL, channel TEXT,
  status TEXT DEFAULT 'draft', audience TEXT DEFAULT '{}', schedule TEXT DEFAULT '{}',
  created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_campaigns_org ON campaigns(org_id);

CREATE TABLE IF NOT EXISTS custom_fields (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, entity TEXT NOT NULL, name TEXT NOT NULL,
  label TEXT NOT NULL, type TEXT NOT NULL, options TEXT DEFAULT '[]', required BIGINT DEFAULT 0,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cf_org ON custom_fields(org_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, user_id TEXT, action TEXT, entity TEXT,
  entity_id TEXT, meta TEXT DEFAULT '{}', created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_org ON audit_logs(org_id);

/* ---------------- AI / Agents ---------------- */
CREATE TABLE IF NOT EXISTS agent_templates (
  id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL, name_ar TEXT,
  category TEXT NOT NULL, sector TEXT DEFAULT 'general', summary TEXT, summary_ar TEXT,
  job_description TEXT, responsibilities TEXT DEFAULT '[]', system_instruction TEXT,
  policies TEXT DEFAULT '[]', tools TEXT DEFAULT '[]', integrations TEXT DEFAULT '[]',
  permissions TEXT DEFAULT '[]', knowledge_sources TEXT DEFAULT '[]', memory_config TEXT DEFAULT '{}',
  pricing TEXT DEFAULT '[]', rating REAL DEFAULT 0, reviews_count BIGINT DEFAULT 0,
  version TEXT DEFAULT '1.0.0', status TEXT DEFAULT 'published', created_by TEXT,
  created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_templates_slug ON agent_templates(slug);
CREATE INDEX IF NOT EXISTS idx_templates_cat ON agent_templates(category);

CREATE TABLE IF NOT EXISTS agent_reviews (
  id TEXT PRIMARY KEY, template_id TEXT NOT NULL, user_id TEXT, org_id TEXT,
  rating BIGINT NOT NULL, title TEXT, comment TEXT, created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reviews_tmpl ON agent_reviews(template_id);

CREATE TABLE IF NOT EXISTS installed_agents (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, template_id TEXT, name TEXT NOT NULL,
  status TEXT DEFAULT 'draft', config TEXT DEFAULT '{}', knowledge TEXT DEFAULT '[]',
  permissions TEXT DEFAULT '[]', tool_overrides TEXT DEFAULT '[]', version TEXT,
  monthly_budget REAL DEFAULT 0, used_budget REAL DEFAULT 0, created_by TEXT,
  created_at BIGINT NOT NULL, activated_at BIGINT
);
CREATE INDEX IF NOT EXISTS idx_agents_org ON installed_agents(org_id);

CREATE TABLE IF NOT EXISTS agent_executions (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, agent_id TEXT, thread_id TEXT, channel TEXT,
  customer_identifier TEXT, intent TEXT, input TEXT, output TEXT, tools_used TEXT DEFAULT '[]',
  status TEXT DEFAULT 'success', cost REAL DEFAULT 0, tokens BIGINT DEFAULT 0, duration_ms BIGINT,
  provider TEXT, model TEXT,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_exec_org ON agent_executions(org_id);
CREATE INDEX IF NOT EXISTS idx_exec_agent ON agent_executions(agent_id);

CREATE TABLE IF NOT EXISTS agent_threads (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, agent_id TEXT, customer_identifier TEXT,
  channel TEXT, status TEXT DEFAULT 'open', crm_contact_id TEXT, last_message_at BIGINT,
  created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_threads_org ON agent_threads(org_id);

CREATE TABLE IF NOT EXISTS agent_messages (
  id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, org_id TEXT NOT NULL, role TEXT NOT NULL,
  content TEXT NOT NULL, created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_msgs_thread ON agent_messages(thread_id);

CREATE TABLE IF NOT EXISTS agent_approvals (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, agent_id TEXT, execution_id TEXT, type TEXT,
  payload TEXT DEFAULT '{}', status TEXT DEFAULT 'pending', resolved_by TEXT,
  created_at BIGINT NOT NULL, resolved_at BIGINT, expires_at BIGINT
);
CREATE INDEX IF NOT EXISTS idx_approvals_org ON agent_approvals(org_id);

CREATE TABLE IF NOT EXISTS agent_memory (
  org_id TEXT NOT NULL, agent_id TEXT NOT NULL, key TEXT NOT NULL, value TEXT DEFAULT '{}',
  updated_at BIGINT NOT NULL, PRIMARY KEY(org_id, agent_id, key)
);

CREATE TABLE IF NOT EXISTS knowledge_sources (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, agent_id TEXT, name TEXT NOT NULL,
  type TEXT NOT NULL, content TEXT DEFAULT '{}', created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_kb_org ON knowledge_sources(org_id);

/* ---------------- Integrations / Connect---------------- */
CREATE TABLE IF NOT EXISTS integrations (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, type TEXT NOT NULL, name TEXT NOT NULL,
  status TEXT DEFAULT 'pending', config TEXT DEFAULT '{}', credentials TEXT DEFAULT '{}',
  last_sync_at BIGINT, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_int_org ON integrations(org_id);

CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY, org_id TEXT, integration_id TEXT, event_type TEXT, payload TEXT DEFAULT '{}',
  received_at BIGINT NOT NULL, processed_at BIGINT, status TEXT DEFAULT 'received', error TEXT
);
CREATE INDEX IF NOT EXISTS idx_wh_org ON webhook_events(org_id);

/* ---------------- Automation---------------- */
CREATE TABLE IF NOT EXISTS workflows (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, name TEXT NOT NULL, description TEXT,
  trigger TEXT DEFAULT '{}', steps TEXT DEFAULT '[]', status TEXT DEFAULT 'draft',
  created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wf_org ON workflows(org_id);

CREATE TABLE IF NOT EXISTS workflow_runs (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, workflow_id TEXT, status TEXT DEFAULT 'running',
  trigger_data TEXT DEFAULT '{}', log TEXT DEFAULT '[]', started_at BIGINT NOT NULL, finished_at BIGINT
);
CREATE INDEX IF NOT EXISTS idx_wfr_org ON workflow_runs(org_id);

/* ---------------- Billing / Commercial---------------- */
CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL, name_ar TEXT,
  description TEXT, price_monthly REAL DEFAULT 0, currency TEXT DEFAULT 'USD', interval TEXT DEFAULT 'month',
  features TEXT DEFAULT '[]', limits TEXT DEFAULT '{}', trial_days BIGINT DEFAULT 0, status TEXT DEFAULT 'active',
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_plans_slug ON plans(slug);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, plan_id TEXT, status TEXT DEFAULT 'active',
  current_period_start BIGINT, current_period_end BIGINT, cancel_at_period_end BIGINT DEFAULT 0,
  created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_subs_org ON subscriptions(org_id);

CREATE TABLE IF NOT EXISTS agent_subscriptions (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, agent_id TEXT, plan TEXT, status TEXT DEFAULT 'active',
  started_at BIGINT NOT NULL, renewal_at BIGINT
);
CREATE INDEX IF NOT EXISTS idx_asub_org ON agent_subscriptions(org_id);

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, number TEXT, amount REAL DEFAULT 0, currency TEXT DEFAULT 'USD',
  status TEXT DEFAULT 'draft', issued_at BIGINT, due_at BIGINT, paid_at BIGINT, items TEXT DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS idx_inv_org ON invoices(org_id);

CREATE TABLE IF NOT EXISTS usage_records (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, metric TEXT, quantity REAL DEFAULT 0,
  cost REAL DEFAULT 0, period TEXT, created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_usage_org ON usage_records(org_id);

CREATE TABLE IF NOT EXISTS billing_events (
  id TEXT PRIMARY KEY, org_id TEXT, type TEXT, amount REAL DEFAULT 0, currency TEXT DEFAULT 'USD',
  meta TEXT DEFAULT '{}', created_at BIGINT NOT NULL
);

/* ---------------- Platform governance---------------- */
CREATE TABLE IF NOT EXISTS security_events (
  id TEXT PRIMARY KEY, org_id TEXT, type TEXT, severity TEXT DEFAULT 'info',
  detail TEXT DEFAULT '{}', created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS platform_settings (
  id TEXT PRIMARY KEY, value TEXT DEFAULT '{}', updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS schema_migrations (
  version BIGINT PRIMARY KEY, name TEXT NOT NULL, applied_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS login_attempts (
  email TEXT NOT NULL, ip TEXT NOT NULL, failures BIGINT NOT NULL DEFAULT 0,
  locked_until BIGINT, updated_at BIGINT NOT NULL,
  PRIMARY KEY(email, ip)
);

INSERT INTO schema_migrations (version, name, applied_at) VALUES
  (1, 'baseline', (extract(epoch from now()) * 1000)::bigint),
  (2, 'session-revocation-approvals-expiry-lockout', (extract(epoch from now()) * 1000)::bigint)
ON CONFLICT (version) DO NOTHING;
