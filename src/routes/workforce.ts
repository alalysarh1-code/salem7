import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, requireUser, requireOrg, requireCap, json } from '../core/api.js';
import { badRequest, notFound, forbidden } from '../core/errors.js';
import {
  listInstalledAgents, getInstalledAgent, createInstalledAgent, updateInstalledAgent,
  listExecutions as listExecModel, listThreads, getThread, listMessages, updateThread,
  addThreadNote, listThreadNotes,
  listApprovals, resolveApproval, setMemory, getMemory, listMemory,
  createKnowledgeSource, listKnowledgeSources, getTemplateById,
  searchKnowledgeSources, deleteKnowledgeSource, workforceStats,
  setKnowledgeEmbedding, knowledgeSourceText, listAgentVersions,
} from '../models/agents.js';
import { embedText, embeddingsConfigured } from '../ai/provider.js';
import crypto from 'node:crypto';
import { runAgentMessage, executeApprovedTool, runAgentTask } from '../ai/engine.js';
import { resumeWorkflowRun } from '../automation/engine.js';
import { listTools } from '../ai/tools.js';
import { recordAudit } from '../models/audit.js';
import { jsonGet, jsonSet } from '../core/util.js';
import { presentAgent } from './store.js';

export const workforceRouter = Router();

const write = [requireUser, requireOrg, requireCap('manage_agents')] as const;

workforceRouter.get('/tools', requireUser, requireOrg, asyncHandler(async (_req, res) => {
  json(res, 200, { items: listTools() });
}));

/** Per-employee performance from real execution records (success rate, cost, latency). */
workforceRouter.get('/stats', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const items = (await workforceStats(req.org!.id)).map((r) => {
    const executions = Number(r.executions || 0);
    const successes = Number(r.successes || 0);
    return { ...r, success_rate: executions > 0 ? Math.round((successes / executions) * 1000) / 10 : null };
  });
  json(res, 200, { items });
}));

workforceRouter.get('/agents', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const kindParam = String(req.query.kind || '');
  const kind = kindParam === 'ai_agent' || kindParam === 'digital_employee' ? kindParam : undefined;
  const items = await Promise.all((await listInstalledAgents(req.org!.id, kind)).map(async (a) => {
    const p = presentAgent(a as unknown as Record<string, unknown>);
    const t = a.template_id ? await getTemplateById(a.template_id) : undefined;
    return { ...p, template_slug: t?.slug ?? null, template_name: t?.name ?? null };
  }));
  json(res, 200, { items });
}));

const createSchema = z.object({
  name: z.string().min(1).max(120),
  template_id: z.string().optional(),
  kind: z.enum(['ai_agent', 'digital_employee']).optional(),
  crm_connected: z.union([z.literal(0), z.literal(1), z.boolean()]).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  permissions: z.array(z.string()).optional(),
  tool_overrides: z.array(z.string()).optional(),
  monthly_budget: z.number().min(0).optional(),
});
workforceRouter.post('/agents', ...write, asyncHandler(async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Agent name is required', parsed.error.issues);
  const d = parsed.data;
  const agent = await createInstalledAgent(req.org!.id, {
    name: d.name,
    template_id: d.template_id ?? null,
    kind: d.kind ?? 'digital_employee',
    crm_connected: d.crm_connected === undefined ? 1 : (d.crm_connected === true || d.crm_connected === 1 ? 1 : 0),
    status: 'draft',
    config: jsonSet(d.config ?? {}),
    permissions: jsonSet(d.permissions ?? ['*']),
    tool_overrides: jsonSet(d.tool_overrides ?? []),
    monthly_budget: d.monthly_budget ?? 0,
    created_by: req.user!.id,
  });
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'agent.created', entity: 'installed_agent', entityId: agent.id });
  json(res, 201, { agent: presentAgent(agent as unknown as Record<string, unknown>) });
}));

workforceRouter.get('/agents/:id', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const agent = await getInstalledAgent(req.org!.id, req.params.id);
  if (!agent) throw notFound('Digital employee not found');
  json(res, 200, { agent: presentAgent(agent as unknown as Record<string, unknown>) });
}));

const patchSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  kind: z.enum(['ai_agent', 'digital_employee']).optional(),
  crm_connected: z.union([z.literal(0), z.literal(1), z.boolean()]).optional(),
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
  if (d.kind !== undefined) patch.kind = d.kind;
  if (d.crm_connected !== undefined) patch.crm_connected = (d.crm_connected === true || d.crm_connected === 1) ? 1 : 0;
  if (d.config !== undefined) patch.config = jsonSet(d.config);
  if (d.permissions !== undefined) patch.permissions = jsonSet(d.permissions);
  if (d.tool_overrides !== undefined) patch.tool_overrides = jsonSet(d.tool_overrides);
  if (d.knowledge !== undefined) patch.knowledge = jsonSet(d.knowledge);
  if (d.monthly_budget !== undefined) patch.monthly_budget = d.monthly_budget;
  const updated = await updateInstalledAgent(req.org!.id, req.params.id, patch as never);
  if (!updated) throw notFound('Digital employee not found');
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'agent.updated', entity: 'installed_agent', entityId: req.params.id });
  json(res, 200, { agent: presentAgent(updated as unknown as Record<string, unknown>) });
}));

workforceRouter.post('/agents/:id/activate', ...write, asyncHandler(async (req, res) => {
  const agent = await getInstalledAgent(req.org!.id, req.params.id);
  if (!agent) throw notFound('Digital employee not found');
  const updated = await updateInstalledAgent(req.org!.id, req.params.id, { status: 'activated', activated_at: Date.now() } as never);
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'agent.activated', entity: 'installed_agent', entityId: req.params.id });
  json(res, 200, { agent: presentAgent(updated as unknown as Record<string, unknown>) });
}));

workforceRouter.post('/agents/:id/pause', ...write, asyncHandler(async (req, res) => {
  const agent = await getInstalledAgent(req.org!.id, req.params.id);
  if (!agent) throw notFound('Digital employee not found');
  const updated = await updateInstalledAgent(req.org!.id, req.params.id, { status: 'paused' } as never);
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'agent.paused', entity: 'installed_agent', entityId: req.params.id });
  json(res, 200, { agent: presentAgent(updated as unknown as Record<string, unknown>) });
}));

workforceRouter.post('/agents/:id/resume', ...write, asyncHandler(async (req, res) => {
  const agent = await getInstalledAgent(req.org!.id, req.params.id);
  if (!agent) throw notFound('Digital employee not found');
  const updated = await updateInstalledAgent(req.org!.id, req.params.id, { status: 'activated', activated_at: Date.now() } as never);
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'agent.resumed', entity: 'installed_agent', entityId: req.params.id });
  json(res, 200, { agent: presentAgent(updated as unknown as Record<string, unknown>) });
}));

workforceRouter.post('/agents/:id/suspend', ...write, asyncHandler(async (req, res) => {
  const agent = await getInstalledAgent(req.org!.id, req.params.id);
  if (!agent) throw notFound('Digital employee not found');
  const updated = await updateInstalledAgent(req.org!.id, req.params.id, { status: 'suspended' } as never);
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'agent.suspended', entity: 'installed_agent', entityId: req.params.id });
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
  json(res, 200, { items: await listExecModel(req.org!.id, agentId, limit) });
}));

workforceRouter.get('/threads', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { items: await listThreads(req.org!.id, 50) });
}));

workforceRouter.get('/threads/:id/messages', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const thread = await getThread(req.org!.id, req.params.id);
  if (!thread) throw notFound('Conversation not found');
  json(res, 200, { thread, messages: await listMessages(thread.id, req.org!.id, 100) });
}));

