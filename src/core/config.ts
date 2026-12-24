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
  ai: {
    provider: str('AI_PROVIDER', 'rules'),
    openaiApiKey: str('OPENAI_API_KEY'),
    openaiModel: str('OPENAI_MODEL', 'gpt-4o-mini'),
    openaiBaseUrl: str('OPENAI_BASE_URL', 'https://api.openai.com/v1'),
  },
  whatsapp: {
    phoneNumberId: str('WHATSAPP_PHONE_NUMBER_ID'),
    businessAccountId: str('WHATSAPP_BUSINESS_ACCOUNT_ID'),
    accessToken: str('WHATSAPP_ACCESS_TOKEN'),
    verifyToken: str('WHATSAPP_WEBHOOK_VERIFY_TOKEN', 'enjaz-webhook-verify'),
    apiVersion: str('WHATSAPP_API_VERSION', 'v19.0'),
  },
  email: { smtpHost: str('EMAIL_SMTP_HOST') },
  telegram: { botToken: str('TELEGRAM_BOT_TOKEN') },
  billing: {
    provider: str('BILLING_PROVIDER', 'manual'),
    defaultCurrency: str('DEFAULT_CURRENCY', 'USD'),
  },
  enableSignups: bool('ENABLE_SIGNUPS', true),
};

export type AppConfig = typeof config;
