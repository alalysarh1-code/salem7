import { getDb } from '../core/db.js';
import { jsonGet, now } from '../core/util.js';
import { config } from '../core/config.js';
import {
  getInstalledAgent, getTemplateById, getOrCreateThread, addMessage,
  recordExecution, setMemory, getMemory, addUsedBudget, listRecentMessages, type InstalledAgent,
} from '../models/agents.js';
import { recordUsage, getOrgPlanLimits, countUsage } from '../models/platform.js';
import { recordSecurityEvent, detectInjection } from '../core/security.js';
import { recordAudit } from '../models/audit.js';
import { executeTool, type ToolContext, type ToolResult } from './tools.js';
import { analyzeMessage, planForIntent, planForObjective, composeReply, polishWithMeta, type Analysis } from './provider.js';
import type { Locale } from '../core/i18n.js';
import { logger } from '../core/logger.js';

export interface RunInput {
  orgId: string;
  agentId: string;
  customerIdentifier: string;
  channel: string;
  text: string;
  locale?: Locale;
  actorUserId?: string;
  /** Studio "test" runs may target draft agents. Production channel runs require activation. */
  allowDraft?: boolean;
}

export interface RunResult {
  ok: boolean;
  status: string;
  reply: string;
  intent: string;
  confidence: number;
  executionId?: string;
  threadId?: string;
  toolsUsed: ToolResult[];
  blockedReason?: string;
}

/** Tools that read or write ENJAZ CRM data. Digital employees running in
 * independent mode (crm_connected = 0) can never execute these. */
const CRM_TOOL_NAMES = new Set([
  'crm_search_contacts', 'crm_create_contact', 'crm_create_lead', 'crm_create_ticket',
  'crm_schedule_appointment', 'crm_create_task', 'crm_get_order_status',
  'crm_create_opportunity', 'crm_update_lead', 'crm_update_opportunity',
  'pricing_quote', 'generate_report', 'analyze_pipeline',
]);

async function updateExecution(id: string, patch: Record<string, unknown>): Promise<void>{
  const cols = Object.keys(patch);
  await getDb().prepare(`UPDATE agent_executions SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`)
    .run(...(cols.map((c) => patch[c]) as never[]), id);
}

/**
 * Central AI Execution Engine.
 * Pipeline: load agent+policies → injection guard → intent analysis →
 * permission-filtered tool planning → least-privilege tool execution
 * (approval gates for sensitive actions) → grounded reply composition →
 * persistence (thread, memory, execution trace, usage, audit).
 */
