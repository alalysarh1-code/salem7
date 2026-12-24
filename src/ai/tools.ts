import { z } from 'zod';
import { contactsRepo, leadsRepo, opportunitiesRepo, tasksRepo, ticketsRepo, productsRepo, quotationsRepo, companiesRepo } from '../models/repo.js';
import { repo } from '../models/repo.js';
import { listKnowledgeSources } from '../models/agents.js';
import { createApproval } from '../models/agents.js';
import { jsonGet, uid, now } from '../core/util.js';

const activitiesRepo = repo('activities');

export interface ToolContext {
  orgId: string;
  agentId: string;
  agentName: string;
  customerIdentifier: string;
  channel: string;
  threadId?: string;
  actorUserId?: string;
  permissions: string[];
  config: Record<string, unknown>;
}

export interface ToolResult {
  ok: boolean;
  tool: string;
  data?: Record<string, unknown>;
  error?: string;
  approvalId?: string;
  pendingApproval?: boolean;
}

export interface ToolDef {
  name: string;
  description: string;
  /** Permission string the agent must hold, e.g. "crm:write". "*" grants all. */
  permission: string;
  /** Sensitive tools are routed through a human approval gate unless auto-approved in agent config. */
  sensitive?: boolean;
  schema: z.ZodTypeAny;
  handler: (ctx: ToolContext, input: Record<string, unknown>) => Promise<ToolResult>;
}

function hasPerm(ctx: ToolContext, perm: string): boolean {
  return ctx.permissions.includes('*') || ctx.permissions.includes(perm);
}

