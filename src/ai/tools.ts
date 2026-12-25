import { z } from 'zod';
import { contactsRepo, leadsRepo, opportunitiesRepo, tasksRepo, ticketsRepo, productsRepo, quotationsRepo, companiesRepo } from '../models/repo.js';
import { repo } from '../models/repo.js';
import { searchKnowledgeSources, semanticSearchKnowledge } from '../models/agents.js';
import { pipelineBoard } from '../models/sales.js';
import { embedText, embeddingsConfigured } from './provider.js';
import { createApproval } from '../models/agents.js';
import { now } from '../core/util.js';
import { config } from '../core/config.js';
import { sendEmailMessage } from '../connect/channels.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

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

async function findContactByIdentifier(orgId: string, identifier: string): Promise<Record<string, unknown> | undefined> {
  const clean = (identifier || '').trim();
  if (!clean) return undefined;
  const byEmail = (await contactsRepo.list(orgId, { search: clean, limit: 5 })).find((c) => String(c.email || '') === clean);
  if (byEmail) return byEmail;
  const hits = await contactsRepo.list(orgId, { search: clean, limit: 5 });
  return hits[0];
}

const knowledgeSearch: ToolDef = {
  name: 'knowledge_search',
  description: 'Search the company knowledge base (policies, FAQs, hours, products) for grounded answers with source attribution.',
  permission: 'knowledge:read',
  schema: z.object({ query: z.string().min(1) }),
  async handler(ctx, input) {
    const query = String(input.query || '');
    const keywordHits = await searchKnowledgeSources(ctx.orgId, ctx.agentId, query, 5);
    // Semantic layer (when an embeddings provider is configured): rank by
    // cosine similarity, then blend with keyword hits so nothing is lost.
    let hits = keywordHits;
    let semantic = false;
    if (embeddingsConfigured()) {
      const qEmb = await embedText(query);
      if (qEmb) {
        const semHits = await semanticSearchKnowledge(ctx.orgId, ctx.agentId, query, qEmb, 5);
        if (semHits.length) {
          semantic = true;
          const seen = new Set<string>();
          hits = [];
          for (const h of [...semHits, ...keywordHits]) {
            const key = `${h.source_id}:${h.excerpt.slice(0, 80)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            hits.push(h);
            if (hits.length >= 5) break;
          }
        }
      }
    }
    return {
      ok: true, tool: 'knowledge_search',
      data: { query, semantic, hits: hits.map((h) => ({ name: h.name, type: h.type, score: h.score, excerpt: h.excerpt })) },
    };
  },
};

const crmSearchContacts: ToolDef = {
  name: 'crm_search_contacts',
  description: 'Search CRM contacts by name, email, phone or company.',
  permission: 'crm:read',
  schema: z.object({ query: z.string().min(1) }),
  async handler(ctx, input) {
    const rows = await contactsRepo.list(ctx.orgId, { search: String(input.query), limit: 5 });
    return { ok: true, tool: 'crm_search_contacts', data: { count: rows.length, contacts: rows.map((r) => ({ id: r.id, name: `${r.first_name ?? ''} ${r.last_name ?? ''}`.trim(), email: r.email, phone: r.phone, company: r.company })) } };
  },
};

const crmCreateContact: ToolDef = {
  name: 'crm_create_contact',
  description: 'Create a new CRM contact record.',
  permission: 'crm:write',
  schema: z.object({ first_name: z.string().optional(), last_name: z.string().optional(), email: z.string().optional(), phone: z.string().optional(), company: z.string().optional() }),
  async handler(ctx, input) {
    const created = await contactsRepo.create(ctx.orgId, {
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
    let contact = await findContactByIdentifier(ctx.orgId, ctx.customerIdentifier);
    if (!contact) {
      contact = await contactsRepo.create(ctx.orgId, { phone: ctx.customerIdentifier || null, lifecycle_stage: 'lead' });
    }
    const lead = await leadsRepo.create(ctx.orgId, {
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
    const contact = await findContactByIdentifier(ctx.orgId, ctx.customerIdentifier);
    const number = shortRef('SUP');
    const ticket = await ticketsRepo.create(ctx.orgId, {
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
    const task = await tasksRepo.create(ctx.orgId, {
      title: String(input.title), description: input.description ?? null,
      status: 'open', priority: 'normal', due_date: Number.isFinite(due) ? due : now() + 24 * 60 * 60 * 1000,
      related_type: 'appointment',
    });
    await activitiesRepo.create(ctx.orgId, { type: 'appointment', subject: String(input.title), body: input.description ?? null, owner_id: ctx.actorUserId ?? null });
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
    const task = await tasksRepo.create(ctx.orgId, {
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
    const opps = await opportunitiesRepo.list(ctx.orgId, { search: q, limit: 5 });
    const quotes = await quotationsRepo.list(ctx.orgId, { search: q, limit: 5 });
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
    const contact = await findContactByIdentifier(ctx.orgId, ctx.customerIdentifier);
    const opp = await opportunitiesRepo.create(ctx.orgId, {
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
    let lead = input.lead_id ? await leadsRepo.get(ctx.orgId, String(input.lead_id)) : undefined;
    if (!lead && input.query) {
      const contact = await findContactByIdentifier(ctx.orgId, String(input.query));
      if (contact) {
        const rows = await leadsRepo.list(ctx.orgId, { limit: 50 });
        lead = rows.find((l) => l.contact_id === contact.id);
      }
    }
    if (!lead) return { ok: false, tool: 'crm_update_lead', error: 'Lead not found for the supplied reference.' };
    const updated = await leadsRepo.update(ctx.orgId, String(lead.id), { status: input.status ?? lead.status, notes: input.notes ?? lead.notes });
    return { ok: true, tool: 'crm_update_lead', data: { lead_id: updated?.id, status: updated?.status } };
  },
};

const pricingQuote: ToolDef = {
  name: 'pricing_quote',
  description: 'Look up product pricing from the CRM catalog and prepare quotation line items.',
  permission: 'crm:read',
  schema: z.object({ query: z.string().min(1), quantity: z.number().optional() }),
  async handler(ctx, input) {
    const rows = await productsRepo.list(ctx.orgId, { search: String(input.query), limit: 5 });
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
      contacts: await contactsRepo.count(ctx.orgId), leads: await leadsRepo.count(ctx.orgId),
      open_tickets: await ticketsRepo.count(ctx.orgId, { status: 'open' }),
      open_tasks: await tasksRepo.count(ctx.orgId, { status: 'open' }),
      opportunities: await opportunitiesRepo.count(ctx.orgId),
      companies: await companiesRepo.count(ctx.orgId),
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
    const approvalId = await createApproval(ctx.orgId, ctx.agentId, null, 'human_escalation', {
      reason: input.reason ?? 'Customer requested a human', summary: input.summary ?? null,
      customer: ctx.customerIdentifier, channel: ctx.channel,
    });
    await tasksRepo.create(ctx.orgId, {
      title: `Human follow-up required (${ctx.agentName})`,
      description: String(input.summary ?? input.reason ?? 'Escalated conversation'), status: 'open', priority: 'high',
    });
    return { ok: true, tool: 'escalate_to_human', data: { approval_id: approvalId } };
  },
};

const sendEmail: ToolDef = {
  name: 'send_email',
  description: 'Send an outbound email to a customer via the configured SMTP provider. Sensitive: routed through human approval unless auto-approved for this agent. If SMTP is not configured the tool reports failure and the message is NOT sent.',
  permission: 'email:send',
  sensitive: true,
  schema: z.object({ to: z.string().min(3), subject: z.string().min(1), body: z.string().min(1) }),
  async handler(ctx, input) {
    const to = String(input.to);
    const subject = String(input.subject);
    const body = String(input.body);
    const delivery = await sendEmailMessage({ to, subject, text: body });
    if (!delivery.delivered) {
      await activitiesRepo.create(ctx.orgId, {
        type: 'email_not_sent', subject, body,
        related_type: 'email_failed', owner_id: ctx.actorUserId ?? null,
      });
      return {
        ok: false, tool: 'send_email',
        error: delivery.detail || 'Email was not sent.',
        data: { to, subject, delivery: delivery.status === 'pending_credentials' ? 'not_sent_no_provider' : 'send_failed' },
      };
    }
    await activitiesRepo.create(ctx.orgId, {
      type: 'email', subject, body,
      related_type: 'email_outbound', owner_id: ctx.actorUserId ?? null,
    });
    return {
      ok: true, tool: 'send_email',
      data: { to, subject, delivery: 'sent', provider_message_id: delivery.providerMessageId ?? null },
    };
  },
};

const generateDocument: ToolDef = {
  name: 'generate_document',
  description: 'Generate a real business document (Markdown report) from live CRM data, store it in the tenant document area, and record it in CRM activities with a SHA-256 fingerprint.',
  permission: 'report:generate',
  schema: z.object({ title: z.string().min(3).max(120), scope: z.string().optional() }),
  async handler(ctx, input) {
    const title = String(input.title);
    const counts = {
      contacts: await contactsRepo.count(ctx.orgId),
      companies: await companiesRepo.count(ctx.orgId),
      leads: await leadsRepo.count(ctx.orgId),
      opportunities: await opportunitiesRepo.count(ctx.orgId),
      open_tickets: await ticketsRepo.count(ctx.orgId, { status: 'open' }),
      open_tasks: await tasksRepo.count(ctx.orgId, { status: 'open' }),
      products: await productsRepo.count(ctx.orgId),
    };
    const lines = [
      `# ${title}`,
      '',
      `Generated by ${ctx.agentName} via ENJAZ FORCE on ${new Date().toISOString()}`,
      `Scope: ${String(input.scope || 'summary')}`,
      '',
      '## Live business summary',
      ...Object.entries(counts).map(([k, v]) => `- ${k}: ${v}`),
      '',
      '## Notes',
      '- Figures are live counts from the CRM at generation time.',
      '- This document was produced by an authorized AI employee tool execution and recorded in the activity history.',
      '',
    ];
    const content = lines.join('\n');
    const orgSegment = ctx.orgId.replace(/[^A-Za-z0-9_-]/g, '-');
    const dir = path.join(config.documentsPath, orgSegment);
    fs.mkdirSync(dir, { recursive: true });
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'document';
    const filename = `${slug}-${new Date().toISOString().replace(/[:.]/g, '-')}.md`;
    const fullPath = path.join(dir, filename);
    fs.writeFileSync(fullPath, content, 'utf8');
    const sha256 = crypto.createHash('sha256').update(content).digest('hex');
    await activitiesRepo.create(ctx.orgId, {
      type: 'document', subject: title, body: `Document generated at documents/${orgSegment}/${filename} (sha256 ${sha256.slice(0, 16)}…)`,
      related_type: 'generated_document', owner_id: ctx.actorUserId ?? null,
    });
    return {
      ok: true, tool: 'generate_document',
      data: { title, path: `documents/${orgSegment}/${filename}`, filename, sha256, bytes: Buffer.byteLength(content) },
    };
  },
};

const analyzePipeline: ToolDef = {
  name: 'analyze_pipeline',
  description: 'Analyze the sales pipeline: totals by stage, at-risk deals (closing within 21 days, low probability, still open) and stale deals untouched for 30+ days.',
  permission: 'report:generate',
  schema: z.object({}).passthrough(),
  async handler(ctx) {
    const board = await pipelineBoard(ctx.orgId);
    const all = board.columns.flatMap((c) => c.items) as Array<Record<string, unknown>>;
    const ts = now();
    const closedRe = /(closed|won|lost|dropped)/i;
    const atRisk = all.filter((o) => {
      if (closedRe.test(String(o.stage || ''))) return false;
      const close = Number(o.close_date || 0);
      const closingSoon = close > 0 && close <= ts + 21 * 24 * 60 * 60 * 1000;
      const overdueClose = close > 0 && close < ts;
      return (closingSoon || overdueClose) && Number(o.probability || 0) < 50;
    }).map((o) => ({
      id: o.id, name: o.name, stage: o.stage, amount: o.amount,
      probability: o.probability, close_date: o.close_date, owner_id: o.owner_id,
    }));
    const stale = all.filter((o) => !closedRe.test(String(o.stage || '')) && Number(o.updated_at || ts) < ts - 30 * 24 * 60 * 60 * 1000)
      .map((o) => ({ id: o.id, name: o.name, stage: o.stage, amount: o.amount, updated_at: o.updated_at }));
    return {
      ok: true, tool: 'analyze_pipeline',
      data: {
        stages: board.columns.map((c) => ({ stage: c.stage, count: c.count, total: c.total, weighted: c.weighted })),
        total_pipeline: board.columns.reduce((s, c) => s + c.total, 0),
        weighted_pipeline: Math.round(board.columns.reduce((s, c) => s + c.weighted, 0) * 100) / 100,
        at_risk: atRisk,
        stale,
      },
    };
  },
};

const crmUpdateOpportunity: ToolDef = {
  name: 'crm_update_opportunity',
  description: 'Update a sales opportunity (stage, probability, amount, forecast category, close date). Sensitive: routed through human approval unless auto-approved.',
  permission: 'crm:write',
  sensitive: true,
  schema: z.object({
    opportunity_id: z.string().min(1),
    stage: z.string().optional(), probability: z.number().min(0).max(100).optional(),
    amount: z.number().min(0).optional(), forecast_category: z.string().optional(),
    close_date: z.number().optional(),
  }).passthrough(),
  async handler(ctx, input) {
    const opp = await opportunitiesRepo.get(ctx.orgId, String(input.opportunity_id));
    if (!opp) return { ok: false, tool: 'crm_update_opportunity', error: 'Opportunity not found in this workspace.' };
    const patch: Record<string, unknown> = {};
    for (const f of ['stage', 'probability', 'amount', 'forecast_category', 'close_date']) {
      if (input[f] !== undefined) patch[f] = input[f];
    }
    if (!Object.keys(patch).length) return { ok: false, tool: 'crm_update_opportunity', error: 'No updatable fields supplied.' };
    const updated = await opportunitiesRepo.update(ctx.orgId, String(input.opportunity_id), patch);
    return { ok: true, tool: 'crm_update_opportunity', data: { opportunity_id: updated?.id, stage: updated?.stage, probability: updated?.probability } };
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
  crm_update_opportunity: crmUpdateOpportunity,
  analyze_pipeline: analyzePipeline,
  pricing_quote: pricingQuote,
  generate_report: generateReport,
  escalate_to_human: escalate,
  send_email: sendEmail,
  generate_document: generateDocument,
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
    const approvalId = await createApproval(ctx.orgId, ctx.agentId, opts.executionId ?? null, 'tool_execution', { tool: toolName, input: parsed.data });
    await tasksRepo.create(ctx.orgId, { title: `Approval required: ${toolName} by ${ctx.agentName}`, status: 'open', priority: 'high' });
    return { ok: true, tool: toolName, pendingApproval: true, approvalId, data: { approval_id: approvalId } };
  }
  try {
    return await tool.handler(ctx, parsed.data as Record<string, unknown>);
  } catch (e) {
    return { ok: false, tool: toolName, error: e instanceof Error ? e.message : 'Tool execution failed.' };
  }
}
