# ENJAZ Connect — Integration Guide

ENJAZ Connect is the centralized integrations layer. Every tenant connects channels and business systems from **Integrations**, assigns a digital employee, and the AI execution engine handles conversations with real, permission-gated tools.

## Channel adapters

| Channel | Adapter status | Activation |
|---|---|---|
| WhatsApp Business Platform | **Real Cloud API adapter** (send + webhook receive + verification) | Meta credentials (below) |
| Test adapter | **Fully working** — in-process delivery for trials | None |
| Web live chat | **Working** via test transport | None |
| Telegram | **Real Bot API adapter** (send + webhook receive + optional secret-header verification) | Bot token + webhook registration (below) |
| Facebook Messenger / Instagram | **Real Meta Send API adapter** (send + webhook receive + verification) | Page access token (per-integration or `META_PAGE_ACCESS_TOKEN`) + webhook registration |
| Generic outbound webhook | **Real signed webhook POST** (HMAC-SHA256, SSRF-guarded URL) | Tenant URL in integration config (+ optional signing secret) |
| Slack | **Real Bot API adapter** (`chat.postMessage`) + **signed Events API webhook** | Bot token (per-integration or `SLACK_BOT_TOKEN`) + `SLACK_SIGNING_SECRET` |
| Email | **Real SMTP adapter** (nodemailer); sensitive sends go through human approval first | `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS`/`SMTP_FROM` server env |
| Calendar / E-commerce / Accounting | Registry + config + event model | Provider credentials per system |

## Verification status (what was actually tested, and how)

The adapters above call the real vendor API shapes. Their client-side
behavior is covered by automated tests (`tests/integrations.test.ts`)
against **protocol-faithful local stand-ins** — loopback servers that
implement the exact request/response contracts of each vendor (auth
headers, payload fields, success/error bodies), plus a minimal SMTP
server for the nodemailer dialogue. Verified there: WhatsApp send +
error mapping + honest `pending_credentials`; Telegram send; Slack
`chat.postMessage`; Meta Send API; real SMTP delivery; Stripe checkout
creation and the full subscribe → checkout → **signed webhook → invoice
paid** HTTP flow (bad signatures rejected); OpenAI-compatible chat
polish + embeddings; and an automation `send_webhook` step delivering
through the Telegram adapter end-to-end.

**Not yet verified against the live vendor services** — that requires
real credentials (Meta app/token + phone number id, Telegram bot token,
Slack bot token + signing secret, SMTP account, OpenAI-compatible key,
Stripe test-mode key + webhook secret). Nothing above should be read as
a live-service pass until those smoke tests run with real keys.

Provider endpoints are env-overridable (`WHATSAPP_API_BASE_URL`,
`TELEGRAM_API_BASE_URL`, `META_API_BASE_URL`, `SLACK_API_BASE_URL`,
`STRIPE_API_BASE_URL`, `OPENAI_BASE_URL`) for proxies/gateways and for
the local test doubles; defaults are the public vendor endpoints.
`ALLOW_PRIVATE_OUTBOUND_URLS=true` additionally permits loopback/private
provider hosts for local development (cloud metadata endpoints remain
blocked); never enable it in production.

## WhatsApp Business Platform (priority channel)

### What is implemented
- **Outbound:** `POST https://graph.facebook.com/{version}/{phone_number_id}/messages` with bearer token; delivery status returned to the caller.
- **Inbound webhook:** `GET /api/webhooks/whatsapp` subscription verification (`hub.mode`, `hub.verify_token`, `hub.challenge`); `POST` parses Cloud API payloads, routes by `phone_number_id` to the tenant integration, runs the assigned activated employee, and replies through the Cloud API.
- **Resilience:** webhook events are stored (`webhook_events`) with status; processing failures are logged and never break the 200 acknowledgement Meta requires.
- **Honest states:** without credentials, delivery reports `pending_credentials`; conversations are still stored and visible in Workforce → Conversations.

### Go-live steps
1. Create a Meta app → WhatsApp → API Setup. Obtain a **system access token** and a **Phone Number ID**.
2. Server environment:
   ```
   WHATSAPP_ACCESS_TOKEN=EAAG...
   WHATSAPP_PHONE_NUMBER_ID=123456789012345
   WHATSAPP_WEBHOOK_VERIFY_TOKEN=<any-secret-you-choose>
   PUBLIC_BASE_URL=https://your-domain.example
   ```
3. Restart the server. In Meta's webhook configuration set the callback URL to `https://your-domain.example/api/webhooks/whatsapp` with the same verify token, and subscribe to the `messages` field.
4. In ENJAZ FORCE → **Integrations**, add a WhatsApp integration with that Phone Number ID, assign an **activated** digital support employee, and (optionally) add knowledge sources in Studio/Workforce.
5. Send a test message to the number. Replies respect Meta policies: free-form messages only within the 24-hour customer service window; template messages (for proactive outreach) are the next activation step once a WABA is approved.

### Message flow
Customer → Meta webhook → integration routing (tenant + agent) → AI engine (intent → tools → grounded reply) → Cloud API reply → conversation persisted → CRM records linked (contact, ticket, lead) → execution trace in Workforce.

## Telegram Bot API

### What is implemented
- **Outbound:** `POST https://api.telegram.org/bot<token>/sendMessage` with the tenant's bot token (`credentials.bot_token` on the integration, falling back to server env `TELEGRAM_BOT_TOKEN`). Without a token, delivery honestly reports `pending_credentials` and nothing is claimed sent.
- **Inbound webhook:** `POST /api/webhooks/telegram/<integrationId>` parses Bot API updates (`message`/`edited_message`), runs the assigned (or first activated) employee, and replies on the same chat. When the integration config sets `webhook_secret`, requests must send it in the `X-Telegram-Bot-Api-Secret-Token` header (compared in constant time); mismatches return 401 and are logged as security events.

