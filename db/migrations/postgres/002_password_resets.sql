-- ENJAZ FORCE PostgreSQL migration 002 (schema v3)
-- Password reset tokens: only the SHA-256 hash of the emailed token is
-- stored; tokens are single-use and expiring. Mirrors the SQLite v3
-- migration in src/core/db.ts.
CREATE TABLE IF NOT EXISTS password_resets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  used_at BIGINT,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pwreset_hash ON password_resets(token_hash);
CREATE INDEX IF NOT EXISTS idx_pwreset_user ON password_resets(user_id);

INSERT INTO schema_migrations (version, name, applied_at) VALUES
  (3, 'password-resets', (extract(epoch from now()) * 1000)::bigint)
ON CONFLICT (version) DO NOTHING;