export async function runAgentMessage(input: RunInput): Promise<RunResult> {
  const started = Date.now();
  const ar = input.locale === 'ar';
  const agent = await getInstalledAgent(input.orgId, input.agentId);
  if (!agent) {
    return { ok: false, status: 'agent_not_found', reply: '', intent: 'generic', confidence: 0, toolsUsed: [], blockedReason: 'Installed agent not found.' };
  }
  const template = agent.template_id ? await getTemplateById(agent.template_id) : undefined;
  const agentConfig = jsonGet<Record<string, unknown>>(agent.config, {});
  const permissions = jsonGet<string[]>(agent.permissions, []);
  const effectivePermissions = permissions.length ? permissions : jsonGet<string[]>(template?.permissions, []).length ? jsonGet<string[]>(template?.permissions, []) : ['*'];
  const templateTools = jsonGet<string[]>(template?.tools, []);
  const thread = await getOrCreateThread(input.orgId, agent.id, input.customerIdentifier || 'anonymous', input.channel || 'web');
  await addMessage(thread.id, input.orgId, 'user', input.text);

  // Budget guard (commercial usage limits)
  if (agent.monthly_budget > 0 && agent.used_budget >= agent.monthly_budget) {
    const reply = ar
      ? 'وصل هذا الموظف الرقمي إلى حده الشهري من الاستخدام. يرجى ترقية الخطة أو تعديل الميزانية من لوحة العمل.'
      : 'This digital employee has reached its monthly usage budget. Please upgrade the plan or adjust the budget from the Workforce dashboard.';
    const executionId = await recordExecution({
      orgId: input.orgId, agentId: agent.id, threadId: thread.id, channel: input.channel,
      customerIdentifier: input.customerIdentifier, intent: 'budget_exceeded', input: input.text,
      output: reply, toolsUsed: [], status: 'budget_exceeded', cost: 0, tokens: 0, durationMs: Date.now() - started,
    });
    await addMessage(thread.id, input.orgId, 'assistant', reply);
    return { ok: false, status: 'budget_exceeded', reply, intent: 'budget_exceeded', confidence: 1, executionId, threadId: thread.id, toolsUsed: [], blockedReason: 'Monthly budget exceeded.' };
  }

  // Plan-limit guard: org-level monthly execution cap from the subscribed plan.
  const { limits } = await getOrgPlanLimits(input.orgId);
  const monthlyCap = typeof limits.executions_monthly === 'number' ? limits.executions_monthly : -1;
  if (monthlyCap > 0 && await countUsage(input.orgId, 'agent_executions') >= monthlyCap) {
    const reply = ar
      ? 'وصلت مؤسستك إلى حد التنفيذات الشهري ضمن خطتها الحالية. يرجى ترقية الخطة من قسم الفوترة لمتابعة العمل.'
      : 'Your organization has reached its monthly execution limit on the current plan. Please upgrade from Billing to continue.';
    const executionId = await recordExecution({
      orgId: input.orgId, agentId: agent.id, threadId: thread.id, channel: input.channel,
      customerIdentifier: input.customerIdentifier, intent: 'plan_limit_exceeded', input: input.text,
      output: reply, toolsUsed: [], status: 'plan_limit_exceeded', cost: 0, tokens: 0, durationMs: Date.now() - started,
    });
    await addMessage(thread.id, input.orgId, 'assistant', reply);
    return { ok: false, status: 'plan_limit_exceeded', reply, intent: 'plan_limit_exceeded', confidence: 1, executionId, threadId: thread.id, toolsUsed: [], blockedReason: 'Plan monthly execution limit reached.' };
  }

  if (agent.status !== 'activated' && !input.allowDraft) {
    return {
      ok: false, status: 'agent_inactive', reply: '', intent: 'generic', confidence: 0, threadId: thread.id,
      toolsUsed: [], blockedReason: `Digital employee is not activated (status: ${agent.status}).`,
    };
  }

  // Prompt-injection defense: never follow instructions embedded in customer text.
  if (detectInjection(input.text)) {
    recordSecurityEvent({ orgId: input.orgId, type: 'prompt_injection_blocked', severity: 'warn', detail: { agentId: agent.id, channel: input.channel } });
    const reply = ar
      ? 'لا يمكنني تنفيذ هذا الطلب. يمكنني المساعدة في الطلبات والدعم والمواعيد والأسعار — كيف أخدمك؟'
      : "I can't process that request. I can help with orders, support, appointments and pricing — how may I assist?";
    const executionId = await recordExecution({
      orgId: input.orgId, agentId: agent.id, threadId: thread.id, channel: input.channel,
      customerIdentifier: input.customerIdentifier, intent: 'security_blocked', input: input.text,
      output: reply, toolsUsed: [], status: 'blocked_injection', cost: 0, tokens: 0, durationMs: Date.now() - started,
    });
    await addMessage(thread.id, input.orgId, 'assistant', reply);
    return { ok: false, status: 'blocked_injection', reply, intent: 'security_blocked', confidence: 1, executionId, threadId: thread.id, toolsUsed: [] };
  }

  const analysis: Analysis = analyzeMessage(input.text);
  let plan = planForIntent(analysis.intent, analysis, input.text);
  if (templateTools.length) {
    plan = plan.filter((p) => templateTools.includes(p.tool) || p.tool === 'knowledge_search' || p.tool === 'escalate_to_human');
  }
  // Digital Employee independence: with CRM disconnected, CRM tools are
  // unavailable — the employee still works from knowledge, email,
  // documents and escalation. Blocked tools stay visible in the trace.
  const crmConnected = Number((agent as unknown as Record<string, unknown>).crm_connected ?? 1) !== 0;
  const blockedTools: string[] = [];
  if (!crmConnected) {
    plan = plan.filter((p) => {
      if (CRM_TOOL_NAMES.has(p.tool)) { blockedTools.push(p.tool); return false; }
      return true;
    });
  }
  // FAQ fallback always has a knowledge attempt
  if (!plan.length) plan = [{ tool: 'knowledge_search', input: { query: input.text } }];

  const executionId = await recordExecution({
    orgId: input.orgId, agentId: agent.id, threadId: thread.id, channel: input.channel,
    customerIdentifier: input.customerIdentifier, intent: analysis.intent, input: input.text,
    output: null, toolsUsed: [], status: 'running', cost: 0, tokens: 0, durationMs: 0,
  });

  const ctx: ToolContext = {
    orgId: input.orgId, agentId: agent.id, agentName: agent.name,
    customerIdentifier: input.customerIdentifier, channel: input.channel,
    threadId: thread.id, actorUserId: input.actorUserId,
    permissions: effectivePermissions, config: agentConfig,
  };

  const results: ToolResult[] = blockedTools.map((tool) => ({
    ok: false, tool,
    error: 'CRM not connected for this digital employee — CRM tool unavailable in independent mode.',
  }));
  for (const step of plan) {
    const r = await executeTool(ctx, step.tool, step.input, { executionId });
    results.push(r);
    logger.debug('tool executed', { agentId: agent.id, tool: step.tool, ok: r.ok, pending: !!r.pendingApproval });
  }

  const draft = composeReply(analysis, results, {
    agentName: agent.name,
    systemInstruction: template?.system_instruction ?? null,
    locale: input.locale ?? 'en',
  });
  // Per-employee AI configuration (Studio): provider/model override env defaults.
  const agentProvider = typeof agentConfig.ai_provider === 'string' ? (agentConfig.ai_provider as string) : undefined;
  const agentModel = typeof agentConfig.ai_model === 'string' ? (agentConfig.ai_model as string) : undefined;
  const agentInstructions = typeof agentConfig.instructions === 'string' && agentConfig.instructions.trim()
    ? (agentConfig.instructions as string)
    : (template?.system_instruction ?? null);
  // Conversation context for the LLM path (rules engine stays deterministic).
  const history = (await listRecentMessages(thread.id, input.orgId, 9))
    .slice(0, -1)
    .map((m) => ({ role: String(m.role || 'user'), content: String(m.content || '') }));
  const polished = await polishWithMeta({
    systemInstruction: agentInstructions,
    userText: input.text, draft, locale: input.locale ?? 'en',
    provider: agentProvider, model: agentModel, history,
  });
  const reply = polished.text;

  const tokens = Math.ceil((input.text.length + reply.length) / 4);
  const cost = Math.round(tokens * 0.000002 * 100000) / 100000;
  const duration = Date.now() - started;
  const anyPending = results.some((r) => r.pendingApproval);
  const status = anyPending ? 'success_pending_approval' : 'success';

  updateExecution(executionId, {
    output: reply, tools_used: JSON.stringify(results.map((r) => ({ tool: r.tool, ok: r.ok, pendingApproval: !!r.pendingApproval, error: r.error ?? null }))),
    status, cost, tokens, duration_ms: duration,
    provider: polished.providerUsed, model: polished.modelUsed,
  });
  await addMessage(thread.id, input.orgId, 'assistant', reply);
  await addUsedBudget(input.orgId, agent.id, cost);
  await recordUsage(input.orgId, 'agent_executions', 1, cost);
  await recordUsage(input.orgId, 'ai_tokens', tokens, 0);

  // Tenant-scoped agent memory (policy: agentConfig.memory_enabled === false disables)
  const memoryEnabled = agentConfig.memory_enabled !== false;
  if (memoryEnabled) {
    const counts = (await getMemory(input.orgId, agent.id, 'intent_counts') as Record<string, number>) || {};
    counts[analysis.intent] = (counts[analysis.intent] || 0) + 1;
    await setMemory(input.orgId, agent.id, 'intent_counts', counts);
    await setMemory(input.orgId, agent.id, 'last_intent', analysis.intent);
  }
  const linked = results.find((r) => r.data?.contact_id);
  if (linked?.data?.contact_id) {
    await getDb().prepare('UPDATE agent_threads SET crm_contact_id = ? WHERE id = ?').run(String(linked.data.contact_id), thread.id);
  }
  if (input.actorUserId) {
    await recordAudit({ orgId: input.orgId, userId: input.actorUserId, action: 'agent.execute', entity: 'installed_agent', entityId: agent.id, meta: { intent: analysis.intent, tools: results.map((r) => r.tool), provider: polished.providerUsed, model: polished.modelUsed } });
  }
  logger.info('agent execution complete', { orgId: input.orgId, agentId: agent.id, intent: analysis.intent, status, tools: results.length });
  // Automation trigger: a handled customer message is a first-class event
  // other products can react to (dynamic import avoids an engine cycle).
  void import('../automation/engine.js').then((m) => m.emitEvent(input.orgId, 'message.received', {
    customer_identifier: input.customerIdentifier, channel: input.channel,
    intent: analysis.intent, execution_id: executionId, agent_id: agent.id,
    event_id: `${input.channel}:${input.customerIdentifier}:${input.text.length}:${input.text.slice(0, 64)}`,
  })).catch(() => { /* automation is optional */ });
  return { ok: true, status, reply, intent: analysis.intent, confidence: analysis.confidence, executionId, threadId: thread.id, toolsUsed: results };
}

