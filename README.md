# ENJAZ FORCE — AI Digital Workforce & Enterprise Business Platform

**Your Business. Your Digital Workforce.**

ENJAZ FORCE is a multi-tenant SaaS platform that combines an enterprise CRM, a commercial marketplace of ready-to-work AI digital employees, an AI agent studio, a workforce operations center, a workflow automation engine, and a centralized integrations platform — all powered by a central AI execution engine with real, permission-gated tool calling.

Every screen is wired to a real API backed by persistent storage. No mockups, no fake buttons: when you send a customer message to a digital employee, it executes real CRM tools (creates tickets, qualifies leads, books appointments, checks orders), respects least-privilege permissions, routes sensitive actions through human approval, and records everything in the execution history and audit trail.

---

## Quickstart

```bash
npm install
npm run seed -- --demo     # seeds the catalog, plans and demo accounts
npm start                  # production-style start (tsx)
# or: npm run dev          # watch mode
```

Open http://localhost:3000

**Demo accounts** (created by the seed):

| Account | Email | Password |
|---|---|---|
| Demo organization owner | `demo@enjaz.force` | `DemoPass123!` |
| Platform administrator | `admin@enjaz.force` | `AdminDemo123!` |

Override with `DEMO_USER_EMAIL`, `DEMO_USER_PASSWORD`, `DEMO_ADMIN_EMAIL`, `DEMO_ADMIN_PASSWORD` before seeding. The demo workspace ("Demo Store") ships with sample contacts, a lead, an opportunity, a support case, products and a task.

**No API keys required.** The built-in bilingual "rules" AI provider runs every employee deterministically with zero credentials, so the full customer journey works instantly. Add an OpenAI key later to upgrade reply generation (see below).

## End-to-end demo (the journey in §15 of the directive)

1. **Register** → creates your account, organization workspace and a 14-day Starter trial.
2. **Agent Store** → browse 17 employee templates (10 generic + 7 sector), filter by category/sector, read responsibilities, tools, permissions and pricing, check reviews.
3. **Install** the *Customer Support Employee* → a tenant-isolated instance is created with its own permissions, subscription and first invoice.
4. **Workforce** → add knowledge sources (FAQ text), then **Activate**.
5. **Integrations → Test chat** (or Studio test) → send *"Hi, I have a problem with my order"* → the employee detects the intent, calls `crm_create_ticket`, and replies with the real case number. Check **Business CRM → Service Cases** — the ticket is there. Try Arabic: *"لدي مشكلة وأحتاج مساعدة"*.
6. **Workforce → Approvals** → ask the Accounting Assistant to *"send me an email"* → the sensitive `send_email` tool is held for approval; approving executes it. With SMTP configured the email is really sent; without it the tool reports failure honestly and records an `email_not_sent` activity (never a fake success).
7. **Automation** → create the *lead follow-up* preset workflow (active) → create a lead in CRM → a follow-up task appears automatically.
8. **Connect → test adapter** works today; **WhatsApp** activates by adding Meta credentials (see next section) — webhook verification, inbound routing and Cloud API replies are already implemented.
9. **Billing** → switch plan (invoice issued), mark paid (manual provider), review usage; **Analytics** shows executions, intents and statuses.

## Technology choices (and why)

| Layer | Choice | Rationale |
|---|---|---|
| Runtime | Node.js 22 + TypeScript (strict) | Type-safe services, huge ecosystem, long-term maintainability |
| HTTP | Express 4 | Stable, minimal, well-understood security surface |
| Persistence | SQLite via built-in `node:sqlite` (current runtime) | Real relational persistence with **zero native builds**; WAL mode; versioned idempotent migrations (schema v6) on boot. When `DATABASE_URL` is set, the server boots in PostgreSQL runtime mode: migrations 001–005 (49 tables) are applied on startup and **all repositories execute asynchronously over the `pg` pool through a shared Db facade** (verified end-to-end against a real PostgreSQL engine over TCP in `tests/postgres-runtime.test.ts`) — see [`docs/PRODUCTION.md`](docs/PRODUCTION.md) |
| Validation | Zod | Runtime input schemas for every tool and API |
| Auth | bcryptjs + JWT session cookie (HttpOnly, SameSite=Lax) | No session store needed; secure defaults |
| AI provider | Pluggable: `rules` (default, zero-config) or OpenAI-compatible | Guarantees operability and testability without keys; LLM path activates with `AI_PROVIDER=openai` |
| Frontend | Dependency-free SPA (HTML/CSS/JS) served by the API | No build step, instant preview, full RTL/LTR + dark/light theming |
| Tests | Vitest (131 tests) | Auth + password reset, tenant isolation, RBAC, store, engine tool-calling, injection defense, WhatsApp/Telegram/Messenger/Slack webhooks, lead scoring + assignment, Kanban/forecast/reports, campaign members, duplicates/merge, ticket SLAs, inbox management, org API tokens, semantic knowledge search, SMTP honesty, generic webhook (HMAC), LLM polish + embeddings (mocked), workflows + cancellation, billing + Stripe (protocol-faithful local mock + signed webhook), visual automation builder graph execution, pipeline drag-and-drop, PostgreSQL load/multi-instance/restore (real engine over TCP), seats/channels/execution plan limits, knowledge search/upload, approval expiry, document generation |

