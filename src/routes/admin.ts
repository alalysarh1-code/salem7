import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, requireUser, json } from '../core/api.js';
import { badRequest, forbidden, notFound } from '../core/errors.js';
import { getDb } from '../core/db.js';
import { listSecurityEvents } from '../core/security.js';
import { config } from '../core/config.js';
import { listPlans, upsertPlan, recordBillingEvent } from '../models/platform.js';
import { updateOrg, listMembers, getMembership, setMemberRole, removeMember, countMembersByRole, getOrgById } from '../models/orgs.js';
import { recordAudit } from '../models/audit.js';
import { jsonGet } from '../core/util.js';
import type { AppRequest } from '../core/types.js';
import type { Response, NextFunction } from 'express';

export const adminRouter = Router();

async function requirePlatformAdmin(req: import('express').Request, _res: Response, next: NextFunction): Promise<void>{
  const r = req as AppRequest;
  if (!r.user) return next(forbidden('Authentication required'));
  if (Number(r.user.is_platform_admin) !== 1) return next(forbidden('Platform administrator access required'));
  next();
}

adminRouter.use(requireUser, requirePlatformAdmin);

adminRouter.get('/overview', asyncHandler(async (_req, res) => {
  const db = getDb();
  const count = async (sql: string) => { const r = await db.prepare(sql).get() as { c: number }; return r.c; };
  const revenue = (await db.prepare("SELECT COALESCE(SUM(amount),0) AS s FROM invoices WHERE status = 'paid'").get() as { s: number }).s;
  json(res, 200, {
    organizations: await count('SELECT COUNT(*) AS c FROM organizations'),
    users: await count('SELECT COUNT(*) AS c FROM users'),
    installedAgents: await count('SELECT COUNT(*) AS c FROM installed_agents'),
    executions: await count('SELECT COUNT(*) AS c FROM agent_executions'),
    templates: await count('SELECT COUNT(*) AS c FROM agent_templates'),
    paidRevenue: revenue,
    securityEvents24h: await count(`SELECT COUNT(*) AS c FROM security_events WHERE created_at >= ${Date.now() - 86400000}`),
  });
}));

adminRouter.get('/health', asyncHandler(async (_req, res) => {
  const db = getDb();
  const ok = (await db.prepare('SELECT 1 AS x').get() as { x: number }).x === 1;
  json(res, 200, {
    database: ok ? 'ok' : 'error',
    aiProvider: config.ai.provider,
    aiConfigured: config.ai.provider === 'rules' ? true : Boolean(config.ai.openaiApiKey),
    whatsappConfigured: Boolean(config.whatsapp.accessToken && config.whatsapp.phoneNumberId),
    billingProvider: config.billing.provider,
    uptimeSeconds: Math.round(process.uptime()),
    node: process.version,
  });
}));

adminRouter.get('/organizations', asyncHandler(async (_req, res) => {
  const rows = await getDb().prepare(
    `SELECT o.*, (SELECT COUNT(*) FROM org_members m WHERE m.org_id = o.id) AS members,
            (SELECT COUNT(*) FROM installed_agents a WHERE a.org_id = o.id) AS agents
     FROM organizations o ORDER BY o.created_at DESC`,
  ).all();
  json(res, 200, { items: rows });
}));

adminRouter.get('/users', asyncHandler(async (_req, res) => {
  const rows = await getDb().prepare('SELECT id, email, name, locale, is_platform_admin, created_at FROM users ORDER BY created_at DESC').all();
  json(res, 200, { items: rows });
}));

const orgPatch = z.object({ status: z.enum(['active', 'suspended']).optional(), plan_id: z.string().nullable().optional() });
adminRouter.patch('/organizations/:id', asyncHandler(async (req, res) => {
  const parsed = orgPatch.safeParse(req.body);
  if (!parsed.success) throw badRequest('Invalid organization update');
  await updateOrg(req.params.id, { status: parsed.data.status, plan_id: parsed.data.plan_id ?? undefined });
  json(res, 200, { ok: true });
}));