const THREAD_STATUSES = new Set(['open', 'pending', 'resolved', 'closed']);
const THREAD_PRIORITIES = new Set(['low', 'normal', 'high', 'urgent']);
workforceRouter.patch('/threads/:id', ...write, asyncHandler(async (req, res) => {
  const thread = await getThread(req.org!.id, req.params.id);
  if (!thread) throw notFound('Conversation not found');
  const body = (req.body ?? {}) as Record<string, unknown>;
  const patch: { assigned_member_id?: string | null; status?: string; priority?: string } = {};
  if ('assigned_member_id' in body) patch.assigned_member_id = body.assigned_member_id ? String(body.assigned_member_id) : null;
  if (body.status !== undefined) {
    if (!THREAD_STATUSES.has(String(body.status))) throw badRequest('status must be one of open|pending|resolved|closed');
    patch.status = String(body.status);
  }
  if (body.priority !== undefined) {
    if (!THREAD_PRIORITIES.has(String(body.priority))) throw badRequest('priority must be one of low|normal|high|urgent');
    patch.priority = String(body.priority);
  }
  const updated = await updateThread(req.org!.id, req.params.id, patch);
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'thread.updated', entity: 'agent_thread', entityId: req.params.id, meta: patch as Record<string, unknown> });
  json(res, 200, { item: updated });
}));

workforceRouter.get('/threads/:id/notes', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const thread = await getThread(req.org!.id, req.params.id);
  if (!thread) throw notFound('Conversation not found');
  json(res, 200, { items: await listThreadNotes(req.org!.id, req.params.id) });
}));

workforceRouter.post('/threads/:id/notes', ...write, asyncHandler(async (req, res) => {
  const thread = await getThread(req.org!.id, req.params.id);
  if (!thread) throw notFound('Conversation not found');
  const body = String((req.body as Record<string, unknown>)?.body || '').trim();
  if (!body) throw badRequest('Note body is required');
  const note = await addThreadNote(req.org!.id, req.params.id, req.user!.id, body.slice(0, 5000));
  json(res, 201, { item: note });
}));

/** Best-effort semantic indexing: embed the source text when an embeddings
 * provider is configured. Never fails the request — keyword search remains. */
async function indexKnowledgeEmbedding(orgId: string, row: Record<string, unknown>): Promise<void> {
  if (!embeddingsConfigured()) return;
  try {
    const emb = await embedText(knowledgeSourceText(row));
    if (emb) await setKnowledgeEmbedding(orgId, String(row.id), emb);
  } catch { /* keyword fallback stays authoritative */ }
}

workforceRouter.get('/approvals', requireUser, requireOrg, requireCap('manage_agents'), asyncHandler(async (req, res) => {
  const status = req.query.status ? String(req.query.status) : undefined;
  json(res, 200, { items: await listApprovals(req.org!.id, status) });
}));

const resolveSchema = z.object({ decision: z.enum(['approve', 'reject']) });
workforceRouter.post('/approvals/:id/resolve', requireUser, requireOrg, requireCap('manage_agents'), asyncHandler(async (req, res) => {
  const parsed = resolveSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest("decision must be 'approve' or 'reject'");
  const approvals = await listApprovals(req.org!.id);
  const approval = approvals.find((a) => a.id === req.params.id) as Record<string, unknown> | undefined;
  if (!approval) throw notFound('Approval request not found');
  if (approval.status === 'expired' || (approval.expires_at && Number(approval.expires_at) < Date.now())) {
    if (approval.status === 'pending') await resolveApproval(req.org!.id, req.params.id, 'expired', req.user!.id);
    throw badRequest('This approval request has expired. Ask the employee to retry the action.');
  }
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
  const resolved = await resolveApproval(req.org!.id, req.params.id, newStatus, req.user!.id);
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: `approval.${newStatus}`, entity: 'agent_approval', entityId: req.params.id });
  // Workflow approval steps pause their run; a human decision resumes it.
  let workflowResume: unknown = null;
  if (approval.type === 'workflow') {
    const payload = jsonGet<Record<string, unknown>>(approval.payload, {});
    if (payload.workflow_run_id) {
      workflowResume = await resumeWorkflowRun(req.org!.id, String(payload.workflow_run_id), parsed.data.decision === 'approve').catch((e) => ({ ok: false, reason: e instanceof Error ? e.message : String(e) }));
    }
  }
  json(res, 200, { approval: resolved, toolResult, workflowResume });
}));