## Architecture

```
public/                 SPA (bilingual RTL/LTR, dark/light)
src/
  server.ts             Express app: security headers, rate limits, routers, static SPA
  core/                 config, db (schema), auth (JWT/bcrypt), api helpers, i18n, security
  models/               users, orgs, tenant-scoped repo, agents, platform (integrations/workflows/billing), audit
  ai/
    tools.ts            Tool registry — real CRM tools w/ schema + permission + approval gates
    provider.ts         Bilingual intent engine (rules) + optional OpenAI-compatible polishing
    engine.ts           Central execution engine: guards → plan → tools → grounded reply → traces
    catalog.ts          17 employee templates + pricing plans (seeded, idempotent)
  automation/engine.ts  Workflow runner (event/schedule/manual, conditions, retries) + scheduler
  connect/channels.ts   WhatsApp Cloud API, Telegram Bot API, SMTP email adapters; webhook parse/verify
  routes/               auth, orgs, crm, store, workforce, automation, connect, billing, admin
  middleware/auth.ts    Session → user + tenant context resolution (isolation boundary)
tests/                  platform.test.ts (46), provider.test.ts (32)
```

**Multi-tenancy:** every tenant table carries `org_id`; the generic repository and all model queries filter by it, and the request context (`req.org`) is resolved from a verified membership. Cross-tenant reads/writes return 404. Isolation is covered by automated tests.

**AI execution safety:** least-privilege tool permissions per employee, template tool whitelists, human approval gates for sensitive tools (`send_email`, `crm_update_lead`, escalations), prompt-injection detection with security-event logging, budget limits, full execution traces (intent, tools, cost, tokens, duration) and per-agent memory.

## Products

- **A — ENJAZ CRM:** dashboard, contacts, companies, leads (+scoring), pipelines, deals, tasks, products, quotations, service cases, campaigns, activities, custom fields, search, import/export (JSON/CSV), audit trail, RBAC.
- **B — Agent Store:** marketplace with categories/sectors/search, rich employee profiles (responsibilities, policies, tools, integrations, permissions, pricing tiers, versions), reviews/ratings, install → tenant instance + subscription + invoice.
- **C — Agent Studio:** create employees from scratch (name, instructions, budget, tool selection), configure permissions/budgets, add knowledge sources, test in a sandbox chat, publish/activate.
- **D — Workforce:** employee directory, activate/suspend, budgets, execution history, approvals queue (approve executes the held tool), conversation transcripts, per-agent memory.
- **E — Automation:** visual-ish builder with presets, event/schedule/manual triggers, condition branches, tasks/notifications/AI-delegation steps, retries, run logs.
- **F — Connect:** integration registry per tenant; WhatsApp Business Platform (real Cloud API adapter + webhooks), Telegram (real Bot API adapter + secret-verified webhook), Facebook Messenger & Instagram (real Meta Send API + webhooks), Slack (real Bot API + signed Events webhook), email (real SMTP via nodemailer), generic outbound webhook (HMAC-signed, SSRF-guarded), test adapter (works instantly), web chat, and architecture-level adapters for calendar/e-commerce/accounting sync.
- **Commercial:** plans (Starter/Growth/Enterprise, seeded), trials, platform & employee subscriptions, invoices, usage metering, plan-limit enforcement (employees, seats, channels, monthly executions), subscription cancellation at period end, manual payment marking, and a real Stripe Checkout + signed-webhook adapter (activates with `BILLING_PROVIDER=stripe` + keys).
- **Platform Admin:** organizations (+ member role management/removal), users, template publishing, plans, system health, security events, global audit. Separately permissioned from tenant admins.

