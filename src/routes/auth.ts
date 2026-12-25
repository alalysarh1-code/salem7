import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, setCookie, clearCookie, requireUser, json } from '../core/api.js';
import { badRequest, unauthorized, forbidden, conflict, accountLocked } from '../core/errors.js';
import { signSession } from '../core/auth.js';
import { config } from '../core/config.js';
import {
  createUser, getUserByEmail, getUserById, checkPassword, setLocale,
  getLoginLock, recordFailedLogin, resetLoginAttempts,
  setPasswordAndRevokeSessions, revokeAllSessions,
  createPasswordReset, getPasswordResetByHash, markPasswordResetUsed, invalidatePasswordResets,
} from '../models/users.js';
import { clientIp, recordSecurityEvent } from '../core/security.js';
import { sendEmailMessage } from '../connect/channels.js';
import { logger } from '../core/logger.js';
import crypto from 'node:crypto';
import { createOrg, addMember, listUserOrgs } from '../models/orgs.js';
import { upsertSubscription, getPlanBySlug, createInvoice, recordBillingEvent } from '../models/platform.js';
import { isLocale } from '../core/i18n.js';
import type { AppRequest } from '../core/types.js';

export const authRouter = Router();

const SESSION_COOKIE = 'enf_session';
const ORG_COOKIE = 'enf_org';
const LOCALE_COOKIE = 'enf_locale';
const cookieOpts = { maxAge: 60 * 60 * 24 * 7 };

function publicUser(u: { id: string; email: string; name: string; locale: string; is_platform_admin: number }) {
  return { id: u.id, email: u.email, name: u.name, locale: u.locale, isPlatformAdmin: u.is_platform_admin === 1 };
}

function issueSession(req: AppRequest, res: import('express').Response, user: { id: string; email: string; locale: string; token_version?: number }) {
  const token = signSession({ sub: user.id, email: user.email, tv: Number(user.token_version || 0) });
  setCookie(res, SESSION_COOKIE, token, cookieOpts);
  if (isLocale(user.locale)) setCookie(res, LOCALE_COOKIE, user.locale, cookieOpts);
  void req;
}

async function bootstrapOrgForUser(userId: string, orgName: string, locale?: string) {
  const org = await createOrg({ name: orgName, locale: isLocale(locale) ? locale : 'en' });
  await addMember(org.id, userId, 'owner');
  const starter = await getPlanBySlug('starter');
  if (starter) {
    await upsertSubscription(org.id, starter.id, 'trialing');
    await recordBillingEvent(org.id, 'subscription_trial_started', 0, starter.currency, { plan: starter.slug });
  }
  return org;
}

const registerSchema = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email(),
  // Password policy: >=10 chars with letters and digits (enforced on
  // registration and password change).
  password: z.string().min(10).max(200).refine((v) => /[A-Za-z\u0600-\u06FF]/.test(v) && /\d/.test(v), 'Password must contain letters and at least one digit.'),
  orgName: z.string().min(1).max(120).optional(),
  locale: z.enum(['en', 'ar']).optional(),
});

authRouter.post('/register', asyncHandler(async (req, res) => {
  if (!config.enableSignups) throw forbidden('Public signups are currently disabled.');
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Invalid registration data', parsed.error.issues);
  const { name, email, password, orgName, locale } = parsed.data;
  if (await getUserByEmail(email)) throw conflict('An account with this email already exists. Try signing in.');
  const user = await createUser({ email, password, name, locale });
  let org: Awaited<ReturnType<typeof bootstrapOrgForUser>> | undefined;
  if (orgName) {
    org = await bootstrapOrgForUser(user.id, orgName, locale);
    setCookie(res, ORG_COOKIE, org.id, cookieOpts);
  }
  issueSession(req, res, user);
  json(res, 201, { user: publicUser(user), org: org ?? null });
}));

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

authRouter.post('/login', asyncHandler(async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Invalid login data', parsed.error.issues);
  const ip = clientIp(req);
  const email = parsed.data.email.toLowerCase();
  const lock = await getLoginLock(email, ip);
  if (lock.locked) {
    recordSecurityEvent({ type: 'login_blocked_locked', severity: 'warn', detail: { email, ip } });
    throw accountLocked('Too many failed sign-in attempts. This account is temporarily locked from this network; try again later.');
  }
  const user = await getUserByEmail(email);
  const ok = user ? await checkPassword(user, parsed.data.password) : false;
  if (!user || !ok) {
    const after = await recordFailedLogin(email, ip);
    recordSecurityEvent({ type: 'login_failed', severity: after.lockedUntil ? 'high' : 'warn', detail: { email, ip, failures: after.failures } });
    if (after.lockedUntil) throw accountLocked('Too many failed sign-in attempts. This account is now temporarily locked from this network.');
    throw unauthorized('Invalid email or password.');
  }
  await resetLoginAttempts(email, ip);
  issueSession(req, res, user);
  const orgs = await listUserOrgs(user.id);
  if (orgs.length) setCookie(res, ORG_COOKIE, orgs[0].id, cookieOpts);
  json(res, 200, { user: publicUser(user), org: orgs[0] ?? null, orgs });
}));

authRouter.post('/logout', asyncHandler(async (_req, res) => {
  clearCookie(res, SESSION_COOKIE);
  clearCookie(res, ORG_COOKIE);
  json(res, 200, { ok: true });
}));

authRouter.get('/me', requireUser, asyncHandler(async (req, res) => {
  const u = req.user!;
  const orgs = await listUserOrgs(u.id);
  json(res, 200, {
    user: publicUser(u),
    org: req.org ?? null,
    membership: req.membership ?? null,
    orgs,
    locale: req.locale,
  });
}));

