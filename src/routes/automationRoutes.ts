import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, requireUser, requireOrg, requireCap, json } from '../core/api.js';
import { rateLimit } from '../core/security.js';
import { badRequest, notFound, forbidden } from '../core/errors.js';
import crypto from 'node:crypto';
import { getDb } from '../core/db.js';
import { listWorkflows, getWorkflow, createWorkflow, updateWorkflow, deleteWorkflow, listWorkflowRuns, listWorkflowVersions } from '../models/platform.js';
import { runWorkflow, cancelWorkflowRun, validateWorkflowGraph, type WorkflowStep } from '../automation/engine.js';
import { recordAudit } from '../models/audit.js';
import { jsonGet, jsonSet } from '../core/util.js';

export const automationRouter = Router();
const write = [requireUser, requireOrg, requireCap('manage_automation')] as const;

function present(w: Record<string, unknown>) {
  return { ...w, trigger: jsonGet(w.trigger, {}), steps: jsonGet(w.steps, []) };
}

automationRouter.get('/workflows', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { items: (await listWorkflows(req.org!.id)).map((w) => present(w as unknown as Record<string, unknown>)) });
}));

const wfSchema = z.object({
  name: z.string().min(1).max(160),
  description: z.string().max(1000).optional(),
  trigger: z.record(z.string(), z.unknown()).optional(),
  steps: z.array(z.record(z.string(), z.unknown())).optional(),
  status: z.enum(['draft', 'active', 'inactive']).optional(),
});
automationRouter.post('/workflows', ...write, asyncHandler(async (req, res) => {
  const parsed = wfSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Workflow name is required', parsed.error.issues);
  if (parsed.data.steps) {
    const graphErrors = validateWorkflowGraph(parsed.data.steps as unknown as WorkflowStep[]);
    if (graphErrors.length) throw badRequest('Invalid workflow graph', graphErrors);
  }
  const w = await createWorkflow(req.org!.id, {
    name: parsed.data.name, description: parsed.data.description,
    trigger: parsed.data.trigger ?? {}, steps: parsed.data.steps ?? [], status: parsed.data.status ?? 'draft',
  });
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'workflow.created', entity: 'workflow', entityId: w.id });
  json(res, 201, { workflow: await present(w as unknown as Record<string, unknown>) });
}));

automationRouter.get('/workflows/:id', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const w = await getWorkflow(req.org!.id, req.params.id);
  if (!w) throw notFound('Workflow not found');
  json(res, 200, { workflow: await present(w as unknown as Record<string, unknown>) });
}));

const patchSchema = wfSchema.partial();
automationRouter.patch('/workflows/:id', ...write, asyncHandler(async (req, res) => {
  const parsed = patchSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Invalid workflow update');
  if (parsed.data.steps) {
    const graphErrors = validateWorkflowGraph(parsed.data.steps as unknown as WorkflowStep[]);
    if (graphErrors.length) throw badRequest('Invalid workflow graph', graphErrors);
  }
  const patch: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) patch.name = parsed.data.name;
  if (parsed.data.description !== undefined) patch.description = parsed.data.description;
  if (parsed.data.trigger !== undefined) patch.trigger = jsonSet(parsed.data.trigger);
  if (parsed.data.steps !== undefined) patch.steps = jsonSet(parsed.data.steps);
  if (parsed.data.status !== undefined) patch.status = parsed.data.status;
  const updated = await updateWorkflow(req.org!.id, req.params.id, patch as never);
  if (!updated) throw notFound('Workflow not found');
  json(res, 200, { workflow: await present(updated as unknown as Record<string, unknown>) });
}));

automationRouter.delete('/workflows/:id', ...write, asyncHandler(async (req, res) => {
  if (!await deleteWorkflow(req.org!.id, req.params.id)) throw notFound('Workflow not found');
  json(res, 200, { ok: true });
}));