### Go-live steps
1. Create a bot with @BotFather and copy its token.
2. In ENJAZ FORCE → **Integrations**, add a **Telegram** integration, paste the bot token, optionally set a webhook secret, and assign an activated employee.
3. Register the webhook with Telegram (replace token/secret/domain):
   `https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://YOUR-DOMAIN/api/webhooks/telegram/<integrationId>&secret_token=<secret>`
4. Message the bot — replies are generated by the employee and sent back via the Bot API.

## Email (SMTP)

- The `send_email` AI tool and the `email` channel adapter deliver through a real SMTP transport (nodemailer) configured by server env: `SMTP_HOST`, `SMTP_PORT` (587 STARTTLS / 465 SSL), `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`.
- Sensitive email sends are routed through the human approval gate unless the employee's `autoApproveTools` config explicitly trusts them.
- **Without `SMTP_HOST`** the tool fails honestly: the reply says the email was **not sent**, and an `email_not_sent` activity is recorded for follow-up. It never claims delivery without a provider.

## Facebook Messenger & Instagram (Meta)

- **Outbound:** `POST https://graph.facebook.com/{v}/me/messages` (Send API) with the page access token (per-integration `credentials.page_access_token` preferred, else `META_PAGE_ACCESS_TOKEN`). Without a token, delivery reports `pending_credentials`.
- **Inbound webhook:** `GET/POST /api/webhooks/messenger` and `/api/webhooks/instagram`. Verification uses `META_WEBHOOK_VERIFY_TOKEN` (falling back to the WhatsApp verify token). Messages are routed by **page id** (`config.page_id` on the integration) to the tenant and its assigned activated employee, then answered via the Send API.
- Go-live: create a Meta app, get a page/system-user token with `pages_messaging` (and Instagram messaging permissions for IG), set the token on the integration (or server env), set `config.page_id`, and subscribe the page/IG account to the webhook URLs above.

## Generic outbound webhook

- Set `config.url` (public http/https; loopback/private URLs are refused by the SSRF guard) and optionally `credentials.signing_secret`. Each outbound message POSTs JSON `{event:'message.outbound', integration_id, channel, to, text, ts}` with header `X-ENJAZ-Signature: sha256=<hmac>` when a secret is set. Non-2xx responses are reported as failed deliveries — never faked.

## Slack

- **Outbound:** `POST https://slack.com/api/chat.postMessage` with the bot token (per-integration `credentials.bot_token`, else `SLACK_BOT_TOKEN`). Without a token, delivery reports `pending_credentials`.
- **Inbound:** `POST /api/webhooks/slack/:integrationId` — Slack Events API. Every request is verified against the signing secret (`X-Slack-Signature` v0 scheme over the raw body, 5-minute tolerance; `SLACK_SIGNING_SECRET` or per-integration `config.signing_secret`). Handles `url_verification`, and routes `message`/`app_mention` events (bot messages ignored) to the integration's assigned or first activated employee; replies go back to the originating channel.
- Go-live: create a Slack app with chat:write + event subscriptions, install it to the workspace, set the bot token on the integration (or server env), set the signing secret, and point the app's event URL at the route above.

## Organization API tokens

Settings → API access tokens issues scoped bearer tokens (`enf_…`) for programmatic access: `Authorization: Bearer enf_…`. Scopes: `read` (GET only) and/or `write` (mutations). Only the SHA-256 hash is stored; the secret is shown once. Tokens never reach platform-admin endpoints and cannot mint other tokens. Revoke any time from the same settings card.

## Assigning employees to channels
Each integration stores `config.agent_id`. If unset, the first **activated** employee in the workspace receives messages. Suspended employees never receive production traffic (Studio/test runs still work for drafts).

## Billing & payments activation
`BILLING_PROVIDER=manual` (default): invoices are issued in-platform and marked paid by an admin — full lifecycle modeled (plans, subscriptions, trials, usage, billing events).

**Stripe (implemented, activates with keys):** set `BILLING_PROVIDER=stripe`, `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET`. Subscription changes then create a real Stripe Checkout Session (inline `price_data`, invoice/org/plan in metadata) and return `checkout_url` for the UI to redirect to; production boot refuses `stripe` without a secret key. Point a Stripe webhook endpoint at `https://YOUR-DOMAIN/api/billing/webhooks/stripe` for `checkout.session.completed` — the handler verifies the `Stripe-Signature` HMAC over the raw body (5-minute tolerance) and marks the matching invoice paid. Never mark a payment provider "connected" without credentials and a successful test transaction. Subscription cancellation is supported today (`POST /api/billing/subscription/cancel`, at-period-end by default) and plan limits (employees, seats, channels, monthly executions) are enforced across the install, invite, integration, and AI-execution paths.

## AI provider activation
Default `AI_PROVIDER=rules` — deterministic bilingual intent engine + grounded replies, zero credentials. Set `AI_PROVIDER=openai` with `OPENAI_API_KEY` (and optionally `OPENAI_MODEL`, `OPENAI_BASE_URL` for any OpenAI-compatible endpoint) to have replies polished by an LLM using the same tool results as context. Tool selection and permissions always stay in the engine. Per-employee overrides (`ai_provider`/`ai_model` in the employee config, editable in Studio) take precedence over server env; every execution records the provider/model actually used, calls are retried once, and the base URL passes an SSRF guard (private/loopback targets are refused and the rules draft is used). The rules provider is deterministic and grounded — it is not presented as equivalent to a frontier LLM.
