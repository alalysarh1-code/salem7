import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, setCookie, clearCookie, requireUser, json } from '../core/api.js';
import { badRequest, unauthorized, forbidden, conflict } from '../core/errors.js';
import { signSession } from '../core/auth.js';
import { config } from '../core/config.js';
import { createUser, getUserByEmail, checkPassword, setLocale } from '../models/users.js';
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

function issueSession(req: AppRequest, res: import('express').Response, user: { id: string; email: string; locale: string }) {
  const token = signSession({ sub: user.id, email: user.email });
  setCookie(res, SESSION_COOKIE, token, cookieOpts);
  if (isLocale(user.locale)) setCookie(res, LOCALE_COOKIE, user.locale, cookieOpts);
  void req;
}

function bootstrapOrgForUser(userId: string, orgName: string, locale?: string) {
  const org = createOrg({ name: orgName, locale: isLocale(locale) ? locale : 'en' });
  addMember(org.id, userId, 'owner');
  const starter = getPlanBySlug('starter');
  if (starter) {
    upsertSubscription(org.id, starter.id, 'trialing');
    recordBillingEvent(org.id, 'subscription_trial_started', 0, starter.currency, { plan: starter.slug });
  }
  return org;
}

const registerSchema = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(200),
  orgName: z.string().min(1).max(120).optional(),
  locale: z.enum(['en', 'ar']).optional(),
});

authRouter.post('/register', asyncHandler(async (req, res) => {
  if (!config.enableSignups) throw forbidden('Public signups are currently disabled.');
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Invalid registration data', parsed.error.issues);
  const { name, email, password, orgName, locale } = parsed.data;
  if (getUserByEmail(email)) throw conflict('An account with this email already exists. Try signing in.');
  const user = await createUser({ email, password, name, locale });
  let org: ReturnType<typeof bootstrapOrgForUser> | undefined;
  if (orgName) {
    org = bootstrapOrgForUser(user.id, orgName, locale);
    setCookie(res, ORG_COOKIE, org.id, cookieOpts);
  }
  issueSession(req, res, user);
  json(res, 201, { user: publicUser(user), org: org ?? null });
}));

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

authRouter.post('/login', asyncHandler(async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Invalid login data', parsed.error.issues);
  const user = getUserByEmail(parsed.data.email);
  if (!user || !(await checkPassword(user, parsed.data.password))) throw unauthorized('Invalid email or password.');
  issueSession(req, res, user);
  const orgs = listUserOrgs(user.id);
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
  const orgs = listUserOrgs(u.id);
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
  setLocale(req.user!.id, parsed.data.locale);
  setCookie(res, LOCALE_COOKIE, parsed.data.locale, cookieOpts);
  json(res, 200, { ok: true, locale: parsed.data.locale });
}));
