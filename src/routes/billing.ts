import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, requireUser, requireOrg, requireCap, json } from '../core/api.js';
import { badRequest, notFound } from '../core/errors.js';
import {
  listPlans, getPlanBySlug, getPlanById, getSubscription, upsertSubscription,
  listAgentSubscriptions, listInvoices, createInvoice, markInvoicePaid,
  usageSummary, recordBillingEvent, cancelSubscription,
} from '../models/platform.js';
import { recordAudit } from '../models/audit.js';
import { jsonGet } from '../core/util.js';
import { config } from '../core/config.js';

export const billingRouter = Router();

function presentPlan(p: Record<string, unknown>) {
  return { ...p, features: jsonGet(p.features, []), limits: jsonGet(p.limits, {}) };
}

billingRouter.get('/plans', asyncHandler(async (_req, res) => {
  json(res, 200, { items: listPlans('active').map((p) => presentPlan(p as unknown as Record<string, unknown>)), provider: config.billing.provider });
}));

billingRouter.get('/subscription', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const sub = getSubscription(req.org!.id);
  const plan = sub?.plan_id ? getPlanById(String(sub.plan_id)) : undefined;
  json(res, 200, { subscription: sub ?? null, plan: plan ? presentPlan(plan as unknown as Record<string, unknown>) : null });
}));

const subSchema = z.object({ plan_slug: z.string().min(1) });
billingRouter.post('/subscription', requireUser, requireOrg, requireCap('manage_billing'), asyncHandler(async (req, res) => {
  const parsed = subSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('plan_slug is required');
  const plan = getPlanBySlug(parsed.data.plan_slug);
  if (!plan || plan.status !== 'active') throw notFound('Plan not found');
  const nowTs = Date.now();
  const sub = upsertSubscription(req.org!.id, plan.id, 'active', nowTs, nowTs + 30 * 24 * 60 * 60 * 1000);
  const invoice = createInvoice(req.org!.id, `INV-${nowTs.toString(36).toUpperCase()}`, plan.price_monthly, plan.currency,
    [{ type: 'platform_subscription', plan: plan.slug }], 'draft');
  recordBillingEvent(req.org!.id, 'subscription_changed', plan.price_monthly, plan.currency, { plan: plan.slug, provider: config.billing.provider });
  recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'subscription.changed', entity: 'subscription', entityId: String(sub.id), meta: { plan: plan.slug } });
  json(res, 200, { subscription: sub, invoice, payment_provider: config.billing.provider });
}));

const cancelSchema = z.object({ at_period_end: z.boolean().optional() });
billingRouter.post('/subscription/cancel', requireUser, requireOrg, requireCap('manage_billing'), asyncHandler(async (req, res) => {
  const parsed = cancelSchema.safeParse(req.body ?? {});
  const atPeriodEnd = parsed.success ? (parsed.data.at_period_end ?? true) : true;
  const sub = cancelSubscription(req.org!.id, atPeriodEnd);
  if (!sub) throw notFound('No active subscription to cancel');
  recordBillingEvent(req.org!.id, atPeriodEnd ? 'subscription_cancel_scheduled' : 'subscription_cancelled', 0, config.billing.defaultCurrency, { atPeriodEnd });
  recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'subscription.cancelled', entity: 'subscription', entityId: String(sub.id), meta: { atPeriodEnd } });
  json(res, 200, { subscription: sub, message: atPeriodEnd ? 'Subscription will cancel at the end of the current period.' : 'Subscription cancelled immediately.' });
}));

billingRouter.get('/invoices', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { items: listInvoices(req.org!.id).map((i) => ({ ...i, items: jsonGet((i as Record<string, unknown>).items, []) })) });
}));

billingRouter.post('/invoices/:id/pay', requireUser, requireOrg, requireCap('manage_billing'), asyncHandler(async (req, res) => {
  const paid = markInvoicePaid(req.org!.id, req.params.id);
  if (!paid) throw notFound('Invoice not found');
  recordBillingEvent(req.org!.id, 'invoice_paid', Number(paid.amount || 0), String(paid.currency || config.billing.defaultCurrency), { invoice: paid.number, provider: config.billing.provider, note: 'Marked paid via manual/admin confirmation. Connect a payment gateway (Stripe/Paddle/etc.) by setting BILLING_PROVIDER and implementing its webhook — invoices and events already model this flow.' });
  recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'invoice.paid', entity: 'invoice', entityId: req.params.id });
  json(res, 200, { invoice: paid, payment_provider: config.billing.provider });
}));

billingRouter.get('/agent-subscriptions', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { items: listAgentSubscriptions(req.org!.id) });
}));

billingRouter.get('/usage', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { summary: usageSummary(req.org!.id), provider: config.billing.provider, currency: config.billing.defaultCurrency });
}));
