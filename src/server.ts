import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { config } from './core/config.js';
import { getDb } from './core/db.js';
import { logger } from './core/logger.js';
import { contextMiddleware } from './middleware/auth.js';
import { errorHandler, json } from './core/api.js';
import { securityHeaders, rateLimit } from './core/security.js';
import { seedPlatformData } from './core/seed.js';
import { startScheduler } from './automation/engine.js';
import { authRouter } from './routes/auth.js';
import { orgsRouter } from './routes/orgs.js';
import { crmRouter } from './routes/crm.js';
import { storeRouter } from './routes/store.js';
import { workforceRouter } from './routes/workforce.js';
import { automationRouter } from './routes/automationRoutes.js';
import { connectRouter, whatsappWebhookRouter } from './routes/connect.js';
import { billingRouter } from './routes/billing.js';
import { adminRouter } from './routes/admin.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(express.json({ limit: '1mb' }));
  app.use(contextMiddleware);

  app.get('/api/health', (_req, res) => {
    json(res, 200, {
      status: 'ok',
      service: 'ENJAZ FORCE',
      aiProvider: config.ai.provider,
      whatsappConfigured: Boolean(config.whatsapp.accessToken),
      billingProvider: config.billing.provider,
      time: new Date().toISOString(),
    });
  });

  // Rate limits: strict on auth, generous elsewhere.
  app.use('/api/auth', rateLimit({ windowMs: 60_000, max: 20, keyPrefix: 'auth' }), authRouter);
  app.use('/api/orgs', rateLimit({ windowMs: 60_000, max: 120, keyPrefix: 'orgs' }), orgsRouter);
  app.use('/api/crm', rateLimit({ windowMs: 60_000, max: 300, keyPrefix: 'crm' }), crmRouter);
  app.use('/api/store', storeRouter);
  app.use('/api/workforce', rateLimit({ windowMs: 60_000, max: 300, keyPrefix: 'wf' }), workforceRouter);
  app.use('/api/automation', automationRouter);
  app.use('/api/connect', connectRouter);
  app.use('/api/billing', billingRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/webhooks', whatsappWebhookRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'not_found', message: 'API route not found' } });
  });

  // Static SPA (public/)
  const publicDir = path.resolve(process.cwd(), 'public');
  if (fs.existsSync(publicDir)) {
    app.use(express.static(publicDir, { index: false, maxAge: '1h' }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(publicDir, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}

export function startServer() {
  getDb();
  const seeded = seedPlatformData();
  logger.info('platform catalog seeded', seeded);
  const app = createApp();
  startScheduler();
  const server = app.listen(config.port, config.host, () => {
    logger.info('ENJAZ FORCE listening', { url: `http://${config.host}:${config.port}`, env: config.nodeEnv, aiProvider: config.ai.provider });
  });
  return server;
}

const isMain = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (isMain) startServer();