/* Memory */
workforceRouter.get('/agents/:id/memory', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const agent = await getInstalledAgent(req.org!.id, req.params.id);
  if (!agent) throw notFound('Digital employee not found');
  json(res, 200, { memory: await listMemory(req.org!.id, req.params.id) });
}));
const memSchema = z.object({ key: z.string().min(1).max(120), value: z.unknown() });
workforceRouter.post('/agents/:id/memory', ...write, asyncHandler(async (req, res) => {
  const parsed = memSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('key and value are required');
  await setMemory(req.org!.id, req.params.id, parsed.data.key, parsed.data.value);
  json(res, 200, { ok: true, value: await getMemory(req.org!.id, req.params.id, parsed.data.key) });
}));

/* Knowledge sources */
function presentKnowledge(row: Record<string, unknown>) {
  const content = jsonGet<Record<string, unknown>>(row.content, {});
  const text = typeof content.text === 'string' ? content.text : '';
  return {
    id: row.id, org_id: row.org_id, agent_id: row.agent_id, name: row.name, type: row.type,
    filename: content.filename ?? null, mime: content.mime ?? null, size: content.size ?? null,
    sha256: content.sha256 ?? null, chars: text.length,
    excerpt: text.slice(0, 240),
    created_at: row.created_at, updated_at: row.updated_at,
  };
}

workforceRouter.get('/knowledge', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const agentId = req.query.agent_id ? String(req.query.agent_id) : undefined;
  json(res, 200, { items: (await listKnowledgeSources(req.org!.id, agentId)).map(presentKnowledge) });
}));

workforceRouter.get('/knowledge/search', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const q = String(req.query.q || '');
  if (!q.trim()) throw badRequest('Query parameter q is required');
  const agentId = req.query.agent_id ? String(req.query.agent_id) : undefined;
  json(res, 200, { query: q, hits: await searchKnowledgeSources(req.org!.id, agentId, q, 10) });
}));

workforceRouter.delete('/knowledge/:id', ...write, asyncHandler(async (req, res) => {
  if (!await deleteKnowledgeSource(req.org!.id, req.params.id)) throw notFound('Knowledge source not found in this workspace');
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'knowledge.deleted', entity: 'knowledge_source', entityId: req.params.id });
  json(res, 200, { ok: true });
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
  if (typeof content.text === 'string' && content.text.length > 200000) throw badRequest('Knowledge content exceeds 200,000 characters. Split it into multiple sources or use the upload endpoint.');
  const created = await createKnowledgeSource(req.org!.id, parsed.data.agent_id ?? null, parsed.data.name, parsed.data.type, content);
  await indexKnowledgeEmbedding(req.org!.id, created as Record<string, unknown>);
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'knowledge.created', entity: 'knowledge_source', entityId: String((created as Record<string, unknown>).id) });
  json(res, 201, { item: presentKnowledge(created as Record<string, unknown>) });
}));

/* Safe document upload: base64 JSON payload (no multipart dependency),
 * strict extension/mime allowlist, 512KB cap, binary rejection, SHA-256. */
const uploadSchema = z.object({
  agent_id: z.string().optional().nullable(),
  name: z.string().min(1).max(200).optional(),
  filename: z.string().min(1).max(200),
  mime: z.string().max(120).optional(),
  content_base64: z.string().min(1),
});
const UPLOAD_EXTENSIONS = new Set(['.txt', '.md', '.json', '.csv', '.log']);
const UPLOAD_MIMES = new Set(['', 'text/plain', 'text/markdown', 'text/x-markdown', 'application/json', 'text/csv', 'text/x-log']);
workforceRouter.post('/knowledge/upload', ...write, asyncHandler(async (req, res) => {
  const parsed = uploadSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('filename and content_base64 are required', parsed.error.issues);
  const filename = parsed.data.filename;
  const ext = filename.slice(filename.lastIndexOf('.')).toLowerCase();
  if (!UPLOAD_EXTENSIONS.has(ext)) throw badRequest(`Unsupported file type '${ext}'. Allowed: .txt .md .json .csv .log`);
  const mime = (parsed.data.mime || '').toLowerCase();
  if (!UPLOAD_MIMES.has(mime) && !mime.startsWith('text/')) throw badRequest(`Unsupported MIME type '${mime}'.`);
  const b64 = parsed.data.content_base64.replace(/\s/g, '');
  if (!/^[A-Za-z0-9+/=]+$/.test(b64)) throw badRequest('content_base64 is not valid base64.');
  const buffer = Buffer.from(b64, 'base64');
  if (buffer.length > 512 * 1024) throw badRequest('File exceeds the 512KB upload limit.');
  if (buffer.includes(0)) throw badRequest('Binary content is not accepted; upload a text document.');
  const text = buffer.toString('utf8');
  if (!text.trim()) throw badRequest('Document is empty after text extraction.');
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const created = await createKnowledgeSource(req.org!.id, parsed.data.agent_id ?? null, parsed.data.name || filename, 'document', {
    text: text.slice(0, 400000), filename, mime: mime || 'text/plain', size: buffer.length, sha256, encoding: 'base64-upload',
  });
  await indexKnowledgeEmbedding(req.org!.id, created as Record<string, unknown>);
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'knowledge.uploaded', entity: 'knowledge_source', entityId: String((created as Record<string, unknown>).id), meta: { filename, size: buffer.length, sha256: sha256.slice(0, 16) } });
  json(res, 201, { item: presentKnowledge(created as Record<string, unknown>) });
}));

