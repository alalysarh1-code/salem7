import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, requireUser, requireOrg, requireCap, json } from '../core/api.js';
import { badRequest, notFound } from '../core/errors.js';
import { listWorkflows, getWorkflow, createWorkflow, updateWorkflow, deleteWorkflow, listWorkflowRuns } from '../models/platform.js';
import { runWorkflow, cancelWorkflowRun } from '../automation/engine.js';
import { recordAudit } from '../models/audit.js';
import { jsonGet, jsonSet } from '../core/util.js';

export const automationRouter = Router();
const write = [requireUser, requireOrg, requireCap('manage_automation')] as const;

function present(w: Record<string, unknown>) {
  return { ...w, trigger: jsonGet(w.trigger, {}), steps: jsonGet(w.steps, []) };
}

automationRouter.get('/workflows', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { items: listWorkflows(req.org!.id).map((w) => present(w as unknown as Record<string, unknown>)) });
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
  const w = createWorkflow(req.org!.id, {
    name: parsed.data.name, description: parsed.data.description,
    trigger: parsed.data.trigger ?? {}, steps: parsed.data.steps ?? [], status: parsed.data.status ?? 'draft',
  });
  recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'workflow.created', entity: 'workflow', entityId: w.id });
  json(res, 201, { workflow: present(w as unknown as Record<string, unknown>) });
}));

automationRouter.get('/workflows/:id', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const w = getWorkflow(req.org!.id, req.params.id);
  if (!w) throw notFound('Workflow not found');
  json(res, 200, { workflow: present(w as unknown as Record<string, unknown>) });
}));

const patchSchema = wfSchema.partial();
automationRouter.patch('/workflows/:id', ...write, asyncHandler(async (req, res) => {
  const parsed = patchSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Invalid workflow update');
  const patch: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) patch.name = parsed.data.name;
  if (parsed.data.description !== undefined) patch.description = parsed.data.description;
  if (parsed.data.trigger !== undefined) patch.trigger = jsonSet(parsed.data.trigger);
  if (parsed.data.steps !== undefined) patch.steps = jsonSet(parsed.data.steps);
  if (parsed.data.status !== undefined) patch.status = parsed.data.status;
  const updated = updateWorkflow(req.org!.id, req.params.id, patch as never);
  if (!updated) throw notFound('Workflow not found');
  json(res, 200, { workflow: present(updated as unknown as Record<string, unknown>) });
}));

automationRouter.delete('/workflows/:id', ...write, asyncHandler(async (req, res) => {
  if (!deleteWorkflow(req.org!.id, req.params.id)) throw notFound('Workflow not found');
  json(res, 200, { ok: true });
}));

automationRouter.post('/workflows/:id/run', ...write, asyncHandler(async (req, res) => {
  const w = getWorkflow(req.org!.id, req.params.id);
  if (!w) throw notFound('Workflow not found');
  const triggerData = (req.body?.trigger_data as Record<string, unknown>) || {};
  const result = await runWorkflow(req.org!.id, w, { ...triggerData, manual: true });
  recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'workflow.run', entity: 'workflow', entityId: w.id, meta: { status: result.status } });
  json(res, 200, { runId: result.runId, status: result.status, log: result.log });
}));

automationRouter.get('/runs', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(String(req.query.limit || '50'), 10) || 50, 1), 200);
  json(res, 200, { items: listWorkflowRuns(req.org!.id, limit) });
}));

automationRouter.post('/runs/:id/cancel', ...write, asyncHandler(async (req, res) => {
  const result = cancelWorkflowRun(req.org!.id, req.params.id);
  if (!result.ok) {
    if (result.reason === 'not_found') throw notFound('Workflow run not found');
    throw badRequest('Only a running workflow run can be cancelled');
  }
  json(res, 200, { ok: true, cancelling: true });
}));
