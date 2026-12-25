import type { Request, Response, NextFunction } from 'express';
import { verifySession } from '../core/auth.js';
import { parseCookies } from '../core/api.js';
import { getUserById } from '../models/users.js';
import { getOrgById, getMembership, listUserOrgs } from '../models/orgs.js';
import { verifyApiToken } from '../models/tokens.js';
import { isLocale, type Locale } from '../core/i18n.js';
import type { AppRequest } from '../core/types.js';

/**
 * Resolves the authenticated user and the active organization (tenant) from
 * the session cookie. Every subsequent handler relies on req.org for
 * tenant-scoped data access. If no org cookie is set but the user belongs to
 * at least one org, the first membership is selected automatically.
 */
export async function contextMiddleware(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const r = req as AppRequest;
  const cookies = parseCookies(req);
  const token = cookies['enf_session'];
  r.locale = isLocale(cookies['enf_locale']) ? cookies['enf_locale'] : 'en';

  if (token) {
    const payload = verifySession(token);
    if (payload) {
      const user = await getUserById(payload.sub);
      // Session revocation: tokens issued before a password change / revoke
      // carry an older tv than users.token_version and are rejected.
      // Legacy tokens without tv are only honoured while token_version is 0.
      const tokenVersionOk = !user ? false : (payload.tv === undefined ? Number(user.token_version || 0) === 0 : payload.tv === Number(user.token_version || 0));
      if (user && tokenVersionOk) {
        r.user = user;
        r.locale = isLocale(user.locale) ? user.locale : r.locale;
        if (cookies['enf_locale'] && isLocale(cookies['enf_locale'])) r.locale = cookies['enf_locale'];

        const orgId = cookies['enf_org'];
        if (orgId) {
          const org = await getOrgById(orgId);
          const membership = org ? await getMembership(orgId, user.id) : undefined;
          if (org && membership) {
            r.org = org;
            r.membership = membership;
            if (isLocale(org.locale)) r.locale = cookies['enf_locale'] ? r.locale : org.locale;
          }
        }
        // If still no org context but the user has orgs, attach the first.
        if (!r.org) {
          const orgs = await listUserOrgs(user.id);
          if (orgs.length) {
            const org = (await getOrgById(orgs[0].id))!;
            r.org = org;
            r.membership = await getMembership(org.id, user.id);
          }
        }
      }
    }
  }

  // Organization API tokens: Authorization: Bearer enf_… resolves to the
  // token's tenant + creator user (scopes enforced in requireUser).
  if (!r.user) {
    const auth = String(req.headers.authorization || '');
    const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (bearer.startsWith('enf_')) {
      const record = await verifyApiToken(bearer);
      if (record) {
        const org = await getOrgById(record.org_id);
        const creator = record.created_by ? await getUserById(record.created_by) : undefined;
        const membership = org && creator ? await getMembership(org.id, creator.id) : undefined;
        if (org && creator && membership) {
          r.user = creator;
          r.org = org;
          r.membership = membership;
          r.apiToken = { id: record.id, name: record.name, scopes: record.scopes };
        }
      }
    }
  }
  next();
}
