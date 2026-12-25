import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';

dotenv.config();

function str(name: string, fallback = ''): string {
  return (process.env[name] ?? fallback).toString().trim();
}
function int(name: string, fallback: number): number {
  const v = process.env[name];
  if (v === undefined || v === '') return fallback;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
}
function bool(name: string, fallback = false): boolean {
  const v = process.env[name];
  if (v === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());
}

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

export const config = {
  port: int('PORT', 3000),
  host: str('HOST', '0.0.0.0'),
  nodeEnv: str('NODE_ENV', 'development'),
  publicBaseUrl: str('PUBLIC_BASE_URL', 'http://localhost:3000'),
  sessionSecret: str('SESSION_SECRET', 'dev-insecure-secret-change-me'),
  jwtIssuer: str('JWT_ISSUER', 'enjaz-force'),
  databasePath: path.resolve(process.cwd(), str('DATABASE_PATH', './data/enjaz.db')),
  documentsPath: path.resolve(process.cwd(), str('DOCUMENTS_PATH', './data/documents')),
  /* Postgres connection string (production target). Runtime currently uses
     SQLite locally; see src/core/postgres.ts + db/migrations/postgres/. */
  databaseUrl: str('DATABASE_URL'),
  workflowTimeoutMs: int('WORKFLOW_TIMEOUT_MS', 120000),
  approvalExpiryHours: int('APPROVAL_EXPIRY_HOURS', 48),
  passwordResetExpiryHours: int('PASSWORD_RESET_EXPIRY_HOURS', 1),
  ai: {
    provider: str('AI_PROVIDER', 'rules'),
    openaiApiKey: str('OPENAI_API_KEY'),
    openaiModel: str('OPENAI_MODEL', 'gpt-4o-mini'),
    openaiBaseUrl: str('OPENAI_BASE_URL', 'https://api.openai.com/v1'),
    embeddingModel: str('OPENAI_EMBEDDING_MODEL', 'text-embedding-3-small'),
  },
  slack: {
    botToken: str('SLACK_BOT_TOKEN'),
    signingSecret: str('SLACK_SIGNING_SECRET'),
    apiBaseUrl: str('SLACK_API_BASE_URL', 'https://slack.com/api'),
  },
  whatsapp: {
    phoneNumberId: str('WHATSAPP_PHONE_NUMBER_ID'),
    businessAccountId: str('WHATSAPP_BUSINESS_ACCOUNT_ID'),
    accessToken: str('WHATSAPP_ACCESS_TOKEN'),
    verifyToken: str('WHATSAPP_WEBHOOK_VERIFY_TOKEN', 'enjaz-webhook-verify'),
    apiVersion: str('WHATSAPP_API_VERSION', 'v19.0'),
    apiBaseUrl: str('WHATSAPP_API_BASE_URL', 'https://graph.facebook.com'),
  },
  email: { smtpHost: str('EMAIL_SMTP_HOST') },
  smtp: {
    host: str('SMTP_HOST', str('EMAIL_SMTP_HOST')),
    port: int('SMTP_PORT', 587),
    secure: bool('SMTP_SECURE', false),
    user: str('SMTP_USER'),
    pass: str('SMTP_PASS'),
    from: str('SMTP_FROM', 'ENJAZ FORCE <no-reply@enjaz.force>'),
  },
  telegram: {
    botToken: str('TELEGRAM_BOT_TOKEN'),
    apiBaseUrl: str('TELEGRAM_API_BASE_URL', 'https://api.telegram.org'),
  },
  /** At-rest encryption key for stored credentials (falls back to a hash of SESSION_SECRET). */
  encryptionKey: str('ENCRYPTION_KEY'),
  meta: {
    pageAccessToken: str('META_PAGE_ACCESS_TOKEN'),
    verifyToken: str('META_WEBHOOK_VERIFY_TOKEN'),
    apiVersion: str('META_API_VERSION', 'v19.0'),
    apiBaseUrl: str('META_API_BASE_URL', 'https://graph.facebook.com'),
  },
  billing: {
    provider: str('BILLING_PROVIDER', 'manual'),
    defaultCurrency: str('DEFAULT_CURRENCY', 'USD'),
    stripeSecretKey: str('STRIPE_SECRET_KEY'),
    stripeWebhookSecret: str('STRIPE_WEBHOOK_SECRET'),
    stripeApiBaseUrl: str('STRIPE_API_BASE_URL', 'https://api.stripe.com'),
  },
  enableSignups: bool('ENABLE_SIGNUPS', true),
  /** Explicit opt-in for local development/testing: allow outbound calls to
   * loopback/private hosts (e.g. a local OpenAI-compatible mock). Cloud
   * metadata endpoints stay blocked unconditionally. Never enable in
   * production. */
  allowPrivateOutboundUrls: bool('ALLOW_PRIVATE_OUTBOUND_URLS', false),
};

export type AppConfig = typeof config;

/* ---------------- Production configuration validation ----------------
 * Pure function (unit-testable). In production the server refuses to boot
 * with the insecure development defaults instead of silently running
 * with a known JWT secret. */
export interface ConfigProblem { field: string; message: string }

export function validateProductionConfig(cfg: typeof config): ConfigProblem[] {
  const problems: ConfigProblem[] = [];
  if (cfg.nodeEnv !== 'production') return problems;
  const weak = ['', 'dev-insecure-secret-change-me', 'change-me-to-a-long-random-string', 'secret', 'changeme'];
  if (weak.includes(cfg.sessionSecret) || cfg.sessionSecret.length < 32) {
    problems.push({ field: 'SESSION_SECRET', message: 'SESSION_SECRET must be a random value of at least 32 characters in production.' });
  }
  if (!cfg.publicBaseUrl.startsWith('https://')) {
    problems.push({ field: 'PUBLIC_BASE_URL', message: 'PUBLIC_BASE_URL must use https:// in production.' });
  }
  if (cfg.whatsapp.accessToken && !cfg.whatsapp.phoneNumberId) {
    problems.push({ field: 'WHATSAPP_PHONE_NUMBER_ID', message: 'WHATSAPP_ACCESS_TOKEN is set but WHATSAPP_PHONE_NUMBER_ID is missing.' });
  }
  if (cfg.billing.provider === 'stripe' && !cfg.billing.stripeSecretKey) {
    problems.push({ field: 'STRIPE_SECRET_KEY', message: 'BILLING_PROVIDER=stripe requires STRIPE_SECRET_KEY, or set BILLING_PROVIDER=manual.' });
  }
  if (cfg.ai.provider === 'openai' && !cfg.ai.openaiApiKey) {
    problems.push({ field: 'OPENAI_API_KEY', message: 'AI_PROVIDER=openai requires OPENAI_API_KEY, or set AI_PROVIDER=rules.' });
  }
  return problems;
}

export function assertProductionConfig(cfg: typeof config = config): void {
  const problems = validateProductionConfig(cfg);
  if (problems.length) {
    for (const p of problems) process.stderr.write(`[config] ${p.field}: ${p.message}\n`);
    throw new Error(`Invalid production configuration (${problems.length} problem(s)). Refusing to start.`);
  }
}
