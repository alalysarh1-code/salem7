import { getDb } from '../core/db.js';
import { uid, now, jsonGet, jsonSet } from '../core/util.js';
import { listWorkflows, getWorkflow, lastWorkflowRunAt, getIntegrationById, type Workflow } from '../models/platform.js';
import { getAdapter } from '../connect/channels.js';
import { config } from '../core/config.js';
import { runAgentMessage } from '../ai/engine.js';
import { getInstalledAgent } from '../models/agents.js';
import { repo } from '../models/repo.js';
import { logger } from '../core/logger.js';

const tasksRepo = repo('tasks');
const activitiesRepo = repo('activities');
const leadsRepo = repo('leads');
const CRM_ENTITY_REPOS: Record<string, ReturnType<typeof repo>> = {
  leads: repo('leads'), contacts: repo('contacts'), opportunities: repo('opportunities'),
  tickets: repo('tickets'), tasks: repo('tasks'), companies: repo('companies'),
};

export interface WorkflowStep {
  type: 'condition' | 'create_task' | 'create_lead' | 'notify' | 'delegate_agent' | 'action' | 'delay' | 'update_record' | 'send_webhook';
  title?: string; message?: string; agent_id?: string; tool?: string; input?: Record<string, unknown>;
  ms?: number; ifCondition?: 'true' | 'false';
  check?: { source?: string; field?: string; op?: string; value?: unknown };
  [key: string]: unknown;
}

interface TriggerDef { type?: string; event?: string; everyMinutes?: number }

function evalCondition(ctxData: Record<string, unknown>, check: WorkflowStep['check']): boolean {
  if (!check || !check.field) return true;
  const actual = ctxData[check.field];
  const expected = check.value;
  switch (check.op) {
    case 'eq': return actual === expected;
    case 'neq': return actual !== expected;
    case 'gt': return Number(actual) > Number(expected);
    case 'lt': return Number(actual) < Number(expected);
    case 'gte': return Number(actual) >= Number(expected);
    case 'lte': return Number(actual) <= Number(expected);
    case 'contains': return String(actual ?? '').toLowerCase().includes(String(expected ?? '').toLowerCase());
    case 'exists': return actual !== undefined && actual !== null && actual !== '';
    default: return actual === expected;
  }
}

async function executeStep(orgId: string, step: WorkflowStep, triggerData: Record<string, unknown>, conditionResult: boolean | null): Promise<{ ok: boolean; detail: string }> {
  switch (step.type) {
    case 'condition': {
      const result = evalCondition(triggerData, step.check);
      return { ok: true, detail: `Condition ${step.check?.field ?? ''} ${step.check?.op ?? 'eq'} ${JSON.stringify(step.check?.value ?? '')} → ${result}` };
    }
    case 'create_task': {
      const t = tasksRepo.create(orgId, {
        title: String(step.title || 'Workflow follow-up'), description: String(step.message || ''),
        status: 'open', priority: 'normal',
      });
      return { ok: true, detail: `Created task ${t.id}` };
    }
    case 'create_lead': {
      const data = (triggerData.data as Record<string, unknown>) || {};
      const lead = leadsRepo.create(orgId, {
        contact_id: data.contact_id ?? null, status: 'new', score: typeof step.input?.score === 'number' ? (step.input.score as number) : 50,
        source: 'workflow', notes: String(step.message || ''),
      });
      return { ok: true, detail: `Created lead ${lead.id}` };
    }
    case 'notify': {
      activitiesRepo.create(orgId, { type: 'notification', subject: String(step.title || 'Workflow notification'), body: String(step.message || '') });
      return { ok: true, detail: 'Notification recorded' };
    }
    case 'delegate_agent': {
      const agentId = step.agent_id ? String(step.agent_id) : '';
      const agent = agentId ? getInstalledAgent(orgId, agentId) : undefined;
      if (!agent) return { ok: false, detail: 'Delegate agent not found in this workspace.' };
      const res = await runAgentMessage({
        orgId, agentId: agent.id, customerIdentifier: String(triggerData.customer ?? 'workflow'),
        channel: 'automation', text: String(step.message || 'Please handle this workflow task.'),
        allowDraft: agent.status === 'activated' ? false : true,
      });
      return { ok: res.ok, detail: res.ok ? `Agent ${agent.name} responded (intent: ${res.intent})` : `Agent run blocked: ${res.status}` };
    }
    case 'update_record': {
      const entity = String(step.entity || '');
      const targetRepo = CRM_ENTITY_REPOS[entity];
      const triggerRec = (triggerData.data as Record<string, unknown>) || {};
      const recordId = String(step.record_id || triggerRec.id || '');
      const fields = (step.fields && typeof step.fields === 'object' ? step.fields : {}) as Record<string, unknown>;
      if (!targetRepo || !recordId || !Object.keys(fields).length) {
        return { ok: false, detail: 'update_record needs a CRM entity (leads|contacts|opportunities|tickets|tasks|companies), a record id, and fields.' };
      }
      const updated = targetRepo.update(orgId, recordId, fields);
      return updated
        ? { ok: true, detail: `Updated ${entity} ${recordId}: ${Object.keys(fields).join(', ')}` }
        : { ok: false, detail: `Record ${recordId} not found in ${entity}.` };
    }
    case 'send_webhook': {
      const integrationId = String(step.integration_id || '');
      const integration = integrationId ? getIntegrationById(integrationId) : undefined;
      if (!integration || integration.org_id !== orgId) {
        return { ok: false, detail: 'send_webhook integration not found in this workspace.' };
      }
      const text = String(step.message || step.text || '');
      const to = String(step.to || (triggerData.customer as string) || '');
      if (!text || !to) return { ok: false, detail: 'send_webhook needs message text and a destination (to).' };
      const delivery = await getAdapter(integration.type).send(integration, to, text);
      return { ok: delivery.status === 'sent', detail: `Delivery via ${integration.type}: ${delivery.status} — ${delivery.detail}` };
    }
    case 'action': {
      activitiesRepo.create(orgId, { type: 'workflow_action', subject: String(step.title || step.tool || 'action'), body: jsonSet(step.input ?? {}) });
      return { ok: true, detail: `Action ${String(step.tool || '')} recorded` };
    }
    case 'delay': {
      const ms = Math.min(Math.max(Number(step.ms ?? 0), 0), 5000);
      if (ms > 0) await new Promise((r) => setTimeout(r, ms));
      return { ok: true, detail: `Delayed ${ms}ms` };
    }
    default:
      return { ok: false, detail: `Unknown step type: ${step.type}` };
  }
}

