import { getDb } from '../core/db.js';
import { uid, now, jsonSet, jsonGet } from '../core/util.js';
import { encryptCredentialsJson, decryptCredentialsJson } from '../core/security.js';

/* ================= Integrations (Connect) ================= */
export interface Integration {
  id: string; org_id: string; type: string; name: string; status: string;
  config: string; credentials: string; last_sync_at?: number | null;
  created_at: number; updated_at: number;
}

/** Decrypt stored credentials into a plain JSON string for internal use.
 * Every model-level read goes through here so callers keep working with
 * plaintext JSON while the database only ever holds ciphertext. */
function presentIntegration(row: Integration): Integration {
  return { ...row, credentials: jsonSet(decryptCredentialsJson(row.credentials)) };
}

async function normalizeCredentialsForStorage(value: unknown): Promise<string>{
  if (typeof value === 'string') {
    if (value.startsWith('enc:v1:')) return value;
    return encryptCredentialsJson(jsonGet<Record<string, unknown>>(value, {}));
  }
  return encryptCredentialsJson(value ?? {});
}

export async function listIntegrations(orgId: string): Promise<Integration[]>{
  const rows = await getDb().prepare('SELECT * FROM integrations WHERE org_id = ? ORDER BY created_at DESC').all(orgId) as unknown as Integration[];
  return rows.map(presentIntegration);
}
export async function getIntegration(orgId: string, id: string): Promise<Integration | undefined>{
  const row = await getDb().prepare('SELECT * FROM integrations WHERE org_id = ? AND id = ?').get(orgId, id) as unknown as Integration | undefined;
  return row ? await presentIntegration(row) : undefined;
}
export async function createIntegration(orgId: string, data: { type: string; name: string; status?: string; config?: unknown; credentials?: unknown }): Promise<Integration>{
  const id = uid('int');
  const ts = now();
  await getDb().prepare('INSERT INTO integrations (id, org_id, type, name, status, config, credentials, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, orgId, data.type, data.name, data.status ?? 'pending', jsonSet(data.config ?? {}), await normalizeCredentialsForStorage(data.credentials), ts, ts);
  return (await getIntegration(orgId, id))!;
}
export async function updateIntegration(orgId: string, id: string, patch: Partial<Pick<Integration, 'name' | 'status' | 'config' | 'credentials' | 'last_sync_at'>>): Promise<Integration | undefined>{
  const existing = await getIntegration(orgId, id);
  if (!existing) return undefined;
  const merged: Record<string, unknown> = { ...(existing as unknown as Record<string, unknown>), ...patch, updated_at: now() };
  if ('credentials' in merged) merged.credentials = await normalizeCredentialsForStorage(merged.credentials);
  const cols = Object.keys(merged).filter((c) => c !== 'id' && c !== 'org_id' && c !== 'created_at');
  await getDb().prepare(`UPDATE integrations SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE org_id = ? AND id = ?`)
    .run(...(cols.map((c) => merged[c]) as never[]), orgId, id);
  return await getIntegration(orgId, id);
}
export async function deleteIntegration(orgId: string, id: string): Promise<boolean>{
  return (await getDb().prepare('DELETE FROM integrations WHERE org_id = ? AND id = ?').run(orgId, id)).changes > 0;
}

/** Find a WhatsApp integration that owns a given Meta phone-number id (any tenant; used by webhook routing). */
export async function findWhatsAppIntegrationByPhoneId(phoneNumberId: string): Promise<Integration | undefined>{
  const rows = await getDb().prepare("SELECT * FROM integrations WHERE type = 'whatsapp'").all() as unknown as Integration[];
  for (const r of rows) {
    try {
      const cfg = JSON.parse(r.config || '{}') as Record<string, unknown>;
      if (cfg.phone_number_id === phoneNumberId) return await presentIntegration(r);
    } catch { /* ignore malformed */ }
  }
  return undefined;
}

/** Find a Messenger/Instagram integration by its Meta page id (any tenant; webhook routing only). */
export async function findIntegrationByPageId(pageId: string): Promise<Integration | undefined>{
  const rows = await getDb().prepare("SELECT * FROM integrations WHERE type IN ('facebook', 'messenger', 'instagram')").all() as unknown as Integration[];
  for (const r of rows) {
    try {
      const cfg = JSON.parse(r.config || '{}') as Record<string, unknown>;
      if (String(cfg.page_id || '') === pageId) return await presentIntegration(r);
    } catch { /* ignore malformed */ }
  }
  return undefined;
}

export async function recordWebhookEvent(orgId: string | null, integrationId: string | null, eventType: string, payload: unknown, status = 'received'): Promise<string>{
  const id = uid('wh');
  await getDb().prepare('INSERT INTO webhook_events (id, org_id, integration_id, event_type, payload, received_at, status) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, orgId, integrationId, eventType, jsonSet(payload), now(), status);
  return id;
}
export async function listWebhookEvents(orgId: string, limit = 50): Promise<Array<Record<string, unknown>>>{
  return await getDb().prepare('SELECT * FROM webhook_events WHERE org_id = ? ORDER BY received_at DESC LIMIT ?').all(orgId, limit) as Array<Record<string, unknown>>;
}

/* ================= Workflows (Automation) ================= */
export interface Workflow {
  id: string; org_id: string; name: string; description?: string | null;
  trigger: string; steps: string; status: string; version: number; created_at: number; updated_at: number;
}

export interface WorkflowVersion {
  id: string; org_id: string; workflow_id: string; version: number;
  trigger: string; steps: string; status: string; created_at: number;
}

export async function listWorkflowVersions(orgId: string, workflowId: string): Promise<WorkflowVersion[]>{
  return await getDb().prepare('SELECT * FROM workflow_versions WHERE org_id = ? AND workflow_id = ? ORDER BY version DESC').all(orgId, workflowId) as unknown as WorkflowVersion[];
}
export async function listWorkflows(orgId: string): Promise<Workflow[]>{
  return await getDb().prepare('SELECT * FROM workflows WHERE org_id = ? ORDER BY created_at DESC').all(orgId) as unknown as Workflow[];
}
export async function getWorkflow(orgId: string, id: string): Promise<Workflow | undefined>{
  return await getDb().prepare('SELECT * FROM workflows WHERE org_id = ? AND id = ?').get(orgId, id) as unknown as Workflow | undefined;
}
export async function createWorkflow(orgId: string, data: { name: string; description?: string; trigger?: unknown; steps?: unknown; status?: string }): Promise<Workflow>{
  const id = uid('wf');
  const ts = now();
  await getDb().prepare('INSERT INTO workflows (id, org_id, name, description, trigger, steps, status, version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, orgId, data.name, data.description ?? null, jsonSet(data.trigger ?? {}), jsonSet(data.steps ?? []), data.status ?? 'draft', 1, ts, ts);
  return (await getWorkflow(orgId, id))!;
}
export async function updateWorkflow(orgId: string, id: string, patch: Partial<Pick<Workflow, 'name' | 'description' | 'trigger' | 'steps' | 'status'>>): Promise<Workflow | undefined>{
  const existing = await getWorkflow(orgId, id);
  if (!existing) return undefined;
  // Versioning: changing trigger/steps/status snapshots the previous
  // definition and bumps the version, so older runs stay reproducible.
  const definitionChanged =
    (patch.trigger !== undefined && String(patch.trigger) !== String(existing.trigger)) ||
    (patch.steps !== undefined && String(patch.steps) !== String(existing.steps)) ||
    (patch.status !== undefined && patch.status !== existing.status);
  if (definitionChanged) {
    await getDb().prepare('INSERT INTO workflow_versions (id, org_id, workflow_id, version, trigger, steps, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(uid('wfv'), orgId, id, Number(existing.version || 1), existing.trigger, existing.steps, existing.status, now());
    patch = { ...patch, version: Number(existing.version || 1) + 1 } as Partial<Pick<Workflow, 'name' | 'description' | 'trigger' | 'steps' | 'status'>>;
  }
  const merged: Record<string, unknown> = { ...(existing as unknown as Record<string, unknown>), ...patch, updated_at: now() };
  const cols = Object.keys(merged).filter((c) => c !== 'id' && c !== 'org_id' && c !== 'created_at');
  await getDb().prepare(`UPDATE workflows SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE org_id = ? AND id = ?`)
    .run(...(cols.map((c) => merged[c]) as never[]), orgId, id);
  return await getWorkflow(orgId, id);
}
export async function deleteWorkflow(orgId: string, id: string): Promise<boolean>{
  return (await getDb().prepare('DELETE FROM workflows WHERE org_id = ? AND id = ?').run(orgId, id)).changes > 0;
}
export async function listWorkflowRuns(orgId: string, limit = 50): Promise<Array<Record<string, unknown>>>{
  return await getDb().prepare('SELECT * FROM workflow_runs WHERE org_id = ? ORDER BY started_at DESC LIMIT ?').all(orgId, limit) as Array<Record<string, unknown>>;
}

/* ================= Billing / Commercial ================= */
export interface Plan {
  id: string; slug: string; name: string; name_ar?: string | null; description?: string | null;
  price_monthly: number; currency: string; interval: string; features: string; limits: string;
  trial_days: number; status: string; created_at: number;
}
export async function listPlans(status?: string): Promise<Plan[]>{
  const db = getDb();
  if (status) return await db.prepare('SELECT * FROM plans WHERE status = ? ORDER BY price_monthly ASC').all(status) as unknown as Plan[];
  return await db.prepare('SELECT * FROM plans ORDER BY price_monthly ASC').all() as unknown as Plan[];
}
export async function getPlanBySlug(slug: string): Promise<Plan | undefined>{
  return await getDb().prepare('SELECT * FROM plans WHERE slug = ?').get(slug) as unknown as Plan | undefined;
}
export async function getPlanById(id: string): Promise<Plan | undefined>{
  return await getDb().prepare('SELECT * FROM plans WHERE id = ?').get(id) as unknown as Plan | undefined;
}
export async function upsertPlan(p: Partial<Plan> & { slug: string; name: string }): Promise<Plan>{
  const db = getDb();
  const existing = await getPlanBySlug(p.slug);
  if (existing) {
    const merged: Record<string, unknown> = { ...(existing as unknown as Record<string, unknown>), ...p, id: existing.id, slug: p.slug };
    const cols = Object.keys(merged).filter((c) => c !== 'id' && c !== 'slug');
    await db.prepare(`UPDATE plans SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`)
      .run(...(cols.map((c) => merged[c]) as never[]), existing.id);
    return (await getPlanById(existing.id))!;
  }
  const row: Record<string, unknown> = {
    id: uid('plan'), slug: p.slug, name: p.name, name_ar: p.name_ar ?? null, description: p.description ?? null,
    price_monthly: p.price_monthly ?? 0, currency: p.currency ?? 'USD', interval: p.interval ?? 'month',
    features: p.features ?? '[]', limits: p.limits ?? '{}', trial_days: p.trial_days ?? 0,
    status: p.status ?? 'active', created_at: now(),
  };
  const cols = Object.keys(row);
  await db.prepare(`INSERT INTO plans (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`)
    .run(...(cols.map((c) => row[c]) as never[]));
  return (await getPlanBySlug(p.slug))!;
}

export async function getSubscription(orgId: string): Promise<Record<string, unknown> | undefined>{
  return await getDb().prepare('SELECT * FROM subscriptions WHERE org_id = ? ORDER BY created_at DESC LIMIT 1').get(orgId) as Record<string, unknown> | undefined;
}
export async function upsertSubscription(orgId: string, planId: string | null, status = 'active', periodStart?: number, periodEnd?: number): Promise<Record<string, unknown>>{
  const db = getDb();
  const existing = await getSubscription(orgId) as { id: string } | undefined;
  const ts = now();
  const end = periodEnd ?? ts + 30 * 24 * 60 * 60 * 1000;
  if (existing) {
    await db.prepare('UPDATE subscriptions SET plan_id = ?, status = ?, cancel_at_period_end = 0, current_period_start = ?, current_period_end = ?, updated_at = ? WHERE id = ?')
      .run(planId, status, periodStart ?? ts, end, ts, existing.id);
    return (await getSubscription(orgId))!;
  }
  const id = uid('sub');
  await db.prepare('INSERT INTO subscriptions (id, org_id, plan_id, status, current_period_start, current_period_end, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, orgId, planId, status, periodStart ?? ts, end, ts, ts);
  return (await getSubscription(orgId))!;
}

export async function createAgentSubscription(orgId: string, agentId: string, plan: string, renewalAt?: number): Promise<void>{
  await getDb().prepare('INSERT INTO agent_subscriptions (id, org_id, agent_id, plan, status, started_at, renewal_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(uid('asub'), orgId, agentId, plan, 'active', now(), renewalAt ?? null);
}
export async function listAgentSubscriptions(orgId: string): Promise<Array<Record<string, unknown>>>{
  return await getDb().prepare('SELECT * FROM agent_subscriptions WHERE org_id = ? ORDER BY started_at DESC').all(orgId) as Array<Record<string, unknown>>;
}

export async function createInvoice(orgId: string, number: string, amount: number, currency: string, items: unknown, status = 'draft'): Promise<Record<string, unknown>>{
  const id = uid('inv');
  await getDb().prepare('INSERT INTO invoices (id, org_id, number, amount, currency, status, issued_at, due_at, items) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, orgId, number, amount, currency, status, now(), now() + 14 * 24 * 60 * 60 * 1000, jsonSet(items));
  return await getDb().prepare('SELECT * FROM invoices WHERE id = ?').get(id) as Record<string, unknown>;
}
export async function listInvoices(orgId: string, limit = 50): Promise<Array<Record<string, unknown>>>{
  return await getDb().prepare('SELECT * FROM invoices WHERE org_id = ? ORDER BY issued_at DESC LIMIT ?').all(orgId, limit) as Array<Record<string, unknown>>;
}
export async function markInvoicePaid(orgId: string, id: string): Promise<Record<string, unknown> | undefined>{
  await getDb().prepare("UPDATE invoices SET status = 'paid', paid_at = ? WHERE org_id = ? AND id = ?").run(now(), orgId, id);
  return await getDb().prepare('SELECT * FROM invoices WHERE org_id = ? AND id = ?').get(orgId, id) as Record<string, unknown> | undefined;
}

export async function recordUsage(orgId: string, metric: string, quantity: number, cost: number): Promise<void>{
  const period = new Date().toISOString().slice(0, 7);
  await getDb().prepare('INSERT INTO usage_records (id, org_id, metric, quantity, cost, period, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(uid('use'), orgId, metric, quantity, cost, period, now());
}
export async function usageSummary(orgId: string): Promise<Array<Record<string, unknown>>>{
  return await getDb().prepare(
    `SELECT metric, SUM(quantity) AS quantity, SUM(cost) AS cost, COUNT(*) AS events
     FROM usage_records WHERE org_id = ? GROUP BY metric ORDER BY cost DESC`,
  ).all(orgId) as Array<Record<string, unknown>>;
}
export async function recordBillingEvent(orgId: string | null, type: string, amount: number, currency: string, meta: unknown): Promise<void>{
  await getDb().prepare('INSERT INTO billing_events (id, org_id, type, amount, currency, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(uid('bev'), orgId, type, amount, currency, jsonSet(meta), now());
}

/* ================= Platform settings ================= */
export async function getPlatformSetting(key: string): Promise<unknown>{
  const r = await getDb().prepare('SELECT value FROM platform_settings WHERE id = ?').get(key) as { value: string } | undefined;
  if (!r) return null;
  try { return JSON.parse(r.value); } catch { return r.value; }
}
export async function setPlatformSetting(key: string, value: unknown): Promise<void>{
  await getDb().prepare(
    `INSERT INTO platform_settings (id, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(key, jsonSet(value), now());
}

/* ---------------- Subscription cancellation & plan limits ---------------- */
export async function cancelSubscription(orgId: string, atPeriodEnd = true): Promise<Record<string, unknown> | undefined>{
  const db = getDb();
  const existing = await getSubscription(orgId) as { id: string } | undefined;
  if (!existing) return undefined;
  if (atPeriodEnd) {
    await db.prepare('UPDATE subscriptions SET cancel_at_period_end = 1, updated_at = ? WHERE id = ?').run(now(), existing.id);
  } else {
    await db.prepare("UPDATE subscriptions SET status = 'cancelled', cancel_at_period_end = 0, updated_at = ? WHERE id = ?").run(now(), existing.id);
  }
  return await getSubscription(orgId);
}

export async function getOrgPlanLimits(orgId: string): Promise<{ plan: Plan | undefined; limits: Record<string, unknown> }> {
  const sub = await getSubscription(orgId) as { plan_id?: string | null } | undefined;
  const plan = sub?.plan_id ? await getPlanById(String(sub.plan_id)) : undefined;
  let limits: Record<string, unknown> = {};
  if (plan) {
    try { limits = JSON.parse(plan.limits || '{}') as Record<string, unknown>; } catch { limits = {}; }
  }
  return { plan, limits };
}

/** Total recorded quantity for a usage metric in a YYYY-MM period (plan-limit enforcement). */
export async function countUsage(orgId: string, metric: string, period?: string): Promise<number>{
  const per = period ?? new Date().toISOString().slice(0, 7);
  const r = await getDb().prepare('SELECT COALESCE(SUM(quantity), 0) AS q FROM usage_records WHERE org_id = ? AND metric = ? AND period = ?')
    .get(orgId, metric, per) as { q: number };
  return Number(r.q || 0);
}

/** Latest workflow run start (ms) — used by the scheduler to survive restarts. */
export async function lastWorkflowRunAt(workflowId: string): Promise<number | null>{
  const r = await getDb().prepare('SELECT MAX(started_at) AS v FROM workflow_runs WHERE workflow_id = ?').get(workflowId) as { v: number | null };
  return r.v === null || r.v === undefined ? null : Number(r.v);
}

/** Lookup by primary key across tenants — ONLY for webhook routing where the
 * integration id in the URL is the routing key (Telegram). Never expose via
 * tenant APIs; all tenant-facing reads go through await getIntegration(orgId, id). */
export async function getIntegrationById(id: string): Promise<Integration | undefined>{
  const row = await getDb().prepare('SELECT * FROM integrations WHERE id = ?').get(id) as unknown as Integration | undefined;
  return row ? await presentIntegration(row) : undefined;
}
