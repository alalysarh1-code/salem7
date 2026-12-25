-- ENJAZ FORCE schema v6: custom-object layouts (ordered list/detail field selection)
ALTER TABLE custom_objects ADD COLUMN IF NOT EXISTS layout TEXT;

INSERT INTO schema_migrations (version, name, applied_at) VALUES
  (6, 'custom-object-layouts', (extract(epoch from now()) * 1000)::bigint)
ON CONFLICT (version) DO NOTHING;