## Environment variables

See [`.env.example`](.env.example). Key vars: `PORT`, `HOST`, `SESSION_SECRET`, `DATABASE_PATH`, `DATABASE_URL`, `DOCUMENTS_PATH`, `AI_PROVIDER` (`rules`|`openai`), `OPENAI_API_KEY`, `OPENAI_MODEL`, `WHATSAPP_*`, `SMTP_HOST`/`SMTP_PORT`/`SMTP_SECURE`/`SMTP_USER`/`SMTP_PASS`/`SMTP_FROM`, `TELEGRAM_BOT_TOKEN`, `BILLING_PROVIDER` (`manual` today), `ENABLE_SIGNUPS`. Production operations (build, readiness, backup/restore, PostgreSQL path): [`docs/PRODUCTION.md`](docs/PRODUCTION.md).

## Going live with WhatsApp

1. Create a Meta app → WhatsApp → API Setup; obtain a system access token and a Phone Number ID.
2. Set `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN` in the server environment and restart.
3. In Meta's webhook config, set callback URL to `https://YOUR-DOMAIN/api/webhooks/whatsapp` with the same verify token; subscribe to `messages`.
4. In ENJAZ FORCE → Integrations, create a WhatsApp integration with that Phone Number ID and assign an activated support employee.
5. Send a message to the number — it routes to the employee, executes tools, and replies via the Cloud API. (The in-app *WhatsApp setup guide* repeats these steps.)

Until credentials exist, messages still flow end-to-end through the stored conversation records and delivery honestly reports `pending_credentials`. Full details: [`docs/INTEGRATIONS.md`](docs/INTEGRATIONS.md).

## Readiness matrix

**Fully operational (no credentials needed):** auth & organizations, RBAC, tenant isolation, complete CRM, Agent Store (17 real templates), installation & subscriptions, Agent Studio, Workforce (activation, executions, approvals, transcripts, memory), automation engine, test/web-chat messaging, billing lifecycle (manual provider), platform admin, bilingual RTL/LTR UI with themes, audit trails, rate limiting, security events.

**Activates with credentials (real adapters implemented):** WhatsApp Cloud API live send/receive (`WHATSAPP_*`), Telegram Bot API send/receive (per-integration bot token or `TELEGRAM_BOT_TOKEN` + webhook registration), Facebook Messenger / Instagram send/receive (per-integration page token or `META_PAGE_ACCESS_TOKEN` + webhook registration), SMTP email delivery (`SMTP_*`), generic outbound webhooks (tenant URL + HMAC secret), Slack (`SLACK_BOT_TOKEN`/`SLACK_SIGNING_SECRET` or per-integration bot token), OpenAI-compatible reply generation + embeddings (`AI_PROVIDER=openai`), Stripe payments (Checkout Sessions + signed webhooks; `BILLING_PROVIDER=stripe` + `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET`).

**Architecture-ready (config, routing and webhook hosting in place; provider credentials complete the activation):** external calendars/e-commerce/accounting sync.

## Tests

```bash
npm test        # 78 tests: auth + password reset, isolation, RBAC, store, engine, injection defense,
                # approvals + expiry, workflows + cancellation, WhatsApp/Telegram/Messenger webhooks,
                # generic webhook HMAC/SSRF, Stripe checkout + webhook signature,
                # SMTP honesty, LLM polish (mocked endpoint), billing + plan limits,
                # seats/channels limits, lead scoring, kanban/forecast, campaign members, duplicates/merge,
                # ticket SLAs, inbox threads/notes, API tokens, semantic knowledge search, Slack signature,
                # knowledge search/upload/delete, document generation, i18n intents
npm run build   # strict TypeScript check
```

## Security notes

HttpOnly session cookies (Secure in production), bcrypt password hashing with a ≥10-char letter+digit policy, JWT token-version session revocation (password change / revoke-all invalidates older sessions immediately — see Settings → Security), per-email+IP login lockout, hashed single-use password-reset tokens (1h, anti-enumeration responses, delivered only via real SMTP when configured), per-tenant query scoping, field allowlists on writes, Zod validation on APIs and tools, rate limiting (strict on auth), security headers + CSP, CSRF origin guard on cookie-authenticated mutations, SSRF guard on outbound LLM calls, webhook token/secret verification, secrets only via environment (never in code or responses — integration credentials are write-only over the API), prompt-injection guardrails, and immutable audit/security-event logs.