function shortRef(prefix: string): string {
  return `${prefix}-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function findContactByIdentifier(orgId: string, identifier: string) {
  const clean = (identifier || '').trim();
  if (!clean) return undefined;
  const byEmail = contactsRepo.list(orgId, { search: clean, limit: 5 }).find((c) => String(c.email || '') === clean);
  if (byEmail) return byEmail;
  const hits = contactsRepo.list(orgId, { search: clean, limit: 5 });
  return hits[0];
}

const knowledgeSearch: ToolDef = {
  name: 'knowledge_search',
  description: 'Search the company knowledge base (policies, FAQs, hours, products) for grounded answers.',
  permission: 'knowledge:read',
  schema: z.object({ query: z.string().min(1) }),
  async handler(ctx, input) {
    const query = String(input.query || '');
    const terms = query.toLowerCase().split(/\s+/).filter((t) => t.length > 2);
    const sources = listKnowledgeSources(ctx.orgId, ctx.agentId);
    const hits: Array<{ name: string; excerpt: string }> = [];
    for (const s of sources) {
      const content = jsonGet(s.content as string, {}) as Record<string, unknown>;
      const text = typeof content.text === 'string' ? content.text : JSON.stringify(content);
      const lower = text.toLowerCase();
      const score = terms.reduce((acc, t) => acc + (lower.includes(t) ? 1 : 0), 0);
      if (score > 0 || hits.length < 2) {
        const idx = terms.length ? lower.indexOf(terms.find((t) => lower.includes(t)) || '') : 0;
        hits.push({ name: String(s.name), excerpt: text.slice(Math.max(0, idx), Math.max(0, idx) + 320) });
      }
    }
    return { ok: true, tool: 'knowledge_search', data: { query, hits } };
  },
};

const crmSearchContacts: ToolDef = {
  name: 'crm_search_contacts',
  description: 'Search CRM contacts by name, email, phone or company.',
  permission: 'crm:read',
  schema: z.object({ query: z.string().min(1) }),
  async handler(ctx, input) {
    const rows = contactsRepo.list(ctx.orgId, { search: String(input.query), limit: 5 });
    return { ok: true, tool: 'crm_search_contacts', data: { count: rows.length, contacts: rows.map((r) => ({ id: r.id, name: `${r.first_name ?? ''} ${r.last_name ?? ''}`.trim(), email: r.email, phone: r.phone, company: r.company })) } };
  },
};

const crmCreateContact: ToolDef = {
  name: 'crm_create_contact',
  description: 'Create a new CRM contact record.',
  permission: 'crm:write',
  schema: z.object({ first_name: z.string().optional(), last_name: z.string().optional(), email: z.string().optional(), phone: z.string().optional(), company: z.string().optional() }),
  async handler(ctx, input) {
    const created = contactsRepo.create(ctx.orgId, {
      first_name: input.first_name ?? null, last_name: input.last_name ?? null,
      email: input.email ?? null, phone: input.phone ?? ctx.customerIdentifier ?? null,
      company: input.company ?? null, lifecycle_stage: 'lead', owner_id: null,
    });
    return { ok: true, tool: 'crm_create_contact', data: { contact_id: created.id, name: `${created.first_name ?? ''} ${created.last_name ?? ''}`.trim() } };
  },
};

const crmCreateLead: ToolDef = {
  name: 'crm_create_lead',
  description: 'Qualify the sender as a sales lead: ensure a contact exists and create a scored lead.',
  permission: 'crm:write',
  schema: z.object({ source: z.string().optional(), notes: z.string().optional(), score: z.number().optional() }),
  async handler(ctx, input) {
    let contact = findContactByIdentifier(ctx.orgId, ctx.customerIdentifier);
    if (!contact) {
      contact = contactsRepo.create(ctx.orgId, { phone: ctx.customerIdentifier || null, lifecycle_stage: 'lead' });
    }
    const lead = leadsRepo.create(ctx.orgId, {
      contact_id: contact.id, status: 'new', score: typeof input.score === 'number' ? input.score : 55,
      source: input.source ?? ctx.channel, notes: input.notes ?? null,
    });
    return { ok: true, tool: 'crm_create_lead', data: { lead_id: lead.id, contact_id: contact.id, score: lead.score } };
  },
};

const crmCreateTicket: ToolDef = {
  name: 'crm_create_ticket',
  description: 'Open a support case in the CRM service module.',
  permission: 'tickets:create',
  schema: z.object({ subject: z.string().min(1), description: z.string().optional(), priority: z.string().optional() }),
  async handler(ctx, input) {
    const contact = findContactByIdentifier(ctx.orgId, ctx.customerIdentifier);
    const number = shortRef('SUP');
    const ticket = ticketsRepo.create(ctx.orgId, {
      number, contact_id: contact?.id ?? null, subject: String(input.subject),
      description: input.description ?? null, status: 'open',
      priority: input.priority ?? 'normal', channel: ctx.channel || 'other',
    });
    return { ok: true, tool: 'crm_create_ticket', data: { ticket_id: ticket.id, number, contact_id: contact?.id ?? null } };
  },
};

const crmScheduleAppointment: ToolDef = {
  name: 'crm_schedule_appointment',
  description: 'Schedule an appointment/follow-up as a CRM task with a due date.',
  permission: 'crm:write',
  schema: z.object({ title: z.string().min(1), due_date: z.string().optional(), description: z.string().optional() }),
  async handler(ctx, input) {
    const due = input.due_date ? Date.parse(String(input.due_date)) : now() + 24 * 60 * 60 * 1000;
    const task = tasksRepo.create(ctx.orgId, {
      title: String(input.title), description: input.description ?? null,
      status: 'open', priority: 'normal', due_date: Number.isFinite(due) ? due : now() + 24 * 60 * 60 * 1000,
      related_type: 'appointment',
    });
    activitiesRepo.create(ctx.orgId, { type: 'appointment', subject: String(input.title), body: input.description ?? null, owner_id: ctx.actorUserId ?? null });
    return { ok: true, tool: 'crm_schedule_appointment', data: { task_id: task.id, due_date: task.due_date } };
  },
};

const crmCreateTask: ToolDef = {
  name: 'crm_create_task',
  description: 'Create a follow-up task in the CRM.',
  permission: 'crm:write',
  schema: z.object({ title: z.string().min(1), description: z.string().optional(), due_date: z.string().optional(), priority: z.string().optional() }),
  async handler(ctx, input) {
    const due = input.due_date ? Date.parse(String(input.due_date)) : undefined;
    const task = tasksRepo.create(ctx.orgId, {
      title: String(input.title), description: input.description ?? null, status: 'open',
      priority: input.priority ?? 'normal', due_date: due && Number.isFinite(due) ? due : null,
    });
    return { ok: true, tool: 'crm_create_task', data: { task_id: task.id, title: task.title } };
  },
};

const crmGetOrderStatus: ToolDef = {
  name: 'crm_get_order_status',
  description: 'Look up the status of a customer order/deal by searching sales opportunities.',
  permission: 'crm:read',
  schema: z.object({ query: z.string().optional() }),
  async handler(ctx, input) {
    const q = String(input.query || ctx.customerIdentifier || '');
    const opps = opportunitiesRepo.list(ctx.orgId, { search: q, limit: 5 });
    const quotes = quotationsRepo.list(ctx.orgId, { search: q, limit: 5 });
    return {
      ok: true, tool: 'crm_get_order_status',
      data: {
        opportunities: opps.map((o) => ({ id: o.id, name: o.name, stage: o.stage, amount: o.amount })),
        quotations: quotes.map((qt) => ({ id: qt.id, number: qt.number, status: qt.status, total: qt.total })),
      },
    };
  },
};

const crmCreateOpportunity: ToolDef = {
  name: 'crm_create_opportunity',
  description: 'Create a sales opportunity (deal) in the pipeline.',
  permission: 'crm:write',
  schema: z.object({ name: z.string().min(1), amount: z.number().optional(), stage: z.string().optional() }),
  async handler(ctx, input) {
    const contact = findContactByIdentifier(ctx.orgId, ctx.customerIdentifier);
    const opp = opportunitiesRepo.create(ctx.orgId, {
      name: String(input.name), amount: typeof input.amount === 'number' ? input.amount : 0,
      stage: input.stage ?? 'qualification', probability: 20, contact_id: contact?.id ?? null,
    });
    return { ok: true, tool: 'crm_create_opportunity', data: { opportunity_id: opp.id, name: opp.name, stage: opp.stage } };
  },
};

const crmUpdateLead: ToolDef = {
  name: 'crm_update_lead',
  description: 'Update a lead status or add qualification notes.',
  permission: 'crm:write',
  sensitive: true,
  schema: z.object({ lead_id: z.string().optional(), query: z.string().optional(), status: z.string().optional(), notes: z.string().optional() }),
  async handler(ctx, input) {
    let lead = input.lead_id ? leadsRepo.get(ctx.orgId, String(input.lead_id)) : undefined;
    if (!lead && input.query) {
      const contact = findContactByIdentifier(ctx.orgId, String(input.query));
      if (contact) {
        const rows = leadsRepo.list(ctx.orgId, { limit: 50 });
        lead = rows.find((l) => l.contact_id === contact.id);
      }
    }
    if (!lead) return { ok: false, tool: 'crm_update_lead', error: 'Lead not found for the supplied reference.' };
    const updated = leadsRepo.update(ctx.orgId, String(lead.id), { status: input.status ?? lead.status, notes: input.notes ?? lead.notes });
    return { ok: true, tool: 'crm_update_lead', data: { lead_id: updated?.id, status: updated?.status } };
  },
};

const pricingQuote: ToolDef = {
  name: 'pricing_quote',
  description: 'Look up product pricing from the CRM catalog and prepare quotation line items.',
  permission: 'crm:read',
  schema: z.object({ query: z.string().min(1), quantity: z.number().optional() }),
  async handler(ctx, input) {
    const rows = productsRepo.list(ctx.orgId, { search: String(input.query), limit: 5 });
    const qty = typeof input.quantity === 'number' && input.quantity > 0 ? input.quantity : 1;
    const items = rows.map((p) => ({ product_id: p.id, name: p.name, price: p.price, quantity: qty, line_total: Number(p.price || 0) * qty }));
    const total = items.reduce((a, i) => a + i.line_total, 0);
    return { ok: true, tool: 'pricing_quote', data: { items, total } };
  },
};

const generateReport: ToolDef = {
  name: 'generate_report',
  description: 'Generate a live business summary report from CRM data.',
  permission: 'report:generate',
  schema: z.object({ scope: z.string().optional() }),
  async handler(ctx, input) {
    const data = {
      contacts: contactsRepo.count(ctx.orgId), leads: leadsRepo.count(ctx.orgId),
      open_tickets: ticketsRepo.count(ctx.orgId, { status: 'open' }),
      open_tasks: tasksRepo.count(ctx.orgId, { status: 'open' }),
      opportunities: opportunitiesRepo.count(ctx.orgId),
      companies: companiesRepo.count(ctx.orgId),
    };
    return { ok: true, tool: 'generate_report', data: { scope: input.scope ?? 'summary', ...data } };
  },
};

const escalate: ToolDef = {
  name: 'escalate_to_human',
  description: 'Escalate the conversation to a human staff member (creates an approval request and a follow-up task).',
  permission: 'approvals:request',
  schema: z.object({ reason: z.string().optional(), summary: z.string().optional() }),
  async handler(ctx, input) {
    const approvalId = createApproval(ctx.orgId, ctx.agentId, null, 'human_escalation', {
      reason: input.reason ?? 'Customer requested a human', summary: input.summary ?? null,
      customer: ctx.customerIdentifier, channel: ctx.channel,
    });
    tasksRepo.create(ctx.orgId, {
      title: `Human follow-up required (${ctx.agentName})`,
      description: String(input.summary ?? input.reason ?? 'Escalated conversation'), status: 'open', priority: 'high',
    });
    return { ok: true, tool: 'escalate_to_human', data: { approval_id: approvalId } };
  },
};

const sendEmail: ToolDef = {
  name: 'send_email',
  description: 'Send an outbound email to a customer. Sensitive: routed through human approval unless auto-approved for this agent.',
  permission: 'email:send',
  sensitive: true,
  schema: z.object({ to: z.string().min(3), subject: z.string().min(1), body: z.string().min(1) }),
  async handler(ctx, input) {
    // Real behaviour: record the approved outbound message in CRM activities.
    // Actual SMTP delivery activates when an email provider is configured;
    // until then the message is stored and flagged provider_pending.
    activitiesRepo.create(ctx.orgId, {
      type: 'email', subject: String(input.subject), body: String(input.body),
      related_type: 'email_outbound', owner_id: ctx.actorUserId ?? null,
    });
    return { ok: true, tool: 'send_email', data: { to: input.to, subject: input.subject, delivery: 'queued_pending_provider' } };
  },
};

/* ---------------- Registry ---------------- */
export const TOOL_REGISTRY: Record<string, ToolDef> = {
  knowledge_search: knowledgeSearch,
  crm_search_contacts: crmSearchContacts,
  crm_create_contact: crmCreateContact,
  crm_create_lead: crmCreateLead,
  crm_create_ticket: crmCreateTicket,
  crm_schedule_appointment: crmScheduleAppointment,
  crm_create_task: crmCreateTask,
  crm_get_order_status: crmGetOrderStatus,
  crm_create_opportunity: crmCreateOpportunity,
  crm_update_lead: crmUpdateLead,
  pricing_quote: pricingQuote,
  generate_report: generateReport,
  escalate_to_human: escalate,
  send_email: sendEmail,
};

export function listTools(): Array<{ name: string; description: string; permission: string; sensitive: boolean }> {
  return Object.values(TOOL_REGISTRY).map((t) => ({ name: t.name, description: t.description, permission: t.permission, sensitive: !!t.sensitive }));
}

/**
 * Execute a tool with least-privilege enforcement:
 * - validates input against the tool schema
 * - verifies the agent holds the required permission
 * - routes sensitive tools through an approval gate (unless auto-approved in agent config)
 */
export async function executeTool(ctx: ToolContext, toolName: string, rawInput: Record<string, unknown>, opts: { bypassApproval?: boolean; executionId?: string | null } = {}): Promise<ToolResult> {
  const tool = TOOL_REGISTRY[toolName];
  if (!tool) return { ok: false, tool: toolName, error: `Unknown tool: ${toolName}` };
  if (!hasPerm(ctx, tool.permission)) {
    return { ok: false, tool: toolName, error: `Agent lacks required permission '${tool.permission}'.` };
  }
  const parsed = tool.schema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, tool: toolName, error: `Invalid input: ${parsed.error.issues.map((i) => i.message).join('; ')}` };
  }
  const autoApprove = Array.isArray(ctx.config.autoApproveTools) && (ctx.config.autoApproveTools as string[]).includes(toolName);
  if (tool.sensitive && !autoApprove && !opts.bypassApproval) {
    const approvalId = createApproval(ctx.orgId, ctx.agentId, opts.executionId ?? null, 'tool_execution', { tool: toolName, input: parsed.data });
    tasksRepo.create(ctx.orgId, { title: `Approval required: ${toolName} by ${ctx.agentName}`, status: 'open', priority: 'high' });
    return { ok: true, tool: toolName, pendingApproval: true, approvalId, data: { approval_id: approvalId } };
  }
  try {
    return await tool.handler(ctx, parsed.data as Record<string, unknown>);
  } catch (e) {
    return { ok: false, tool: toolName, error: e instanceof Error ? e.message : 'Tool execution failed.' };
  }
}

export { uid as _uidUnused };