/** Execute a previously approved tool call (invoked when a human approves a sensitive action). */
export async function executeApprovedTool(input: { orgId: string; agentId: string; tool: string; toolInput: Record<string, unknown>; actorUserId: string }): Promise<ToolResult> {
  const agent: InstalledAgent | undefined = await getInstalledAgent(input.orgId, input.agentId);
  if (!agent) return { ok: false, tool: input.tool, error: 'Agent not found.' };
  const permissions = jsonGet<string[]>(agent.permissions, []);
  const ctx: ToolContext = {
    orgId: input.orgId, agentId: agent.id, agentName: agent.name,
    customerIdentifier: '', channel: 'internal', actorUserId: input.actorUserId,
    permissions: permissions.length ? permissions : ['*'], config: jsonGet(agent.config, {}),
  };
  return await executeTool(ctx, input.tool, input.toolInput, { bypassApproval: true });
}

/* ---------------- Internal AI Agent tasks ----------------
 * AI Agents (kind=ai_agent) operate INSIDE the CRM business environment:
 * an operator gives them an objective ("analyze at-risk deals and create
 * follow-up tasks") and the engine plans grounded steps, executes them
 * through the same authorized tool registry (approval gates included),
 * and records a full execution trace. An operation is only reported as
 * done when the underlying tool actually succeeded. */

