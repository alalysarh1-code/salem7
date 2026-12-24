-- ENJAZ FORCE schema v4: world-class upgrade
-- Campaign economics + members, schedulable activities, lead grades,
-- forecast categories, ticket SLAs, inbox assignment, knowledge embeddings,
-- thread notes, and organization API tokens.

ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS budget REAL DEFAULT 0;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS expected_revenue REAL DEFAULT 0;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS actual_cost REAL DEFAULT 0;
ALTER TABLE activities ADD COLUMN IF NOT EXISTS due_at BIGINT;
ALTER TABLE activities ADD COLUMN IF NOT EXISTS done_at BIGINT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS grade TEXT DEFAULT 'D';
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS forecast_category TEXT DEFAULT 'pipeline';
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS sla_due_at BIGINT;
ALTER TABLE agent_threads ADD COLUMN IF NOT EXISTS assigned_member_id TEXT;
ALTER TABLE agent_threads ADD COLUMN IF NOT EXISTS priority TEXT DEFAULT 'normal';
ALTER TABLE knowledge_sources ADD COLUMN IF NOT EXISTS embedding TEXT;

CREATE TABLE IF NOT EXISTS campaign_members (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  campaign_id TEXT NOT NULL,
  member_type TEXT NOT NULL,
  member_id TEXT NOT NULL,
  status TEXT DEFAULT 'sent',
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  UNIQUE (campaign_id, member_type, member_id)
);
CREATE INDEX IF NOT EXISTS idx_cm_org ON campaign_members(org_id);
CREATE INDEX IF NOT EXISTS idx_cm_campaign ON campaign_members(campaign_id);

CREATE TABLE IF NOT EXISTS thread_notes (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  thread_id TEXT NOT NULL,
  author_id TEXT,
  body TEXT NOT NULL,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tn_thread ON thread_notes(thread_id);

CREATE TABLE IF NOT EXISTS api_tokens (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  scopes TEXT NOT NULL DEFAULT '["read"]',
  created_by TEXT,
  last_used_at BIGINT,
  expires_at BIGINT,
  revoked_at BIGINT,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_apitok_hash ON api_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_apitok_org ON api_tokens(org_id);

INSERT INTO schema_migrations (version, name, applied_at) VALUES
  (4, 'world-class-crm-inbox-tokens', (extract(epoch from now()) * 1000)::bigint)
ON CONFLICT (version) DO NOTHING;
