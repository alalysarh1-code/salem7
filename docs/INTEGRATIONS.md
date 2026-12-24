# ENJAZ Connect — Integration Guide

ENJAZ Connect is the centralized integrations layer. Every tenant connects channels and business systems from **Integrations**, assigns a digital employee, and the AI execution engine handles conversations with real, permission-gated tools.

## Channel adapters

| Channel | Adapter status | Activation |
|---|---|---|
| WhatsApp Business Platform | **Real Cloud API adapter** (send + webhook receive + verification) | Meta credentials (below) |
| Test adapter | **Fully working** — in-process delivery for trials | None |
| Web live chat | **Working** via test transport | None |
| Telegram | Architecture ready (config, routing, webhook hosting) | Bot token + webhook registration |
| Facebook Messenger / Instagram | Architecture ready (Meta webhook patterns shared) | Meta app review + page tokens |
| Email | Outbound messages recorded in CRM; approvals enforced | SMTP/provider credentials |
| Calendar / E-commerce / Accounting / Generic webhooks | Registry + config + event model | Provider credentials per system |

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

## Assigning employees to channels
Each integration stores `config.agent_id`. If unset, the first **activated** employee in the workspace receives messages. Suspended employees never receive production traffic (Studio/test runs still work for drafts).

## Billing & payments activation
`BILLING_PROVIDER=manual` (default): invoices are issued in-platform and marked paid by an admin — full lifecycle modeled (plans, subscriptions, trials, usage, billing events). To connect a gateway (Stripe/Paddle/etc.): implement its checkout + webhook against the same invoice/subscription tables; invoice numbering, amounts and events already match that flow. Never mark a payment provider "connected" without credentials and a successful test transaction.

## AI provider activation
Default `AI_PROVIDER=rules` — deterministic bilingual intent engine + grounded replies, zero credentials. Set `AI_PROVIDER=openai` with `OPENAI_API_KEY` (and optionally `OPENAI_MODEL`, `OPENAI_BASE_URL` for any OpenAI-compatible endpoint) to have replies polished by an LLM using the same tool results as context. Tool selection and permissions always stay in the engine.
