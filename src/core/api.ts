import type { Request, Response, NextFunction } from 'express';
import { logger } from './logger.js';
import { HttpError, unauthorized, forbidden, badRequest, notFound, conflict } from './errors.js';
import { can, type AppAction } from './util.js';
import type { AppRequest } from './types.js';
import { config } from './config.js';

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

export function setCookie(res: Response, name: string, value: string, opts: { maxAge?: number; httpOnly?: boolean; sameSite?: 'lax' | 'strict' | 'none' } = {}): void {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', `SameSite=${opts.sameSite ?? 'lax'}`];
  if (config.nodeEnv === 'production') parts.push('Secure');
  if (opts.maxAge) parts.push(`Max-Age=${opts.maxAge}`);
  if (opts.httpOnly === false) parts.splice(parts.indexOf('HttpOnly'), 1);
  const prev = res.getHeader('Set-Cookie');
  const cookieValue = parts.join('; ');
  if (prev === undefined) res.setHeader('Set-Cookie', cookieValue);
  else if (Array.isArray(prev)) res.setHeader('Set-Cookie', [...prev, cookieValue]);
  else res.setHeader('Set-Cookie', [String(prev), cookieValue]);
}

export function clearCookie(res: Response, name: string): void {
  const secure = config.nodeEnv === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${name}=; Path=/; HttpOnly; Max-Age=0; SameSite=lax${secure}`);
}

export function json(res: Response, status: number, data: unknown): void {
  res.status(status).json(data);
}

export function asyncHandler(
  fn: (req: AppRequest, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req as AppRequest, res, next).catch(next);
  };
}

/** Require an authenticated user. Organization API tokens are scope-checked
 * here so every route inherits the rule: read-only tokens may only GET,
 * and API tokens never reach the platform-admin surface. */
export function requireUser(req: Request, res: Response, next: NextFunction): void {
  const r = req as AppRequest;
  if (!r.user) return next(unauthorized());
  if (r.apiToken) {
    const path = req.path || req.url || '';
    if (path.startsWith('/api/admin')) return next(forbidden('API tokens cannot access platform admin'));
    const mutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
    if (mutating && !r.apiToken.scopes.includes('write')) {
      return next(forbidden('This API token is read-only (missing "write" scope)'));
    }
  }
  next();
}

/** Require a resolved organization context (tenant isolation boundary). */
export function requireOrg(req: Request, res: Response, next: NextFunction): void {
  const r = req as AppRequest;
  if (!r.user) return next(unauthorized());
  if (!r.org || !r.membership) return next(forbidden('No active organization context'));
  next();
}

/** Require a specific capability for the current membership role. */
export function requireCap(action: AppAction) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const r = req as AppRequest;
    if (!r.user) return next(unauthorized());
    if (!r.membership) return next(forbidden('No active organization context'));
    if (!can(r.membership.role, action)) return next(forbidden());
    next();
  };
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    return;
  }
  const e = err as { status?: number; message?: string };
  const status = e?.status ?? 500;
  const message = status >= 500 ? 'Internal server error' : e?.message ?? 'Error';
  if (status >= 500) logger.error('unhandled api error', { status, message: e?.message, stack: err instanceof Error ? err.stack : undefined });
  res.status(status).json({ error: { code: 'error', message } });
}

export { HttpError, unauthorized, forbidden, notFound, badRequest, conflict };
