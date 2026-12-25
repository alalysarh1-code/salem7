import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { config, assertProductionConfig } from './core/config.js';
import { getDb, dbHealth, closeDb, setDbImpl } from './core/db.js';
import { logger } from './core/logger.js';
import { contextMiddleware } from './middleware/auth.js';
import { errorHandler, json } from './core/api.js';
import { securityHeaders, rateLimit, csrfOriginGuard } from './core/security.js';
import { seedPlatformData } from './core/seed.js';
import { startScheduler, stopScheduler } from './automation/engine.js';
import { isPostgresConfigured, postgresHealth, closePgPool, initPostgresRuntime } from './core/postgres.js';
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
  app.use(express.json({
    limit: '1mb',
    verify: (req, _res, buf) => { (req as unknown as { rawBody?: Buffer }).rawBody = Buffer.from(buf); },
  }));
  app.use(csrfOriginGuard);
  app.use(contextMiddleware);

  const healthPayload = () => ({
    status: 'ok',
    service: 'ENJAZ FORCE',
    aiProvider: config.ai.provider,
    whatsappConfigured: Boolean(config.whatsapp.accessToken),
    billingProvider: config.billing.provider,
    time: new Date().toISOString(),
  });
  // Liveness: process is up (no dependency checks).
  app.get('/api/health', (_req, res) => json(res, 200, healthPayload()));
  app.get('/healthz', (_req, res) => json(res, 200, healthPayload()));
  // Readiness: DB reachable + migrations applied (+ Postgres when configured).
  const readiness = async (_req: express.Request, res: express.Response) => {
    const db = await dbHealth();
    const pg = await postgresHealth();
    const ready = db.ok && (!pg.configured || pg.ok);
    json(res, ready ? 200 : 503, {
      status: ready ? 'ready' : 'not_ready',
      database: db.ok ? 'ok' : 'error',
      schemaVersion: db.schemaVersion,
      postgres: { configured: isPostgresConfigured(), ok: pg.ok },
      time: new Date().toISOString(),
    });
  };
  app.get('/api/ready', readiness);
  app.get('/readyz', readiness);

  // Rate limits: strict on auth, generous elsewhere. Limits are per-IP and
  // env-tunable (RATE_LIMIT_<SCOPE>_MAX requests/minute) so deployments
  // behind a trusted proxy/load balancer — where many users share few
  // egress IPs — can size them deliberately instead of hitting false 429s.
  const rlMax = (name: string, def: number) => {
    const v = Number(process.env[name]);
    return Number.isFinite(v) && v > 0 ? v : def;
  };
  app.use('/api/auth', rateLimit({ windowMs: 60_000, max: rlMax('RATE_LIMIT_AUTH_MAX', 20), keyPrefix: 'auth' }), authRouter);
  app.use('/api/orgs', rateLimit({ windowMs: 60_000, max: rlMax('RATE_LIMIT_ORGS_MAX', 120), keyPrefix: 'orgs' }), orgsRouter);
  app.use('/api/crm', rateLimit({ windowMs: 60_000, max: rlMax('RATE_LIMIT_CRM_MAX', 300), keyPrefix: 'crm' }), crmRouter);
  app.use('/api/store', storeRouter);
  app.use('/api/workforce', rateLimit({ windowMs: 60_000, max: rlMax('RATE_LIMIT_WORKFORCE_MAX', 300), keyPrefix: 'wf' }), workforceRouter);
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

export async function startServer() {
  assertProductionConfig();
  if (isPostgresConfigured()) {
    const pgImpl = await initPostgresRuntime();
    if (pgImpl) setDbImpl(pgImpl);
    logger.info('database runtime', { engine: pgImpl ? 'postgres' : 'sqlite' });
  }
  getDb();
  const seeded = await seedPlatformData();
  logger.info('platform catalog seeded', seeded);
  const app = createApp();
  startScheduler();
  const server = app.listen(config.port, config.host, () => {
    logger.info('ENJAZ FORCE listening', { url: `http://${config.host}:${config.port}`, env: config.nodeEnv, aiProvider: config.ai.provider });
  });

  // Graceful shutdown: drain HTTP, stop scheduler/jobs, checkpoint+close DBs.
  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('graceful shutdown started', { signal });
    const force = setTimeout(() => {
      logger.error('graceful shutdown timed out, forcing exit');
      process.exit(1);
    }, 10000);
    force.unref();
    server.close(async () => {
      try {
        stopScheduler();
        await closePgPool();
        await closeDb();
        logger.info('graceful shutdown complete');
        process.exit(0);
      } catch (e) {
        logger.error('error during shutdown', { error: e instanceof Error ? e.message : String(e) });
        process.exit(1);
      }
    });
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
  return server;
}

const isMain = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (isMain) { void startServer().catch((e) => { console.error(e); process.exit(1); }); }
