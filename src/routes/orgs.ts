import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, setCookie, requireUser, requireOrg, requireCap, json } from '../core/api.js';
import { badRequest, forbidden, notFound } from '../core/errors.js';
import { createOrg, addMember, listUserOrgs, listMembers, updateOrg, createInvitation, getInvitationByToken, markInvitationUsed, getMembership, countPendingInvitations } from '../models/orgs.js';
import { upsertSubscription, getPlanBySlug, recordBillingEvent, getOrgPlanLimits } from '../models/platform.js';
import { getUserByEmail } from '../models/users.js';
import { recordAudit } from '../models/audit.js';
import { isLocale } from '../core/i18n.js';
import { createApiToken, listApiTokens, revokeApiToken } from '../models/tokens.js';

export const orgsRouter = Router();
const ORG_COOKIE = 'enf_org';
const cookieOpts = { maxAge: 60 * 60 * 24 * 7 };

orgsRouter.get('/', requireUser, asyncHandler(async (req, res) => {
  json(res, 200, { items: await listUserOrgs(req.user!.id) });
}));

const createSchema = z.object({ name: z.string().min(1).max(120), locale: z.enum(['en', 'ar']).optional() });
orgsRouter.post('/', requireUser, asyncHandler(async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Organization name is required');
  const org = await createOrg({ name: parsed.data.name, locale: parsed.data.locale });
  await addMember(org.id, req.user!.id, 'owner');
  const starter = await getPlanBySlug('starter');
  if (starter) {
    await upsertSubscription(org.id, starter.id, 'trialing');
    await recordBillingEvent(org.id, 'subscription_trial_started', 0, starter.currency, { plan: starter.slug });
  }
  setCookie(res, ORG_COOKIE, org.id, cookieOpts);
  await recordAudit({ orgId: org.id, userId: req.user!.id, action: 'org.created', entity: 'organization', entityId: org.id });
  json(res, 201, { org: { ...org, role: 'owner' } });
}));

const switchSchema = z.object({ orgId: z.string().min(1) });
orgsRouter.post('/switch', requireUser, asyncHandler(async (req, res) => {
  const parsed = switchSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('orgId is required');
  const membership = await getMembership(parsed.data.orgId, req.user!.id);
  if (!membership) throw forbidden('You are not a member of that organization.');
  setCookie(res, ORG_COOKIE, parsed.data.orgId, cookieOpts);
  json(res, 200, { ok: true, orgId: parsed.data.orgId, role: membership.role });
}));

orgsRouter.get('/current', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { org: req.org, membership: req.membership });
}));

const updateSchema = z.object({ name: z.string().min(1).max(120).optional(), locale: z.enum(['en', 'ar']).optional() });
orgsRouter.patch('/current', requireUser, requireOrg, requireCap('admin_org'), asyncHandler(async (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Invalid organization update');
  await updateOrg(req.org!.id, { name: parsed.data.name, locale: parsed.data.locale });
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'org.updated', entity: 'organization', entityId: req.org!.id });
  json(res, 200, { ok: true });
}));

orgsRouter.get('/current/members', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { items: await listMembers(req.org!.id) });
}));

const inviteSchema = z.object({ email: z.string().email(), role: z.enum(['admin', 'manager', 'agent', 'member']) });
orgsRouter.post('/current/invite', requireUser, requireOrg, requireCap('manage_team'), asyncHandler(async (req, res) => {
  const parsed = inviteSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Valid email and role are required');
  // Plan enforcement: seats = current members + already-issued pending invitations.
  const { limits } = await getOrgPlanLimits(req.org!.id);
  const seatCap = typeof limits.seats === 'number' ? limits.seats : -1;
  if (seatCap > 0 && (await listMembers(req.org!.id)).length + await countPendingInvitations(req.org!.id) >= seatCap) {
    throw forbidden(`Plan limit reached: your subscription allows at most ${seatCap} seats (members + pending invitations). Upgrade from Billing to add more.`);
  }
  const { token, id } = await createInvitation(req.org!.id, parsed.data.email, parsed.data.role);
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'org.invited', entity: 'invitation', entityId: id, meta: { email: parsed.data.email, role: parsed.data.role } });
  json(res, 201, {
    invitation: { id, email: parsed.data.email, role: parsed.data.role },
    token,
    note: 'Share this invitation token with the invitee. In production it is delivered by email; the token is single-use and expires in 72 hours.',
  });
}));

const acceptSchema = z.object({ token: z.string().min(1) });
orgsRouter.post('/invitations/accept', requireUser, asyncHandler(async (req, res) => {
  const parsed = acceptSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Invitation token is required');
  const inv = await getInvitationByToken(parsed.data.token);
  if (!inv) throw notFound('Invitation not found');
  if (inv.used_at) throw badRequest('This invitation has already been used');
  if (inv.expires_at < Date.now()) throw badRequest('This invitation has expired. Ask an admin for a new one.');
  const user = req.user!;
  if (inv.email !== user.email.toLowerCase()) {
    throw forbidden('This invitation was issued for a different email address. Sign in with the invited account.');
  }
  const alreadyMember = await getMembership(inv.org_id, user.id);
  if (!alreadyMember) {
    const { limits } = await getOrgPlanLimits(inv.org_id);
    const seatCap = typeof limits.seats === 'number' ? limits.seats : -1;
    if (seatCap > 0 && (await listMembers(inv.org_id)).length >= seatCap) {
      throw forbidden(`Plan limit reached: this workspace already has ${seatCap} seats in use. Ask an admin to upgrade the plan.`);
    }
  }
  await addMember(inv.org_id, user.id, inv.role);
  await markInvitationUsed(parsed.data.token);
  setCookie(res, ORG_COOKIE, inv.org_id, cookieOpts);
  const existing = await getUserByEmail(user.email);
  void existing;
  json(res, 200, { ok: true, orgId: inv.org_id, role: inv.role });
}));

/* ---------------- Organization API tokens ----------------
 * Programmatic access for integrations/CI: Bearer enf_… with read/write
 * scopes. The plaintext secret is returned exactly once, at creation. */
const tokenSchema = z.object({
  name: z.string().min(1).max(120),
  scopes: z.array(z.enum(['read', 'write'])).min(1).max(2).optional(),
  expires_days: z.number().int().min(1).max(3650).optional(),
});
orgsRouter.get('/current/api-tokens', requireUser, requireOrg, requireCap('manage_team'), asyncHandler(async (req, res) => {
  json(res, 200, { items: await listApiTokens(req.org!.id) });
}));
orgsRouter.post('/current/api-tokens', requireUser, requireOrg, requireCap('manage_team'), asyncHandler(async (req, res) => {
  // API tokens must not mint other API tokens.
  if (req.apiToken) throw forbidden('API tokens cannot create other API tokens');
  const parsed = tokenSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('name is required; scopes must be a subset of ["read","write"]', parsed.error.issues);
  const { token, record } = await createApiToken(req.org!.id, {
    name: parsed.data.name,
    scopes: parsed.data.scopes,
    createdBy: req.user!.id,
    expiresInDays: parsed.data.expires_days ?? null,
  });
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'api_token.created', entity: 'api_tokens', entityId: record.id, meta: { name: record.name, scopes: record.scopes } });
  json(res, 201, { token, item: record });
}));
orgsRouter.delete('/current/api-tokens/:id', requireUser, requireOrg, requireCap('manage_team'), asyncHandler(async (req, res) => {
  if (!await revokeApiToken(req.org!.id, req.params.id)) throw notFound('API token not found');
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'api_token.revoked', entity: 'api_tokens', entityId: req.params.id });
  json(res, 200, { ok: true });
}));
