import { config } from '../core/config.js';
import { logger } from '../core/logger.js';
import crypto from 'node:crypto';

/**
 * Stripe billing adapter (real API calls, active only with credentials).
 *
 * - Checkout: creates a Stripe Checkout Session (mode=payment) for an
 *   invoice using inline price_data, returning the hosted checkout URL.
 * - Webhook: verifies the `Stripe-Signature` HMAC over the raw body and
 *   marks the matching invoice paid on `checkout.session.completed`.
 *
 * Without STRIPE_SECRET_KEY nothing is simulated: session creation
 * reports "not configured" and subscription changes fail honestly.
 */

export function isStripeConfigured(): boolean {
  return Boolean(config.billing.stripeSecretKey);
}

export interface StripeCheckoutInput {
  invoiceId: string;
  orgId: string;
  planSlug: string;
  planName: string;
  amount: number;
  currency: string;
  successUrl: string;
  cancelUrl: string;
}

export interface StripeCheckoutSession { id: string; url: string }

export async function createStripeCheckoutSession(input: StripeCheckoutInput): Promise<StripeCheckoutSession> {
  const secretKey = config.billing.stripeSecretKey;
  if (!secretKey) throw new Error('Stripe is not configured (STRIPE_SECRET_KEY is empty).');
  const amountMinor = Math.round(input.amount * 100);
  const form = new URLSearchParams();
  form.set('mode', 'payment');
  form.set('success_url', input.successUrl);
  form.set('cancel_url', input.cancelUrl);
  form.set('line_items[0][quantity]', '1');
  form.set('line_items[0][price_data][currency]', input.currency.toLowerCase());
  form.set('line_items[0][price_data][unit_amount]', String(amountMinor));
  form.set('line_items[0][price_data][product_data][name]', `ENJAZ FORCE — ${input.planName} plan`);
  form.set('metadata[invoice_id]', input.invoiceId);
  form.set('metadata[org_id]', input.orgId);
  form.set('metadata[plan_slug]', input.planSlug);
  form.set('payment_intent_data[metadata][invoice_id]', input.invoiceId);
  const res = await fetch(`${config.billing.stripeApiBaseUrl.replace(/\/$/, '')}/v1/checkout/sessions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form.toString(),
    signal: AbortSignal.timeout(15000),
  });
  const data = (await res.json().catch(() => ({}))) as { id?: string; url?: string; error?: { message?: string } };
  if (!res.ok || !data.id || !data.url) {
    const detail = data.error?.message || `Stripe API returned ${res.status}.`;
    logger.warn('stripe checkout session failed', { status: res.status, detail });
    throw new Error(`Stripe checkout could not be created: ${detail}`);
  }
  return { id: data.id, url: data.url };
}

/**
 * Verify a Stripe webhook signature header (`t=...,v1=...`) over the raw
 * request body with the endpoint secret, enforcing a 5-minute tolerance.
 */
export function verifyStripeSignature(rawBody: string, signatureHeader: string, secret: string, toleranceSec = 300, nowSec: number = Math.floor(Date.now() / 1000)): boolean {
  if (!secret || !signatureHeader || !rawBody) return false;
  let timestamp = '';
  const signatures: string[] = [];
  for (const part of signatureHeader.split(',')) {
    const [k, v] = part.split('=');
    if (k === 't') timestamp = v;
    else if (k === 'v1') signatures.push(v);
  }
  if (!timestamp || !signatures.length) return false;
  const t = Number(timestamp);
  if (!Number.isFinite(t) || Math.abs(nowSec - t) > toleranceSec) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  const expectedBuf = Buffer.from(expected);
  return signatures.some((sig) => {
    const sigBuf = Buffer.from(sig);
    return sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf);
  });
}
