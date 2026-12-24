import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, requireUser, requireOrg, requireCap, json } from '../core/api.js';
import { badRequest, notFound, forbidden } from '../core/errors.js';
import {
  listInstalledAgents, getInstalledAgent, createInstalledAgent, updateInstalledAgent,
  listExecutions as listExecModel, listThreads, getThread, listMessages,
  listApprovals, resolveApproval, setMemory, getMemory, listMemory,
  createKnowledgeSource, listKnowledgeSources, getTemplateById,
} from '../models/agents.js';
import { runAgentMessage, executeApprovedTool } from '../ai/engine.js';
import { listTools } from '../ai/tools.js';
import { recordAudit } from '../models/audit.js';
import { jsonGet, jsonSet } from '../core/util.js';
import { presentAgent } from './store.js';

export const workforceRouter = Router();

const write = [requireUser, requireOrg, requireCap('manage_agents')] as const;

workforceRouter.get('/tools', requireUser, requireOrg, asyncHandler(async (_req, res) => {
  json(res, 200, { items: listTools() });
}));

workforceRouter.get('/agents', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const items = listInstalledAgents(req.org!.id).map((a) => {
    const p = presentAgent(a as unknown as Record<string, unknown>);
    const t = a.template_id ? getTemplateById(a.template_id) : undefined;
    return { ...p, template_slug: t?.slug ?? null, template_name: t?.name ?? null };
  });
  json(res, 200, { items });
}));

const createSchema = z.object({
  name: z.string().min(1).max(120),
  template_id: z.string().optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  permissions: z.array(z.string()).optional(),
  tool_overrides: z.array(z.string()).optional(),
  monthly_budget: z.number().min(0).optional(),
});
workforceRouter.post('/agents', ...write, asyncHandler(async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Agent name is required', parsed.error.issues);
  const d = parsed.data;
  const agent = createInstalledAgent(req.org!.id, {
    name: d.name,
    template_id: d.template_id ?? null,
    status: 'draft',
    config: jsonSet(d.config ?? {}),
    permissions: jsonSet(d.permissions ?? ['*']),
    tool_overrides: jsonSet(d.tool_overrides ?? []),
    monthly_budget: d.monthly_budget ?? 0,
    created_by: req.user!.id,
  });
  recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'agent.created', entity: 'installed_agent', entityId: agent.id });
  json(res, 201, { agent: presentAgent(agent as unknown as Record<string, unknown>) });
}));

workforceRouter.get('/agents/:id', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const agent = getInstalledAgent(req.org!.id, req.params.id);
  if (!agent) throw notFound('Digital employee not found');
  json(res, 200, { agent: presentAgent(agent as unknown as Record<string, unknown>) });
}));

const patchSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  permissions: z.array(z.string()).optional(),
  tool_overrides: z.array(z.string()).optional(),
  knowledge: z.array(z.unknown()).optional(),
  monthly_budget: z.number().min(0).optional(),
});
workforceRouter.patch('/agents/:id', ...write, asyncHandler(async (req, res) => {
  const parsed = patchSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Invalid agent update');
  const patch: Record<string, unknown> = {};
  const d = parsed.data;
  if (d.name !== undefined) patch.name = d.name;
  if (d.config !== undefined) patch.config = jsonSet(d.config);
  if (d.permissions !== undefined) patch.permissions = jsonSet(d.permissions);
  if (d.tool_overrides !== undefined) patch.tool_overrides = jsonSet(d.tool_overrides);
  if (d.knowledge !== undefined) patch.knowledge = jsonSet(d.knowledge);
  if (d.monthly_budget !== undefined) patch.monthly_budget = d.monthly_budget;
  const updated = updateInstalledAgent(req.org!.id, req.params.id, patch as never);
  if (!updated) throw notFound('Digital employee not found');
  recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'agent.updated', entity: 'installed_agent', entityId: req.params.id });
  json(res, 200, { agent: presentAgent(updated as unknown as Record<string, unknown>) });
}));

workforceRouter.post('/agents/:id/activate', ...write, asyncHandler(async (req, res) => {
  const agent = getInstalledAgent(req.org!.id, req.params.id);
  if (!agent) throw notFound('Digital employee not found');
  const updated = updateInstalledAgent(req.org!.id, req.params.id, { status: 'activated', activated_at: Date.now() } as never);
  recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'agent.activated', entity: 'installed_agent', entityId: req.params.id });
  json(res, 200, { agent: presentAgent(updated as unknown as Record<string, unknown>) });
}));

workforceRouter.post('/agents/:id/suspend', ...write, asyncHandler(async (req, res) => {
  const agent = getInstalledAgent(req.org!.id, req.params.id);
  if (!agent) throw notFound('Digital employee not found');
  const updated = updateInstalledAgent(req.org!.id, req.params.id, { status: 'suspended' } as never);
  recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'agent.suspended', entity: 'installed_agent', entityId: req.params.id });
  json(res, 200, { agent: presentAgent(updated as unknown as Record<string, unknown>) });
}));