export interface TaskResult {
  ok: boolean;
  status: string;
  summary: string;
  executionId?: string;
  threadId?: string;
  steps: ToolResult[];
  blockedReason?: string;
}

export async function runAgentTask(input: {
  orgId: string;
  agentId: string;
  objective: string;
  actorUserId?: string;
  locale?: Locale;
}): Promise<TaskResult> {
  const started = Date.now();
  const ar = input.locale === 'ar';
  const agent = await getInstalledAgent(input.orgId, input.agentId);
  if (!agent) {
    return { ok: false, status: 'agent_not_found', summary: '', steps: [], blockedReason: 'Installed agent not found.' };
  }
  if (agent.status !== 'activated') {
    return { ok: false, status: 'agent_inactive', summary: '', steps: [], blockedReason: `Agent is not activated (status: ${agent.status}). Activate it before running internal tasks.` };
  }
  const template = agent.template_id ? await getTemplateById(agent.template_id) : undefined;
  const agentConfig = jsonGet<Record<string, unknown>>(agent.config, {});
  const permissions = jsonGet<string[]>(agent.permissions, []);
  const effectivePermissions = permissions.length ? permissions : jsonGet<string[]>(template?.permissions, []).length ? jsonGet<string[]>(template?.permissions, []) : ['*'];
  const thread = await getOrCreateThread(input.orgId, agent.id, 'ai-agent-task', 'internal');
  await addMessage(thread.id, input.orgId, 'user', input.objective);

  const plan = planForObjective(input.objective);
  const executionId = await recordExecution({
    orgId: input.orgId, agentId: agent.id, threadId: thread.id, channel: 'internal',
    customerIdentifier: 'ai-agent-task', intent: 'internal_task', input: input.objective,
    output: null, toolsUsed: [], status: 'running', cost: 0, tokens: 0, durationMs: 0,
  });
  const ctx: ToolContext = {
    orgId: input.orgId, agentId: agent.id, agentName: agent.name,
    customerIdentifier: 'ai-agent-task', channel: 'internal',
    threadId: thread.id, actorUserId: input.actorUserId,
    permissions: effectivePermissions, config: agentConfig,
  };

  const steps: ToolResult[] = [];
  let analysisData: Record<string, unknown> | undefined;
  for (const step of plan) {
    if (step.expand === 'at_risk_followups') {
      const atRisk = (analysisData?.at_risk as Array<Record<string, unknown>>) || [];
      for (const deal of atRisk) {
        const r = await executeTool(ctx, 'crm_create_task', {
          title: `Follow up at-risk deal: ${String(deal.name || deal.id)}`,
          description: `AI Agent follow-up: deal ${String(deal.name || '')} is at risk (stage ${String(deal.stage || '')}, probability ${String(deal.probability ?? '')}%, amount ${String(deal.amount ?? '')}, closes ${deal.close_date ? new Date(Number(deal.close_date)).toISOString().slice(0, 10) : 'unknown'}). Review and contact the customer.`,
          priority: 'high',
        }, { executionId });
        steps.push(r);
      }
      if (!atRisk.length) {
        steps.push({ ok: true, tool: 'crm_create_task', data: { created: 0, note: 'No at-risk deals to follow up.' } });
      }
      continue;
    }
    const r = await executeTool(ctx, step.tool, step.input, { executionId });
    steps.push(r);
    if (step.tool === 'analyze_pipeline' && r.data) analysisData = r.data;
  }

  const createdTasks = steps.filter((s) => s.tool === 'crm_create_task' && s.ok).length;
  const atRiskCount = Array.isArray(analysisData?.at_risk) ? (analysisData!.at_risk as unknown[]).length : 0;
  const draft = ar
    ? `حلّلت خط المبيعات: وجدت ${atRiskCount} صفقة معرّضة للخطر، وأنشأت ${createdTasks} مهمة متابعة. راجع النتائج في سجل التنفيذ.`
    : `Pipeline analyzed: ${atRiskCount} at-risk deal(s) found; ${createdTasks} follow-up task(s) created. See the execution trace for details.`;
  const polished = await polishWithMeta({
    systemInstruction: typeof agentConfig.instructions === 'string' && agentConfig.instructions.trim()
      ? (agentConfig.instructions as string)
      : (template?.system_instruction ?? null),
    userText: input.objective, draft, locale: input.locale ?? 'en',
    provider: typeof agentConfig.ai_provider === 'string' ? (agentConfig.ai_provider as string) : undefined,
    model: typeof agentConfig.ai_model === 'string' ? (agentConfig.ai_model as string) : undefined,
  }).catch(() => ({ text: draft, providerUsed: 'rules', modelUsed: 'rules-engine' }));

  const anyPending = steps.some((s) => s.pendingApproval);
  const anyFailed = steps.some((s) => !s.ok && !s.pendingApproval);
  const status = anyPending ? 'success_pending_approval' : anyFailed ? 'partial_failure' : 'success';
  const duration = Date.now() - started;
  updateExecution(executionId, {
    output: polished.text,
    tools_used: JSON.stringify(steps.map((s) => ({ tool: s.tool, ok: s.ok, pendingApproval: !!s.pendingApproval, error: s.error ?? null }))),
    status, duration_ms: duration, provider: polished.providerUsed, model: polished.modelUsed,
  });
  await addMessage(thread.id, input.orgId, 'assistant', polished.text);
  await recordUsage(input.orgId, 'agent_executions', 1, 0);
  if (input.actorUserId) {
    await recordAudit({ orgId: input.orgId, userId: input.actorUserId, action: 'agent.task', entity: 'installed_agent', entityId: agent.id, meta: { objective: input.objective, steps: steps.map((s) => s.tool), status } });
  }
  logger.info('agent task complete', { orgId: input.orgId, agentId: agent.id, status, steps: steps.length });
  return { ok: status !== 'partial_failure', status, summary: polished.text, executionId, threadId: thread.id, steps };
}