/** Run a workflow now, with per-step retry (1 retry) and a full execution log. */
/* In-flight run registry for cooperative cancellation. Runs are short and
 * step-based; cancellation is checked between steps (and before retries). */
const activeRuns = new Map<string, { orgId: string; cancelled: boolean }>();

export function cancelWorkflowRun(orgId: string, runId: string): { ok: boolean; reason?: string } {
  const row = getDb().prepare('SELECT * FROM workflow_runs WHERE org_id = ? AND id = ?').get(orgId, runId) as { status: string } | undefined;
  if (!row) return { ok: false, reason: 'not_found' };
  if (row.status !== 'running') return { ok: false, reason: 'not_running' };
  const active = activeRuns.get(runId);
  if (active && active.orgId === orgId) active.cancelled = true;
  return { ok: true };
}

export async function runWorkflow(orgId: string, workflow: Workflow, triggerData: Record<string, unknown> = {}): Promise<{ runId: string; status: string; log: unknown[] }> {
  const runId = uid('wfr');
  const steps = jsonGet<WorkflowStep[]>(workflow.steps, []);
  const log: Array<Record<string, unknown>> = [];
  let conditionResult: boolean | null = null;
  let status = 'success';
  const startedAt = now();
  const trigger = jsonGet<Record<string, unknown>>(workflow.trigger, {});
  const timeoutMs = typeof trigger.timeoutMs === 'number' && trigger.timeoutMs > 0 ? Math.min(trigger.timeoutMs, 600000) : config.workflowTimeoutMs;
  activeRuns.set(runId, { orgId, cancelled: false });
  getDb().prepare('INSERT INTO workflow_runs (id, org_id, workflow_id, status, trigger_data, log, started_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(runId, orgId, workflow.id, 'running', jsonSet(triggerData), '[]', startedAt);

  for (let i = 0; i < steps.length; i++) {
    if (activeRuns.get(runId)?.cancelled) {
      status = 'cancelled';
      log.push({ step: i + 1, type: steps[i].type, status: 'cancelled', detail: 'Run cancelled by user', at: now() });
      break;
    }
    if (now() - startedAt > timeoutMs) {
      status = 'timeout';
      log.push({ step: i + 1, type: steps[i].type, status: 'timeout', detail: `Run exceeded timeout of ${timeoutMs}ms`, at: now() });
      break;
    }
    const step = steps[i];
    if (step.ifCondition && conditionResult !== null) {
      const want = step.ifCondition === 'true';
      if (want !== conditionResult) {
        log.push({ step: i + 1, type: step.type, status: 'skipped', detail: 'Condition branch not taken', at: now() });
        continue;
      }
    }
    let lastErr = '';
    let ok = false;
    for (let attempt = 1; attempt <= 2 && !ok; attempt++) {
      try {
        const r = await executeStep(orgId, step, triggerData, conditionResult);
        ok = r.ok;
        lastErr = r.detail;
        if (step.type === 'condition') {
          conditionResult = evalCondition(triggerData, step.check);
        }
        log.push({ step: i + 1, type: step.type, status: r.ok ? 'success' : 'failed', detail: r.detail, attempt, at: now() });
        if (!r.ok) status = 'failed';
      } catch (e) {
        lastErr = e instanceof Error ? e.message : 'error';
        status = 'failed';
        log.push({ step: i + 1, type: step.type, status: 'failed', detail: lastErr, attempt, at: now() });
      }
    }
    if (!ok && step.type === 'condition') conditionResult = false;
  }

  activeRuns.delete(runId);
  getDb().prepare('UPDATE workflow_runs SET status = ?, log = ?, finished_at = ? WHERE id = ?')
    .run(status, jsonSet(log), now(), runId);
  logger.info('workflow run complete', { orgId, workflowId: workflow.id, runId, status });
  return { runId, status, log };
}

/** Emit a domain event; matching active workflows run automatically. */
export async function emitEvent(orgId: string, event: string, data: Record<string, unknown> = {}): Promise<void> {
  try {
    const workflows = listWorkflows(orgId).filter((w) => w.status === 'active');
    for (const w of workflows) {
      const trigger = jsonGet<TriggerDef>(w.trigger, {});
      const matches = (trigger.type === 'event' && trigger.event === event) || (trigger.type === 'crm' && trigger.event === event);
      if (!matches) continue;
      // Idempotency: the same event_id is never processed twice per workflow.
      const eventId = typeof data.event_id === 'string' ? data.event_id : null;
      if (eventId) {
        let duplicate = false;
        try {
          const existing = getDb().prepare(
            `SELECT id FROM workflow_runs WHERE workflow_id = ? AND status IN ('running', 'success')
             AND json_extract(trigger_data, '$.event_id') = ? LIMIT 1`,
          ).get(w.id, eventId);
          duplicate = Boolean(existing);
        } catch { duplicate = false; }
        if (duplicate) {
          logger.info('duplicate workflow event skipped', { orgId, workflowId: w.id, eventId });
          continue;
        }
      }
      await runWorkflow(orgId, w, { event, event_id: eventId ?? undefined, data, customer: data.customer_identifier ?? data.contact_id ?? 'system' });
    }
  } catch (e) {
    logger.warn('workflow emit failed', { orgId, event, error: e instanceof Error ? e.message : String(e) });
  }
}

/* ---------------- Scheduler for time-based workflows ---------------- */
export async function schedulerTick(): Promise<void> {
  const rows = getDb().prepare("SELECT org_id FROM workflows WHERE status = 'active'").all() as Array<{ org_id: string }>;
  const orgs = [...new Set(rows.map((r) => r.org_id))];
  const t = now();
  for (const orgId of orgs) {
    for (const w of listWorkflows(orgId).filter((x) => x.status === 'active')) {
      const trigger = jsonGet<TriggerDef>(w.trigger, {});
      if (trigger.type !== 'schedule') continue;
      const everyMinutes = Math.max(trigger.everyMinutes ?? 60, 1);
      const last = lastWorkflowRunAt(w.id) ?? 0;
      if (t - last >= everyMinutes * 60 * 1000) {
        await runWorkflow(orgId, w, { event: 'schedule.tick', data: {} });
      }
    }
  }
}

let _schedulerTimer: ReturnType<typeof setInterval> | null = null;

export function startScheduler(): ReturnType<typeof setInterval> {
  if (_schedulerTimer) return _schedulerTimer;
  _schedulerTimer = setInterval(() => { void schedulerTick(); }, 60_000);
  logger.info('automation scheduler started');
  return _schedulerTimer;
}

export function stopScheduler(): void {
  if (_schedulerTimer) {
    clearInterval(_schedulerTimer);
    _schedulerTimer = null;
  }
}
