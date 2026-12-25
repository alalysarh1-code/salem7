# ENJAZ FORCE — Path to world-class

This document is the honest product map: where each product stands today,
what was raised to a world-class bar in the current release, and what the
remaining tiers look like on the way to Salesforce-class parity. Nothing is
marketed as "live" until real credentials exist and a real call succeeds.

## Where we are (verified, schema v6)

| Product | State today |
| --- | --- |
| ENJAZ AI Agents | Internal CRM-operating agents (`kind=ai_agent`): grounded objective tasks (pipeline analysis → follow-up tasks, opportunity updates) through the permission-gated tool registry, per-agent evaluation endpoint, configuration version snapshots (`vN`), full execution traces |
| ENJAZ Digital Employees | Independent specialists (`kind=digital_employee`): 17 sector templates; verified to run **without** ENJAZ CRM (CRM tools hard-blocked when `crm_connected=0`) and to execute real CRM writes when connected; bilingual rules engine + optional OpenAI-compatible polish, human approval gate, memory |
| Knowledge | Tenant-isolated sources, scored keyword search **and** embedding-based semantic search (OpenAI-compatible), best-effort indexing on write |
| ENJAZ CRM | Contacts/companies/leads/opportunities/tasks/tickets/products/quotations/campaigns/pipelines, custom fields, import/export, global search, audit, **tenant custom objects** (typed fields incl. references, validated CRUD) and **tenant validation rules** enforced on writes, per-record related-records view |
| Sales execution | Lead scoring + grades (A–D), round-robin ownership by load, Kanban pipeline board with drag-and-drop stage moves (optimistic UI + rollback), weighted forecast by owner/category, grouped reports |
| Campaigns | Budgets/expected revenue/actual cost, member management with statuses, conversion stats |
| Activities | Per-record timeline (call/email/meeting/note/task) with due dates and completion |
| Data hygiene | Duplicate detection by email/phone, transactional contact merge with reference re-pointing |
| Service | Tickets with priority-based SLAs (urgent 1h / high 4h / normal 24h / low 72h) and breach notifications |
| Workforce inbox | Omnichannel threads with status workflow, priority, member assignment, internal notes, approvals with expiry |
| ENJAZ Automation | Event (incl. `message.received` from employee conversations) + schedule + manual + **HMAC-signed external webhook** triggers with replay/idempotency keys; conditions with branching, retries, timeouts, cooperative cancel; actions: create task/lead, update any CRM record, delegate, send via channel, `call_api` (SSRF-guarded), **`request_approval` (run pauses, resumes/rejects on human decision)**, delay; workflow version snapshots |
| Connect | Real adapters: WhatsApp Cloud, Telegram, Messenger, Instagram, Slack (Bot API + signed Events webhook), SMTP email, HMAC-signed generic webhooks (SSRF-guarded), web chat/test |
| Platform | Multi-tenant isolation, RBAC, org API tokens with read/write scopes, platform admin, audit + security events, bilingual EN/AR UI (RTL/LTR) |
| Billing | Plans with enforced limits (employees, executions, channels, seats), subscriptions, invoices, manual marking, real Stripe Checkout + signed webhooks |
| Security | JWT + token-version revocation, lockout, hashed single-use password resets, CSRF/SSRF guards, production config refusal on weak settings |
| Persistence | SQLite runtime (WAL, schema v5 migrations) for dev/tests; with `DATABASE_URL` set the server applies PostgreSQL migrations 001–005 (49 tables) and serves from PostgreSQL over the `pg` pool through one async Db facade shared with SQLite — proven end-to-end in `tests/postgres-runtime.test.ts` (real PG over TCP, raw-SQL verification) |

## Tier 2 — next (each is a focused release, in priority order)

1. ~~**PostgreSQL runtime cutover**~~ — DONE (v5/v6): async Db facade on both engines; `DATABASE_URL` boots PostgreSQL runtime mode, proven by TCP integration + load/multi-instance/restore tests.
2. ~~**Custom objects & apps**~~ — DONE (v5/v6): tenant objects with typed fields/references/validated CRUD/**layouts**; generated apps remain Tier 2.
3. ~~**Visual automation builder + richer trigger/action library**~~ — DONE (v5–v7): **full visual canvas** — draggable nodes, port linking (condition true/false branches), zoom/pan/fit, auto-layout, graph validation, node config panel, edit-in-place — executing through the backend graph engine (explicit `next`/`next_true`/`next_false` links, save-time validation, cycle guard); approval/webhook/call_api/**bounded loop** steps.
4. **Email sequences & templates** — multi-step cadences tied to campaigns,
   send-time optimization, bounce handling.
5. **Semantic everything** — embeddings also for conversation routing,
   duplicate suggestion and lead-score ML features.
6. **More channels with real APIs** — Google Calendar (OAuth), Shopify,
   HubSpot/MCP-style tool servers.
7. **SSO (SAML/OIDC), SCIM provisioning, IP allowlists** — enterprise gates.
8. **Marketplace hardening** — paid employee listings, reviews with moderation,
   revenue share, verified publisher badges.

## Tier 3 — Salesforce-parity horizon (multi-quarter)

Einstein-grade AI (forecasting, next-best-action, auto-summaries), sandbox
orgs and change sets, multi-currency/multi-org consolidation, territory
management, partner/community portals, AppExchange-scale ecosystem, and
per-region data residency. These are deliberately **not** claimed today:
the architecture (tenancy, events, tokens, migrations) is shaped so each
one lands as an additive module rather than a rewrite.

## Activation checklist (credentials only — no code changes)

WhatsApp Business approval → `WHATSAPP_*`; Telegram bot → `TELEGRAM_BOT_TOKEN`
or per-integration token; Meta app review → page tokens; Slack app →
`SLACK_BOT_TOKEN` + `SLACK_SIGNING_SECRET`; SMTP host → `SMTP_*`;
Stripe → `BILLING_PROVIDER=stripe` + keys + webhook endpoint; OpenAI →
`AI_PROVIDER=openai` (+ `OPENAI_EMBEDDING_MODEL` for semantic search).
See `.env.example` and `docs/INTEGRATIONS.md`.
