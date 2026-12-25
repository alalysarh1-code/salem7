import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, requireUser, requireOrg, requireCap, json } from '../core/api.js';
import { badRequest, notFound, forbidden } from '../core/errors.js';
import { listTemplates, getTemplateBySlug, listReviews, addReview, createInstalledAgent, listInstalledAgents } from '../models/agents.js';
import { createAgentSubscription, createInvoice, recordBillingEvent, getOrgPlanLimits } from '../models/platform.js';
import { recordAudit } from '../models/audit.js';
import { jsonGet } from '../core/util.js';

export const storeRouter = Router();

function presentTemplate(t: Record<string, unknown>) {
  return {
    ...t,
    responsibilities: jsonGet(t.responsibilities, []),
    policies: jsonGet(t.policies, []),
    tools: jsonGet(t.tools, []),
    integrations: jsonGet(t.integrations, []),
    permissions: jsonGet(t.permissions, []),
    knowledge_sources: jsonGet(t.knowledge_sources, []),
    memory_config: jsonGet(t.memory_config, {}),
    pricing: jsonGet(t.pricing, []),
  };
}

storeRouter.get('/templates', asyncHandler(async (req, res) => {
  const q = req.query as Record<string, string>;
  const items = (await listTemplates({
    category: q.category || undefined,
    sector: q.sector || undefined,
    search: q.search || undefined,
    status: 'published',
  })).map((t) => presentTemplate(t as unknown as Record<string, unknown>));
  json(res, 200, { items, total: items.length });
}));

storeRouter.get('/templates/:slug', asyncHandler(async (req, res) => {
  const t = await getTemplateBySlug(req.params.slug);
  if (!t || t.status !== 'published') throw notFound('Employee template not found');
  json(res, 200, { template: presentTemplate(t as unknown as Record<string, unknown>), reviews: await listReviews(t.id) });
}));

const reviewSchema = z.object({ rating: z.number().int().min(1).max(5), title: z.string().max(160).optional(), comment: z.string().max(1000).optional() });
storeRouter.post('/templates/:slug/reviews', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const t = await getTemplateBySlug(req.params.slug);
  if (!t) throw notFound('Employee template not found');
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('A rating between 1 and 5 is required');
  await addReview(t.id, req.user!.id, req.org!.id, parsed.data.rating, parsed.data.title ?? '', parsed.data.comment ?? '');
  json(res, 201, { ok: true });
}));

const installSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  monthly_budget: z.number().min(0).optional(),
  plan: z.string().max(40).optional(),
  kind: z.enum(['ai_agent', 'digital_employee']).optional(),
  crm_connected: z.union([z.literal(0), z.literal(1), z.boolean()]).optional(),
});
storeRouter.post('/templates/:slug/install', requireUser, requireOrg, requireCap('manage_agents'), asyncHandler(async (req, res) => {
  const t = await getTemplateBySlug(req.params.slug);
  if (!t || t.status !== 'published') throw notFound('Employee template not found');
  const parsed = installSchema.safeParse(req.body ?? {});
  const body = parsed.success ? parsed.data : {};
  // Plan enforcement: employee-count limit from the org subscription.
  const { limits } = await getOrgPlanLimits(req.org!.id);
  const employeeCap = typeof limits.employees === 'number' ? limits.employees : -1;
  if (employeeCap > 0 && (await listInstalledAgents(req.org!.id)).length >= employeeCap) {
    throw forbidden(`Plan limit reached: your subscription allows at most ${employeeCap} digital employees. Upgrade from Billing to install more.`);
  }
  const agent = await createInstalledAgent(req.org!.id, {
    template_id: t.id,
    kind: body.kind ?? 'digital_employee',
    crm_connected: body.crm_connected === undefined ? 1 : (body.crm_connected === true || body.crm_connected === 1 ? 1 : 0),
    name: body.name || `${t.name} — ${req.org!.name}`,
    status: 'draft',
    config: jsonSetObj({ source_template: t.slug, language: req.locale, requireApprovalsForSensitive: true }),
    knowledge: '[]',
    permissions: String(t.permissions || '[]'),
    tool_overrides: String(t.tools || '[]'),
    version: t.version,
    monthly_budget: body.monthly_budget ?? 0,
    created_by: req.user!.id,
  });
  const planName = body.plan || 'starter';
  await createAgentSubscription(req.org!.id, agent.id, planName, Date.now() + 30 * 24 * 60 * 60 * 1000);
  const pricing = jsonGet<Array<{ plan: string; price_monthly: number; currency: string }>>(t.pricing, []);
  const tier = pricing.find((p) => p.plan === planName) || pricing[0];
  if (tier) {
    await createInvoice(req.org!.id, `EMP-${Date.now().toString(36).toUpperCase()}`, tier.price_monthly, tier.currency || 'USD',
      [{ type: 'agent_subscription', agent_id: agent.id, template: t.slug, plan: tier.plan }], 'draft');
    await recordBillingEvent(req.org!.id, 'agent_subscription_created', tier.price_monthly, tier.currency || 'USD', { agentId: agent.id, plan: tier.plan });
  }
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'agent.installed', entity: 'installed_agent', entityId: agent.id, meta: { template: t.slug } });
  json(res, 201, { agent: presentAgent(agent as unknown as Record<string, unknown>) });
}));

function jsonSetObj(v: unknown): string { return JSON.stringify(v); }

export function presentAgent(a: Record<string, unknown>) {
  return {
    ...a,
    config: jsonGet(a.config, {}),
    knowledge: jsonGet(a.knowledge, []),
    permissions: jsonGet(a.permissions, []),
    tool_overrides: jsonGet(a.tool_overrides, []),
  };
}

storeRouter.get('/installed', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const kindParam = String(req.query.kind || '');
  const kind = kindParam === 'ai_agent' || kindParam === 'digital_employee' ? kindParam : undefined;
  const items = (await listInstalledAgents(req.org!.id, kind)).map((a) => presentAgent(a as unknown as Record<string, unknown>));
  json(res, 200, { items });
}));
