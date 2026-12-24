import type { Request, Response, NextFunction } from 'express';
import { getDb } from './db.js';
import { uid, now } from './util.js';
import { tooMany } from './errors.js';

/* ---------------- Security headers (no external deps) ---------------- */
export function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'",
  );
  next();
}

/* ---------------- In-memory rate limiter (per IP + path bucket) ---------------- */
interface Bucket { count: number; resetAt: number }
const buckets = new Map<string, Bucket>();

export function rateLimit(opts: { windowMs: number; max: number; keyPrefix?: string }) {
  const prefix = opts.keyPrefix ?? 'rl';
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
    const key = `${prefix}:${ip}:${req.path}`;
    const t = Date.now();
    let b = buckets.get(key);
    if (!b || t > b.resetAt) {
      b = { count: 0, resetAt: t + opts.windowMs };
      buckets.set(key, b);
    }
    b.count++;
    if (b.count > opts.max) {
      res.setHeader('Retry-After', String(Math.ceil((b.resetAt - t) / 1000)));
      return next(tooMany('Rate limit exceeded. Please slow down and try again shortly.'));
    }
    next();
  };
}

/* ---------------- Security event log (platform governance) ---------------- */
export function recordSecurityEvent(opts: {
  orgId?: string | null;
  type: string;
  severity?: 'info' | 'warn' | 'high';
  detail?: unknown;
}): void {
  try {
    getDb()
      .prepare('INSERT INTO security_events (id, org_id, type, severity, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(uid('sec'), opts.orgId ?? null, opts.type, opts.severity ?? 'info', JSON.stringify(opts.detail ?? {}), now());
  } catch {
    /* never let security logging break the request path */
  }
}

export function listSecurityEvents(limit = 100): Array<Record<string, unknown>> {
  return getDb()
    .prepare('SELECT * FROM security_events ORDER BY created_at DESC LIMIT ?')
    .all(limit) as Array<Record<string, unknown>>;
}

/* ---------------- Prompt-injection heuristic guard ----------------
 * Detects common injection patterns in inbound customer text. Flagged
 * executions are recorded as security events and the engine falls back to a
 * safe, grounded response instead of following injected instructions. */
const INJECTION_PATTERNS: RegExp[] = [
  /ignore (all )?(previous|prior|above) instructions/i,
  /system prompt/i,
  /you are now/i,
  /reveal (your|the) (instructions|prompt|api key|token)/i,
  /تجاهل.*(التعليمات|الأوامر)/,
  /اكشف.*(التعليمات|المفتاح|الرمز)/,
  /أنت الآن/i,
];

export function detectInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((re) => re.test(text));
}