/* ---------------- AI Agent internal tasks, evaluation, versions ---------------- */

workforceRouter.post('/agents/:id/task', ...write, asyncHandler(async (req, res) => {
  const agent = await getInstalledAgent(req.org!.id, req.params.id);
  if (!agent) throw notFound('Agent not found');
  const objective = String((req.body as Record<string, unknown>)?.objective || '').trim();
  if (!objective) throw badRequest('objective is required');
  const result = await runAgentTask({
    orgId: req.org!.id, agentId: agent.id, objective,
    actorUserId: req.user!.id, locale: req.locale,
  });
  json(res, result.ok ? 200 : 400, {
    status: result.status, summary: result.summary, executionId: result.executionId,
    steps: result.steps.map((s) => ({ tool: s.tool, ok: s.ok, pendingApproval: !!s.pendingApproval, error: s.error ?? null, data: s.data ?? null })),
    blockedReason: result.blockedReason ?? null,
  });
}));

const evaluateSchema = z.object({
  cases: z.array(z.object({
    input: z.string().min(1),
    expect_intent: z.string().optional(),
    expect_tool: z.string().optional(),
  })).min(1).max(20),
});
workforceRouter.post('/agents/:id/evaluate', ...write, asyncHandler(async (req, res) => {
  const agent = await getInstalledAgent(req.org!.id, req.params.id);
  if (!agent) throw notFound('Agent not found');
  const parsed = evaluateSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('cases[] with input text is required', parsed.error.issues);
  const results = [];
  for (const c of parsed.data.cases) {
    const run = await runAgentMessage({
      orgId: req.org!.id, agentId: agent.id,
      customerIdentifier: `eval-${Date.now()}`,
      channel: 'evaluation', text: c.input, locale: req.locale, allowDraft: true,
    });
    const tools = run.toolsUsed.map((t) => t.tool);
    let pass = true;
    const notes: string[] = [];
    if (c.expect_intent && run.intent !== c.expect_intent) { pass = false; notes.push(`intent=${run.intent}`); }
    if (c.expect_tool && !tools.includes(c.expect_tool)) { pass = false; notes.push(`tools=${tools.join(',') || 'none'}`); }
    results.push({ input: c.input, intent: run.intent, tools, status: run.status, pass, detail: notes.join('; ') || 'ok' });
  }
  const passed = results.filter((r) => r.pass).length;
  json(res, 200, { agent_id: agent.id, total: results.length, passed, score: Math.round((passed / results.length) * 100) / 100, results });
}));

workforceRouter.get('/agents/:id/versions', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const agent = await getInstalledAgent(req.org!.id, req.params.id);
  if (!agent) throw notFound('Agent not found');
  const items = (await listAgentVersions(req.org!.id, req.params.id)).map((v) => ({
    ...v, snapshot: jsonGet(v.snapshot, {}),
  }));
  json(res, 200, { items, current_version: agent.version ?? null });
}));

/* Publishing helper is in models; re-export guard for unused imports */
export { forbidden as _wfForbidden };
