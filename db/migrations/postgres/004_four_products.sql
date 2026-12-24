-- ENJAZ FORCE schema v5: four-product architecture
-- Agent kinds + CRM-independence, workflow/agent versioning, approval-suspended
-- run context, custom objects, and validation rules.

ALTER TABLE installed_agents ADD COLUMN IF NOT EXISTS kind TEXT DEFAULT 'digital_employee';
ALTER TABLE installed_agents ADD COLUMN IF NOT EXISTS crm_connected INTEGER DEFAULT 1;
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1;
ALTER TABLE workflow_runs ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
ALTER TABLE workflow_runs ADD COLUMN IF NOT EXISTS context TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_wfr_idem ON workflow_runs(workflow_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS workflow_versions (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  workflow_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  trigger TEXT DEFAULT '{}',
  steps TEXT DEFAULT '[]',
  status TEXT DEFAULT 'draft',
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wv_org ON workflow_versions(org_id);

CREATE TABLE IF NOT EXISTS agent_versions (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  version TEXT,
  snapshot TEXT DEFAULT '{}',
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_av_agent ON agent_versions(agent_id);

CREATE TABLE IF NOT EXISTS custom_objects (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  label TEXT NOT NULL,
  label_ar TEXT,
  fields TEXT DEFAULT '[]',
  icon TEXT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  UNIQUE (org_id, slug)
);
CREATE INDEX IF NOT EXISTS idx_cos_org ON custom_objects(org_id);

CREATE TABLE IF NOT EXISTS custom_object_records (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  object_id TEXT NOT NULL,
  data TEXT DEFAULT '{}',
  owner_id TEXT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cor_org ON custom_object_records(org_id);
CREATE INDEX IF NOT EXISTS idx_cor_object ON custom_object_records(object_id);

CREATE TABLE IF NOT EXISTS validation_rules (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  entity TEXT NOT NULL,
  field TEXT NOT NULL,
  rule TEXT NOT NULL,
  param TEXT,
  message TEXT,
  active INTEGER DEFAULT 1,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_vr_org ON validation_rules(org_id);

INSERT INTO schema_migrations (version, name, applied_at) VALUES
  (5, 'four-product-architecture', (extract(epoch from now()) * 1000)::bigint)
ON CONFLICT (version) DO NOTHING;
