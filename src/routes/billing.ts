import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, requireUser, requireOrg, requireCap, json } from '../core/api.js';
import { badRequest, notFound, internal } from '../core/errors.js';
import { createStripeCheckoutSession, isStripeConfigured, verifyStripeSignature } from '../billing/stripe.js';
import { logger } from '../core/logger.js';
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
  json(res, 200, { items: (await listPlans('active')).map((p) => presentPlan(p as unknown as Record<string, unknown>)), provider: config.billing.provider });
}));

billingRouter.get('/subscription', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const sub = await getSubscription(req.org!.id);
  const plan = sub?.plan_id ? await getPlanById(String(sub.plan_id)) : undefined;
  json(res, 200, { subscription: sub ?? null, plan: plan ? presentPlan(plan as unknown as Record<string, unknown>) : null });
}));

const subSchema = z.object({ plan_slug: z.string().min(1) });
billingRouter.post('/subscription', requireUser, requireOrg, requireCap('manage_billing'), asyncHandler(async (req, res) => {
  const parsed = subSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('plan_slug is required');
  const plan = await getPlanBySlug(parsed.data.plan_slug);
  if (!plan || plan.status !== 'active') throw notFound('Plan not found');
  if (config.billing.provider === 'stripe' && !isStripeConfigured()) {
    throw badRequest('Billing provider is Stripe but STRIPE_SECRET_KEY is not configured on the server. Set it or use BILLING_PROVIDER=manual.');
  }
  const nowTs = Date.now();
  const sub = await upsertSubscription(req.org!.id, plan.id, 'active', nowTs, nowTs + 30 * 24 * 60 * 60 * 1000);
  const invoice = await createInvoice(req.org!.id, `INV-${nowTs.toString(36).toUpperCase()}`, plan.price_monthly, plan.currency,
    [{ type: 'platform_subscription', plan: plan.slug }], 'draft');
  await recordBillingEvent(req.org!.id, 'subscription_changed', plan.price_monthly, plan.currency, { plan: plan.slug, provider: config.billing.provider });
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'subscription.changed', entity: 'subscription', entityId: String(sub.id), meta: { plan: plan.slug } });
  let checkoutUrl: string | null = null;
  if (config.billing.provider === 'stripe') {
    try {
      const session = await createStripeCheckoutSession({
        invoiceId: String(invoice.id), orgId: req.org!.id, planSlug: plan.slug, planName: plan.name,
        amount: plan.price_monthly, currency: plan.currency,
        successUrl: `${config.publicBaseUrl.replace(/\/$/, '')}/#billing?paid=1`,
        cancelUrl: `${config.publicBaseUrl.replace(/\/$/, '')}/#billing?canceled=1`,
      });
      checkoutUrl = session.url;
      await recordBillingEvent(req.org!.id, 'stripe_checkout_created', plan.price_monthly, plan.currency, { invoice: invoice.number, session: session.id });
    } catch (e) {
      logger.warn('stripe checkout creation failed', { error: e instanceof Error ? e.message : String(e) });
      throw internal('Stripe checkout could not be created. The plan was recorded but no payment session exists — please retry or contact support.');
    }
  }
  json(res, 200, { subscription: sub, invoice, payment_provider: config.billing.provider, checkout_url: checkoutUrl });
}));

const cancelSchema = z.object({ at_period_end: z.boolean().optional() });
billingRouter.post('/subscription/cancel', requireUser, requireOrg, requireCap('manage_billing'), asyncHandler(async (req, res) => {
  const parsed = cancelSchema.safeParse(req.body ?? {});
  const atPeriodEnd = parsed.success ? (parsed.data.at_period_end ?? true) : true;
  const sub = await cancelSubscription(req.org!.id, atPeriodEnd);
  if (!sub) throw notFound('No active subscription to cancel');
  await recordBillingEvent(req.org!.id, atPeriodEnd ? 'subscription_cancel_scheduled' : 'subscription_cancelled', 0, config.billing.defaultCurrency, { atPeriodEnd });
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'subscription.cancelled', entity: 'subscription', entityId: String(sub.id), meta: { atPeriodEnd } });
  json(res, 200, { subscription: sub, message: atPeriodEnd ? 'Subscription will cancel at the end of the current period.' : 'Subscription cancelled immediately.' });
}));

billingRouter.get('/invoices', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { items: (await listInvoices(req.org!.id)).map((i) => ({ ...i, items: jsonGet((i as Record<string, unknown>).items, []) })) });
}));

billingRouter.post('/invoices/:id/pay', requireUser, requireOrg, requireCap('manage_billing'), asyncHandler(async (req, res) => {
  const paid = await markInvoicePaid(req.org!.id, req.params.id);
  if (!paid) throw notFound('Invoice not found');
  await recordBillingEvent(req.org!.id, 'invoice_paid', Number(paid.amount || 0), String(paid.currency || config.billing.defaultCurrency), { invoice: paid.number, provider: config.billing.provider, note: 'Marked paid via manual/admin confirmation. Connect a payment gateway (Stripe/Paddle/etc.) by setting BILLING_PROVIDER and implementing its webhook — invoices and events already model this flow.' });
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'invoice.paid', entity: 'invoice', entityId: req.params.id });
  json(res, 200, { invoice: paid, payment_provider: config.billing.provider });
}));

billingRouter.get('/agent-subscriptions', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { items: await listAgentSubscriptions(req.org!.id) });
}));

billingRouter.get('/usage', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { summary: await usageSummary(req.org!.id), provider: config.billing.provider, currency: config.billing.defaultCurrency });
}));


/* Stripe webhook: verifies the endpoint signature over the raw body and
 * marks the invoice paid when Stripe reports a completed checkout. */
billingRouter.post('/webhooks/stripe', asyncHandler(async (req, res) => {
  const secret = config.billing.stripeWebhookSecret;
  const rawBody = (req as unknown as { rawBody?: Buffer }).rawBody?.toString('utf8') || '';
  const signature = String(req.headers['stripe-signature'] || '');
  if (!secret) throw badRequest('Stripe webhook secret is not configured (STRIPE_WEBHOOK_SECRET).');
  if (!verifyStripeSignature(rawBody, signature, secret)) {
    logger.warn('stripe webhook signature verification failed');
    throw badRequest('Invalid Stripe webhook signature.');
  }
  let event: { type?: string; data?: { object?: Record<string, unknown> } };
  try { event = JSON.parse(rawBody || '{}'); } catch { throw badRequest('Invalid webhook payload.'); }
  if (event.type === 'checkout.session.completed') {
    const obj = event.data?.object || {};
    const metadata = (obj.metadata || {}) as Record<string, unknown>;
    const invoiceId = String(metadata.invoice_id || '');
    const orgId = String(metadata.org_id || '');
    if (invoiceId && orgId) {
      const paid = await markInvoicePaid(orgId, invoiceId);
      if (paid) {
        await recordBillingEvent(orgId, 'invoice_paid', Number(paid.amount || 0), String(paid.currency || config.billing.defaultCurrency), { invoice: paid.number, provider: 'stripe', session: String(obj.id || '') });
        logger.info('stripe webhook: invoice marked paid', { orgId, invoiceId });
      } else {
        logger.warn('stripe webhook: invoice not found', { orgId, invoiceId });
      }
    }
  }
  json(res, 200, { received: true });
}));
