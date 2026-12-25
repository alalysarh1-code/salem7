# ENJAZ FORCE — Production Operations

## Build & run

```bash
npm ci
npm run build        # strict TypeScript -> dist/
NODE_ENV=production \
SESSION_SECRET='<32+ random characters>' \
PUBLIC_BASE_URL=https://your-domain.example \
npm run start:prod   # node dist/server.js
```

In production the server **refuses to boot** with a weak/missing
`SESSION_SECRET` (<32 chars or a known default) or a non-HTTPS
`PUBLIC_BASE_URL`, and when `AI_PROVIDER=openai` is set without
`OPENAI_API_KEY`. This fails fast instead of running insecurely.

Docker (multi-stage, non-root, healthcheck on `/api/health`):

```bash
docker build -t enjaz-force .
docker run --rm -p 3000:3000 \
  -e SESSION_SECRET='<32+ random chars>' \
  -e PUBLIC_BASE_URL=https://your-domain.example \
  -v enjaz-data:/app/data enjaz-force
```

## Health & readiness

- `GET /api/health` (alias `/healthz`): liveness.
- `GET /api/ready` (alias `/readyz`): readiness — SQLite health, schema
  version (currently **2**), and PostgreSQL pool health when `DATABASE_URL`
  is configured. Returns 503 when not ready.

## Database: current runtime and PostgreSQL path

- **Current runtime:** SQLite via the built-in `node:sqlite` driver (WAL,
  foreign keys, busy timeout), with versioned idempotent migrations applied
  on boot (`schema_migrations`, currently v6: `users.token_version`,
  `agent_approvals.expires_at`, `agent_executions.provider/model`,
  `login_attempts`); v3 adds `password_resets` (hashed, single-use reset tokens); v4 adds campaign members/economics, activity scheduling, lead grades, forecast categories, ticket SLAs, inbox assignment + thread notes, knowledge embeddings, and API tokens; v5 adds the four-product architecture (agent `kind`/`crm_connected`, workflow/agent version snapshots, idempotent runs, custom objects, validation rules); v6 adds custom-object layouts.
- **PostgreSQL runtime (when `DATABASE_URL` is set):**
  `db/migrations/postgres/001_initial.sql` contains the full PostgreSQL
  schema (49 tables, migrations v1–v6). With `DATABASE_URL` set, startup
  applies the migrations and flips the server into PostgreSQL runtime mode
  (`src/core/postgres.ts`): repositories run over the `pg` pool through a
  compatibility facade, while SQLite remains the zero-config dev/test
  engine. Verify the migration at
  any time against an embedded PostgreSQL engine:

  ```bash
  node scripts/verify-postgres-migration.mjs
  # [pg] tables=49 migrations=1,2,3,4,5,6 users.token_version=1
  ```

  Honesty note: all repositories now run on a shared async `Db` facade
  (SQLite in-process for dev/tests; PostgreSQL pool in production mode) and
  the PostgreSQL runtime is proven end-to-end by
  `tests/postgres-runtime.test.ts` — a real PostgreSQL engine served over
  its TCP wire protocol, with registration, CRM CRUD, custom objects,
  validation, AI-agent tasks, employee CRM-independence,
  automation approvals/loops, concurrent pool inserts, and cross-tenant
  isolation all verified over HTTP plus raw SQL reads on a separate
  connection. Load/multi-instance behavior is proven by
  `tests/postgres-load.test.ts` — TWO real app processes (each with its own
  pool capped at `PG_POOL_MAX=4`) over one real PostgreSQL engine:
  shared state across instances; 60 concurrent writes all 201 with zero
  lost rows (p50≈337ms, p95≈367ms on the in-process WASM engine — treat
  absolute numbers as indicative only); a 25s sustained soak completing
  9,664 operations, all 2xx, zero 429/5xx/thrown; migration idempotency
  across a process restart; and a logical copy of all 48 tables into a
  freshly-migrated database (zero row-count mismatches) served by a third
  instance. Still outstanding before very large deployments: the same
  soak against a **managed** PostgreSQL instance (throughput/latency
  there, PgBouncer in front of many app replicas recommended,
  `PG_POOL_MAX` sized per replica). SQLite (WAL) remains fully supported
  for single-node deployments.

## Backup & restore (PostgreSQL runtime)

Use `pg_dump`/`pg_restore` against `DATABASE_URL` (the test-suite logical
copy proves data portability; production backups should use pg_dump):

```bash
pg_dump "$DATABASE_URL" -Fc -f enjaz-backup.dump
pg_restore -d "$DATABASE_URL" --clean --if-exists enjaz-backup.dump
```

Restore drills: apply to a scratch database, boot the server against it,
and verify `/api/ready` + a login + row counts before trusting the backup.

## Backup & restore (SQLite runtime)

```bash
npm run backup   # WAL checkpoint + integrity_check + copy + SHA-256 sidecar
```

Backups land in `./backups/` (override `BACKUP_DIR`). Store them off-host
and test restores regularly. Also back up `DOCUMENTS_PATH`
(`./data/documents` by default) next to the database — generated AI
documents live there, keyed by organization id.

Restore:

1. Stop the server.
2. Copy a verified backup over `DATABASE_PATH` (delete stale `-wal`/`-shm`).
3. Start the server and confirm `GET /api/ready` reports
   `schemaVersion: 4` and database `ok`.

For a future PostgreSQL runtime use `pg_dump -Fc "$DATABASE_URL"` /
`pg_restore` per your provider's process.

## Integrations in production

See [`INTEGRATIONS.md`](./INTEGRATIONS.md). Summary of credential states —
the platform never simulates a successful connection:

- **WhatsApp:** live when `WHATSAPP_ACCESS_TOKEN` + phone number id exist.
- **Telegram:** live send when a bot token is set (per-integration
  `credentials.bot_token`, else `TELEGRAM_BOT_TOKEN`); inbound via webhook
  with an optional `webhook_secret` header check.
- **Email:** live SMTP send when `SMTP_HOST` is configured; otherwise the
  email tool reports failure and records the attempt as not sent.
- **Slack:** live with a bot token (per-integration or `SLACK_BOT_TOKEN`) + `SLACK_SIGNING_SECRET` for the Events webhook.
- **Messenger/Instagram:** live with a Meta page token (per-integration or `META_PAGE_ACCESS_TOKEN`) + webhook registration; outbound generic webhooks need only a tenant URL (+ optional HMAC secret). SSRF-unsafe URLs are refused.
- **Payments:** `manual` (admin-marked invoices) or `stripe` (real Checkout Sessions + signed webhooks) with `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET`; production refuses to boot with `BILLING_PROVIDER=stripe` and no key.
- **AI provider:** `rules` (built-in, zero-config) or OpenAI-compatible
  (`AI_PROVIDER=openai` + `OPENAI_API_KEY`); per-employee provider/model
  overrides live in Studio agent config, with retry + SSRF guarding on the
  configured base URL.