const localeSchema = z.object({ locale: z.enum(['en', 'ar']) });
authRouter.post('/locale', requireUser, asyncHandler(async (req, res) => {
  const parsed = localeSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Invalid locale');
  await setLocale(req.user!.id, parsed.data.locale);
  setCookie(res, LOCALE_COOKIE, parsed.data.locale, cookieOpts);
  json(res, 200, { ok: true, locale: parsed.data.locale });
}));

/* ---------------- Password change & session revocation ---------------- */
const changePwSchema = z.object({
  current_password: z.string().min(1),
  new_password: z.string().min(10).max(200).refine((v) => /[A-Za-z\u0600-\u06FF]/.test(v) && /\d/.test(v), 'Password must contain letters and at least one digit.'),
});
authRouter.post('/change-password', requireUser, asyncHandler(async (req, res) => {
  const parsed = changePwSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Invalid password change data', parsed.error.issues);
  const user = req.user!;
  if (!(await checkPassword(user, parsed.data.current_password))) throw unauthorized('Current password is incorrect.');
  const tv = await setPasswordAndRevokeSessions(user.id, parsed.data.new_password);
  recordSecurityEvent({ orgId: req.org?.id ?? null, type: 'password_changed', severity: 'info', detail: { userId: user.id } });
  // Re-issue the session with the new token version; all older sessions die.
  issueSession(req, res, { ...user, token_version: tv });
  json(res, 200, { ok: true, sessionsRevoked: true });
}));

authRouter.post('/revoke-sessions', requireUser, asyncHandler(async (req, res) => {
  await revokeAllSessions(req.user!.id);
  recordSecurityEvent({ orgId: req.org?.id ?? null, type: 'sessions_revoked', severity: 'warn', detail: { userId: req.user!.id } });
  clearCookie(res, SESSION_COOKIE);
  clearCookie(res, ORG_COOKIE);
  json(res, 200, { ok: true, message: 'All sessions revoked. Please sign in again.' });
}));


/* ---------------- Password reset (forgot password) ----------------
 * Anti-enumeration: /forgot-password always returns the same generic
 * response whether or not the account exists. The raw token exists only
 * in the emailed link; the database stores its SHA-256 hash. Delivery
 * uses the real SMTP adapter when configured — if SMTP is not configured
 * nothing is sent and the attempt is logged (never faked). */
const forgotSchema = z.object({ email: z.string().email() });
authRouter.post('/forgot-password', asyncHandler(async (req, res) => {
  const parsed = forgotSchema.safeParse(req.body);
  const generic = { ok: true, message: 'If an account exists for this email address, a password reset link has been sent.' };
  if (!parsed.success) { json(res, 200, generic); return; }
  const email = parsed.data.email.toLowerCase();
  const user = await getUserByEmail(email);
  if (!user) { json(res, 200, generic); return; }
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = Date.now() + Math.max(config.passwordResetExpiryHours, 1) * 60 * 60 * 1000;
  await createPasswordReset(user.id, email, tokenHash, expiresAt);
  const link = `${config.publicBaseUrl.replace(/\/$/, '')}/#reset=${token}`;
  const delivery = await sendEmailMessage({
    to: email,
    subject: 'ENJAZ FORCE — password reset / إعادة تعيين كلمة المرور',
    text: [
      'Hello,',
      'A password reset was requested for your ENJAZ FORCE account.',
      `Open this link within ${Math.max(config.passwordResetExpiryHours, 1)} hour(s) to choose a new password:`,
      link,
      'If you did not request this, ignore this email — your password is unchanged.',
      '',
      'مرحباً،',
      'تم طلب إعادة تعيين كلمة المرور لحسابك في ENJAZ FORCE.',
      'افتح هذا الرابط خلال ساعة واحدة لاختيار كلمة مرور جديدة:',
      link,
      'إذا لم تطلب ذلك، تجاهل هذا البريد — كلمة المرور لم تتغير.',
    ].join('\n'),
  });
  if (!delivery.delivered) {
    logger.warn('password reset email not delivered (SMTP not configured or failed)', { status: delivery.status });
  }
  recordSecurityEvent({ orgId: req.org?.id ?? null, type: 'password_reset_requested', severity: 'info', detail: { email, delivered: delivery.delivered } });
  json(res, 200, generic);
}));

const resetPwSchema = z.object({
  token: z.string().min(10),
  new_password: z.string().min(10).max(200).refine((v) => /[A-Za-z\u0600-\u06FF]/.test(v) && /\d/.test(v), 'Password must contain letters and at least one digit.'),
});
authRouter.post('/reset-password', asyncHandler(async (req, res) => {
  const parsed = resetPwSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Invalid reset data. The new password needs 10+ characters including a digit.');
  const tokenHash = crypto.createHash('sha256').update(parsed.data.token).digest('hex');
  const row = await getPasswordResetByHash(tokenHash);
  if (!row || row.used_at || row.expires_at < Date.now()) {
    throw badRequest('This reset link is invalid or has expired. Request a new one from the sign-in screen.');
  }
  const user = await getUserById(row.user_id);
  if (!user) throw badRequest('This reset link is invalid or has expired. Request a new one from the sign-in screen.');
  await setPasswordAndRevokeSessions(user.id, parsed.data.new_password);
  await markPasswordResetUsed(row.id);
  await invalidatePasswordResets(user.id);
  await resetLoginAttempts(user.email, clientIp(req));
  recordSecurityEvent({ orgId: req.org?.id ?? null, type: 'password_reset_completed', severity: 'warn', detail: { email: user.email } });
  json(res, 200, { ok: true, message: 'Your password has been updated and all previous sessions were revoked. Please sign in with your new password.' });
}));
