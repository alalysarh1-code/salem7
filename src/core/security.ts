import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { getDb } from './db.js';
import { uid, now, jsonGet, jsonSet } from './util.js';
import { tooMany } from './errors.js';
import { config } from './config.js';

/* ---------------- Credential encryption at rest (AES-256-GCM) ----------------
 * Integration credentials are stored encrypted (`enc:v1:<iv>.<tag>.<cipher>`
 * base64url) so a database dump never exposes provider tokens. The key is
 * ENCRYPTION_KEY when set, otherwise derived from SESSION_SECRET (which
 * production already requires to be a strong random secret). Legacy
 * plaintext JSON values are still readable (fallback) and are re-encrypted
 * on the next write. */

const ENC_PREFIX = 'enc:v1:';

function encryptionKey(): Buffer {
  const material = config.encryptionKey || config.sessionSecret || 'enjaz-dev-fallback';
  return crypto.createHash('sha256').update(material).digest();
}

export function encryptSecretText(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ENC_PREFIX + [iv, tag, enc].map((b) => b.toString('base64url')).join('.');
}

export function decryptSecretText(stored: string): string {
  if (!stored.startsWith(ENC_PREFIX)) return stored;
  try {
    const [ivB, tagB, encB] = stored.slice(ENC_PREFIX.length).split('.');
    const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivB, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagB, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(encB, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

/** Encrypt a credentials object for storage; empty objects stay '{}'. */
export function encryptCredentialsJson(value: unknown): string {
  const obj = (value && typeof value === 'object' && !Array.isArray(value)) ? value as Record<string, unknown> : {};
  if (!Object.keys(obj).length) return '{}';
  return encryptSecretText(jsonSet(obj));
}

/** Read a stored credentials value back into an object (decrypting if needed). */
export function decryptCredentialsJson(stored: unknown): Record<string, unknown> {
  if (typeof stored !== 'string' || !stored) return {};
  if (stored.startsWith(ENC_PREFIX)) {
    const plain = decryptSecretText(stored);
    return plain ? jsonGet<Record<string, unknown>>(plain, {}) : {};
  }
  return jsonGet<Record<string, unknown>>(stored, {});
}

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

export function clientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  const first = Array.isArray(fwd) ? fwd[0] : fwd?.split(',')[0]?.trim();
  return first || req.socket.remoteAddress || 'unknown';
}

export function rateLimit(opts: { windowMs: number; max: number; keyPrefix?: string }) {
  const prefix = opts.keyPrefix ?? 'rl';
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = clientIp(req);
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
    void getDb()
      .prepare('INSERT INTO security_events (id, org_id, type, severity, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(uid('sec'), opts.orgId ?? null, opts.type, opts.severity ?? 'info', JSON.stringify(opts.detail ?? {}), now())
      .catch(() => undefined);
  } catch {
    /* never let security logging break the request path */
  }
}

export async function listSecurityEvents(limit = 100): Promise<Array<Record<string, unknown>>>{
  return await getDb()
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

/* ---------------- CSRF / cross-origin mutation guard ----------------
 * The API authenticates with an HttpOnly cookie. Browsers always send
 * Origin on cross-site POSTs, so for state-changing /api/* requests that
 * carry a session cookie we require Origin (when present) to match the
 * request Host. Non-browser clients (webhooks, API keys, tests without a
 * session cookie) are unaffected. Webhook endpoints are exempt. */
export function csrfOriginGuard(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return next();
  if (!req.path.startsWith('/api/')) return next();
  if (req.path.startsWith('/api/webhooks')) return next();
  const cookie = req.headers.cookie || '';
  if (!cookie.includes('enf_session=')) return next();
  const origin = req.headers.origin;
  if (!origin) return next(); // same-origin navigations/fetch omit cross checks; SameSite=Lax covers cookies
  let originHost = '';
  try { originHost = new URL(origin).host; } catch { /* malformed origin */ }
  const host = String(req.headers.host || '');
  if (!originHost || originHost !== host) {
    res.status(403).json({ error: { code: 'csrf_rejected', message: 'Cross-origin request rejected.' } });
    return;
  }
  next();
}

/* ---------------- SSRF guard for outbound provider URLs ----------------
 * Provider base URLs come from server env (operator-controlled), but we
 * still refuse obviously internal/link-local targets in production so a
 * misconfiguration cannot turn the LLM polish call into an internal probe. */
export function isSafeOutboundUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const h = u.hostname.toLowerCase();
    // Cloud metadata endpoints are blocked unconditionally, even when the
    // private-URL opt-in below is enabled for local development.
    if (h === 'metadata.google.internal' || h === '169.254.169.254') return false;
    if (config.allowPrivateOutboundUrls) return true;
    if (h === 'localhost' || h === '::1' || h.endsWith('.local') || h.endsWith('.internal')) return false;
    if (/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) return false;
    return true;
  } catch {
    return false;
  }
}