const testSchema = z.object({ message: z.string().min(1), customer_identifier: z.string().optional() });
workforceRouter.post('/agents/:id/test', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const parsed = testSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('message is required');
  const result = await runAgentMessage({
    orgId: req.org!.id, agentId: req.params.id,
    customerIdentifier: parsed.data.customer_identifier || 'studio-test',
    channel: 'studio_test', text: parsed.data.message,
    locale: req.locale, actorUserId: req.user!.id, allowDraft: true,
  });
  json(res, result.ok ? 200 : 400, {
    ok: result.ok, status: result.status, intent: result.intent, confidence: result.confidence,
    reply: result.reply, executionId: result.executionId, threadId: result.threadId,
    toolsUsed: result.toolsUsed.map((t) => ({ tool: t.tool, ok: t.ok, error: t.error ?? null, pendingApproval: !!t.pendingApproval, data: t.data ?? null })),
    blockedReason: result.blockedReason ?? null,
  });
}));

workforceRouter.get('/executions', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const agentId = req.query.agent_id ? String(req.query.agent_id) : undefined;
  const limit = Math.min(Math.max(parseInt(String(req.query.limit || '50'), 10) || 50, 1), 200);
  json(res, 200, { items: listExecModel(req.org!.id, agentId, limit) });
}));

workforceRouter.get('/threads', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { items: listThreads(req.org!.id, 50) });
}));

workforceRouter.get('/threads/:id/messages', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const thread = getThread(req.org!.id, req.params.id);
  if (!thread) throw notFound('Conversation not found');
  json(res, 200, { thread, messages: listMessages(thread.id, req.org!.id, 100) });
}));

workforceRouter.get('/approvals', requireUser, requireOrg, requireCap('manage_agents'), asyncHandler(async (req, res) => {
  const status = req.query.status ? String(req.query.status) : undefined;
  json(res, 200, { items: listApprovals(req.org!.id, status) });
}));

const resolveSchema = z.object({ decision: z.enum(['approve', 'reject']) });
workforceRouter.post('/approvals/:id/resolve', requireUser, requireOrg, requireCap('manage_agents'), asyncHandler(async (req, res) => {
  const parsed = resolveSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest("decision must be 'approve' or 'reject'");
  const approvals = listApprovals(req.org!.id);
  const approval = approvals.find((a) => a.id === req.params.id) as Record<string, unknown> | undefined;
  if (!approval) throw notFound('Approval request not found');
  if (approval.status !== 'pending') throw badRequest('This approval has already been resolved');
  const newStatus = parsed.data.decision === 'approve' ? 'approved' : 'rejected';
  let toolResult: unknown = null;
  if (parsed.data.decision === 'approve') {
    const payload = jsonGet<Record<string, unknown>>(approval.payload, {});
    if (payload.tool && approval.agent_id) {
      toolResult = await executeApprovedTool({
        orgId: req.org!.id, agentId: String(approval.agent_id),
        tool: String(payload.tool), toolInput: (payload.input as Record<string, unknown>) || {},
        actorUserId: req.user!.id,
      });
    }
  }
  const resolved = resolveApproval(req.org!.id, req.params.id, newStatus, req.user!.id);
  recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: `approval.${newStatus}`, entity: 'agent_approval', entityId: req.params.id });
  json(res, 200, { approval: resolved, toolResult });
}));

/* Memory */
workforceRouter.get('/agents/:id/memory', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const agent = getInstalledAgent(req.org!.id, req.params.id);
  if (!agent) throw notFound('Digital employee not found');
  json(res, 200, { memory: listMemory(req.org!.id, req.params.id) });
}));
const memSchema = z.object({ key: z.string().min(1).max(120), value: z.unknown() });
workforceRouter.post('/agents/:id/memory', ...write, asyncHandler(async (req, res) => {
  const parsed = memSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('key and value are required');
  setMemory(req.org!.id, req.params.id, parsed.data.key, parsed.data.value);
  json(res, 200, { ok: true, value: getMemory(req.org!.id, req.params.id, parsed.data.key) });
}));

/* Knowledge sources */
workforceRouter.get('/knowledge', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const agentId = req.query.agent_id ? String(req.query.agent_id) : undefined;
  json(res, 200, { items: listKnowledgeSources(req.org!.id, agentId) });
}));
const kbSchema = z.object({
  agent_id: z.string().optional().nullable(),
  name: z.string().min(1).max(200),
  type: z.string().min(1).max(60),
  content: z.union([z.string(), z.record(z.string(), z.unknown())]).optional(),
});
workforceRouter.post('/knowledge', ...write, asyncHandler(async (req, res) => {
  const parsed = kbSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('name and type are required', parsed.error.issues);
  const content = typeof parsed.data.content === 'string' ? { text: parsed.data.content } : parsed.data.content ?? {};
  const created = createKnowledgeSource(req.org!.id, parsed.data.agent_id ?? null, parsed.data.name, parsed.data.type, content);
  recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'knowledge.created', entity: 'knowledge_source', entityId: String((created as Record<string, unknown>).id) });
  json(res, 201, { item: created });
}));

/* Publishing helper is in models; re-export guard for unused imports */
export { forbidden as _wfForbidden };