adminRouter.get('/organizations/:id/members', asyncHandler(async (req, res) => {
  const org = await getOrgById(req.params.id);
  if (!org) throw notFound('Organization not found');
  json(res, 200, { items: await listMembers(req.params.id) });
}));

const memberRoleSchema = z.object({ role: z.enum(['owner', 'admin', 'manager', 'agent', 'member']) });
adminRouter.patch('/organizations/:id/members/:userId', asyncHandler(async (req, res) => {
  const parsed = memberRoleSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Invalid role');
  const membership = await getMembership(req.params.id, req.params.userId);
  if (!membership) throw notFound('Membership not found');
  const updated = await setMemberRole(req.params.id, req.params.userId, parsed.data.role);
  json(res, 200, { membership: updated });
}));

adminRouter.delete('/organizations/:id/members/:userId', asyncHandler(async (req, res) => {
  const membership = await getMembership(req.params.id, req.params.userId);
  if (!membership) throw notFound('Membership not found');
  if (membership.role === 'owner' && await countMembersByRole(req.params.id, 'owner') <= 1) {
    throw badRequest('Cannot remove the sole owner of an organization.');
  }
  await removeMember(req.params.id, req.params.userId);
  json(res, 200, { ok: true });
}));

adminRouter.get('/templates', asyncHandler(async (_req, res) => {
  const rows = await getDb().prepare('SELECT * FROM agent_templates ORDER BY name ASC').all() as Array<Record<string, unknown>>;
  const items = rows.map((t) => ({ ...t, tools: jsonGet(t.tools, []), permissions: jsonGet(t.permissions, []), pricing: jsonGet(t.pricing, []) }));
  json(res, 200, { items });
}));

const tplPatch = z.object({ status: z.enum(['published', 'draft', 'archived']) });
adminRouter.patch('/templates/:id', asyncHandler(async (req, res) => {
  const parsed = tplPatch.safeParse(req.body);
  if (!parsed.success) throw badRequest('status must be published, draft or archived');
  const r = await getDb().prepare('UPDATE agent_templates SET status = ?, updated_at = ? WHERE id = ?').run(parsed.data.status, Date.now(), req.params.id);
  if (r.changes === 0) throw notFound('Template not found');
  json(res, 200, { ok: true });
}));

adminRouter.get('/plans', asyncHandler(async (_req, res) => {
  json(res, 200, { items: (await listPlans()).map((p) => ({ ...p, features: jsonGet(p.features, []), limits: jsonGet(p.limits, {}) })) });
}));

const planSchema = z.object({
  slug: z.string().min(1), name: z.string().min(1), name_ar: z.string().optional(),
  description: z.string().optional(), price_monthly: z.number().min(0).optional(),
  currency: z.string().length(3).optional(), features: z.array(z.string()).optional(),
  limits: z.record(z.string(), z.unknown()).optional(), trial_days: z.number().int().min(0).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});
adminRouter.post('/plans', asyncHandler(async (req, res) => {
  const parsed = planSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('slug and name are required', parsed.error.issues);
  const d = parsed.data;
  const plan = await upsertPlan({
    slug: d.slug, name: d.name, name_ar: d.name_ar ?? null, description: d.description ?? null,
    price_monthly: d.price_monthly ?? 0, currency: d.currency ?? 'USD',
    features: JSON.stringify(d.features ?? []), limits: JSON.stringify(d.limits ?? {}),
    trial_days: d.trial_days ?? 0, status: d.status ?? 'active',
  });
  await recordBillingEvent(null, 'plan_upserted', 0, plan.currency, { slug: plan.slug });
  json(res, 201, { plan: { ...plan, features: jsonGet(plan.features, []), limits: jsonGet(plan.limits, {}) } });
}));

adminRouter.get('/security-events', asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(String(req.query.limit || '100'), 10) || 100, 1), 500);
  json(res, 200, { items: await listSecurityEvents(limit) });
}));

adminRouter.get('/audit', asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(String(req.query.limit || '100'), 10) || 100, 1), 500);
  const rows = await getDb().prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?').all(limit);
  json(res, 200, { items: rows });
}));

// recordAudit is imported for future admin actions; keep reference used.
void recordAudit;