automationRouter.post('/workflows/:id/run', ...write, asyncHandler(async (req, res) => {
  const w = await getWorkflow(req.org!.id, req.params.id);
  if (!w) throw notFound('Workflow not found');
  const triggerData = (req.body?.trigger_data as Record<string, unknown>) || {};
  const idemKey = typeof req.body?.idempotency_key === 'string' ? req.body.idempotency_key : undefined;
  const result = await runWorkflow(req.org!.id, w, { ...triggerData, manual: true }, { idempotencyKey: idemKey });
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'workflow.run', entity: 'workflow', entityId: w.id, meta: { status: result.status } });
  json(res, 200, { runId: result.runId, status: result.status, log: result.log });
}));

automationRouter.get('/workflows/:id/versions', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const w = await getWorkflow(req.org!.id, req.params.id);
  if (!w) throw notFound('Workflow not found');
  json(res, 200, { items: await listWorkflowVersions(req.org!.id, w.id), current_version: w.version ?? 1 });
}));

/** External inbound webhook trigger. The caller must sign the raw body with
 * HMAC-SHA256 using the workflow's webhook_secret; the timestamp header is
 * checked for replay (5-minute window) and the delivery id is idempotent. */
automationRouter.use('/webhook', rateLimit({ windowMs: 60_000, max: 120, keyPrefix: 'wf-webhook' }));
automationRouter.post('/webhook/:workflowId', asyncHandler(async (req, res) => {
  const rawBody = (req as unknown as { rawBody?: Buffer }).rawBody;
  const secret = String(req.header('x-enjaz-webhook-secret') || process.env.WEBHOOK_SECRET || '');
  const signature = String(req.header('x-enjaz-signature') || req.header('x-signature') || '');
  const timestampHeader = String(req.header('x-enjaz-timestamp') || '');
  const deliveryHeader = String(req.header('x-enjaz-delivery-id') || '');
  const deliveryId: string | undefined = deliveryHeader || undefined;
  const workflow = await getWorkflowByIdPublic(req.params.workflowId);
  if (!workflow || workflow.status !== 'active') throw notFound('Webhook workflow not found or not active');
  const trigger = jsonGet<Record<string, unknown>>(workflow.trigger, {});
  if (trigger.type !== 'webhook') throw badRequest('Workflow trigger is not a webhook');
  const expectedSecret = String(trigger.webhook_secret || secret);
  if (!expectedSecret) throw badRequest('No webhook secret configured for this workflow');
  const ts = Number(timestampHeader);
  if (!timestampHeader || !Number.isFinite(ts) || Math.abs(Date.now() - ts) > 5 * 60 * 1000) {
    throw badRequest('Missing or stale x-enjaz-timestamp header (replay protection)');
  }
  const mac = crypto.createHmac('sha256', expectedSecret).update(rawBody ?? Buffer.alloc(0)).digest('hex');
  const provided = signature.startsWith('sha256=') ? signature.slice('sha256='.length) : signature;
  const ok = provided.length === mac.length && crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(mac));
  if (!ok) throw forbidden('Invalid webhook signature');
  const triggerData = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const result = await runWorkflow(workflow.org_id, workflow, { ...triggerData, webhook: true }, { idempotencyKey: deliveryId });
  await recordAudit({ orgId: workflow.org_id, userId: undefined, action: 'workflow.webhook', entity: 'workflow', entityId: workflow.id, meta: { status: result.status, deliveryId: deliveryId ?? '' } });
  json(res, 200, { runId: result.runId, status: result.status });
}));

type WorkflowWithOrg = ReturnType<typeof getWorkflow> & { org_id: string };
async function getWorkflowByIdPublic(id: string): Promise<WorkflowWithOrg | undefined>{
  const row = await getDb().prepare('SELECT * FROM workflows WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  return row as unknown as WorkflowWithOrg | undefined;
}

automationRouter.get('/runs', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(String(req.query.limit || '50'), 10) || 50, 1), 200);
  json(res, 200, { items: await listWorkflowRuns(req.org!.id, limit) });
}));

automationRouter.post('/runs/:id/cancel', ...write, asyncHandler(async (req, res) => {
  const result = await cancelWorkflowRun(req.org!.id, req.params.id);
  if (!result.ok) {
    if (result.reason === 'not_found') throw notFound('Workflow run not found');
    throw badRequest('Only a running workflow run can be cancelled');
  }
  json(res, 200, { ok: true, cancelling: true });
}));
