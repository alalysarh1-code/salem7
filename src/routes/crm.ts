import { Router } from 'express';
import { asyncHandler, requireUser, requireOrg, requireCap, json } from '../core/api.js';
import { badRequest, notFound } from '../core/errors.js';
import { repo, contactsRepo, companiesRepo, leadsRepo, opportunitiesRepo, tasksRepo, ticketsRepo, productsRepo, quotationsRepo, campaignsRepo, pipelinesRepo } from '../models/repo.js';
import { recordAudit, listAudit } from '../models/audit.js';
import { listApprovals } from '../models/agents.js';
import { getDb } from '../core/db.js';
import { jsonGet, jsonSet, uid, now } from '../core/util.js';
import { emitEvent } from '../automation/engine.js';
import type { AppRequest } from '../core/types.js';

export const crmRouter = Router();

const activitiesRepo = repo('activities');
const customFieldsRepo = repo('custom_fields');

const JSON_FIELDS = new Set(['tags', 'custom_fields', 'items', 'audience', 'schedule', 'stages', 'options']);

/** Sanitize a request body against an allowlist; stringify JSON fields. */
function sanitize(body: Record<string, unknown>, allowed: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of allowed) {
    if (!(f in body)) continue;
    const v = body[f];
    if (v === undefined) continue;
    if (JSON_FIELDS.has(f)) {
      out[f] = typeof v === 'string' ? v : jsonSet(v);
    } else if (typeof v === 'object' && v !== null) {
      out[f] = jsonSet(v);
    } else {
      out[f] = v;
    }
  }
  return out;
}

const SORT_ALLOWLIST = new Set([
  'created_at', 'updated_at', 'name', 'first_name', 'title', 'subject',
  'amount', 'score', 'price', 'total', 'probability', 'due_date', 'status', 'stage',
]);

function parseListQuery(req: AppRequest) {
  const q = req.query as Record<string, string>;
  const sort = q.sort && SORT_ALLOWLIST.has(q.sort) ? q.sort : 'created_at';
  return {
    search: q.search || undefined,
    status: q.status || undefined,
    limit: Math.min(Math.max(parseInt(q.limit || '50', 10) || 50, 1), 200),
    offset: Math.max(parseInt(q.offset || '0', 10) || 0, 0),
    orderBy: sort,
    orderDir: (String(q.dir || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC') as 'ASC' | 'DESC',
  };
}

interface CrudOpts {
  base: string;
  repoObj: ReturnType<typeof repo>;
  fields: string[];
  required?: string[];
  event?: string;
  readonly?: boolean;
}

function registerCrud(opts: CrudOpts): void {
  const { base, repoObj, fields, required = [], event, readonly } = opts;

  crmRouter.get(base, requireUser, requireOrg, asyncHandler(async (req, res) => {
    const orgId = req.org!.id;
    const paging = parseListQuery(req as AppRequest);
    const items = repoObj.list(orgId, paging);
    const total = repoObj.count(orgId, paging);
    json(res, 200, { items, total, limit: paging.limit, offset: paging.offset });
  }));

  crmRouter.get(`${base}/:id`, requireUser, requireOrg, asyncHandler(async (req, res) => {
    const item = repoObj.get(req.org!.id, req.params.id);
    if (!item) throw notFound('Record not found in this workspace');
    json(res, 200, { item });
  }));

  if (readonly) return;

  crmRouter.post(base, requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    for (const r of required) {
      if (body[r] === undefined || body[r] === null || body[r] === '') throw badRequest(`Field '${r}' is required`);
    }
    const data = sanitize(body, fields);
    const created = repoObj.create(req.org!.id, data) as Record<string, unknown>;
    recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: `${base}.created`, entity: base, entityId: String(created.id), meta: data });
    if (event) void emitEvent(req.org!.id, event, { data: created });
    json(res, 201, { item: created });
  }));

  crmRouter.patch(`${base}/:id`, requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const data = sanitize(body, fields);
    const updated = repoObj.update(req.org!.id, req.params.id, data);
    if (!updated) throw notFound('Record not found in this workspace');
    recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: `${base}.updated`, entity: base, entityId: req.params.id, meta: data });
    json(res, 200, { item: updated });
  }));

  crmRouter.delete(`${base}/:id`, requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
    const removed = repoObj.remove(req.org!.id, req.params.id);
    if (!removed) throw notFound('Record not found in this workspace');
    recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: `${base}.deleted`, entity: base, entityId: req.params.id });
    json(res, 200, { ok: true });
  }));
}

registerCrud({
  base: '/contacts', repoObj: contactsRepo, event: 'contact.created',
  fields: ['first_name', 'last_name', 'email', 'phone', 'company', 'job_title', 'lifecycle_stage', 'owner_id', 'tags', 'custom_fields'],
});
registerCrud({
  base: '/companies', repoObj: companiesRepo, event: 'company.created',
  fields: ['name', 'industry', 'website', 'phone', 'email', 'address', 'custom_fields'], required: ['name'],
});
registerCrud({
  base: '/leads', repoObj: leadsRepo, event: 'lead.created',
  fields: ['contact_id', 'company_id', 'status', 'score', 'source', 'owner_id', 'notes', 'custom_fields'],
});
registerCrud({
  base: '/opportunities', repoObj: opportunitiesRepo, event: 'opportunity.created',
  fields: ['pipeline_id', 'name', 'contact_id', 'company_id', 'stage', 'amount', 'probability', 'owner_id', 'close_date', 'custom_fields'], required: ['name'],
});
registerCrud({
  base: '/tasks', repoObj: tasksRepo, event: 'task.created',
  fields: ['title', 'description', 'status', 'priority', 'due_date', 'assignee_id', 'related_type', 'related_id'], required: ['title'],
});
registerCrud({
  base: '/tickets', repoObj: ticketsRepo, event: 'ticket.created',
  fields: ['number', 'contact_id', 'subject', 'description', 'status', 'priority', 'channel', 'assigned_to'],
});
registerCrud({
  base: '/products', repoObj: productsRepo, event: 'product.created',
  fields: ['name', 'description', 'sku', 'price', 'currency', 'tax_rate', 'active'], required: ['name'],
});
registerCrud({
  base: '/quotations', repoObj: quotationsRepo, event: 'quotation.created',
  fields: ['number', 'contact_id', 'company_id', 'status', 'items', 'subtotal', 'tax', 'total', 'valid_until'],
});
registerCrud({
  base: '/campaigns', repoObj: campaignsRepo, event: 'campaign.created',
  fields: ['name', 'channel', 'status', 'audience', 'schedule'], required: ['name'],
});
registerCrud({
  base: '/pipelines', repoObj: pipelinesRepo,
  fields: ['name', 'stages'], required: ['name'],
});
registerCrud({
  base: '/activities', repoObj: activitiesRepo,
  fields: ['type', 'subject', 'body', 'related_type', 'related_id', 'owner_id'],
});

/* ---------------- Custom fields ---------------- */
crmRouter.get('/custom-fields', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const items = customFieldsRepo.list(req.org!.id, { limit: 200 });
  json(res, 200, { items });
}));
crmRouter.post('/custom-fields', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  if (!body.entity || !body.name || !body.label || !body.type) throw badRequest('entity, name, label and type are required');
  const created = customFieldsRepo.create(req.org!.id, sanitize(body, ['entity', 'name', 'label', 'type', 'options', 'required']));
  recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'custom_field.created', entity: 'custom_fields', entityId: String((created as Record<string, unknown>).id) });
  json(res, 201, { item: created });
}));
crmRouter.delete('/custom-fields/:id', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  const removed = customFieldsRepo.remove(req.org!.id, req.params.id);
  if (!removed) throw notFound('Custom field not found');
  json(res, 200, { ok: true });
}));

/* ---------------- Dashboard & analytics ---------------- */
crmRouter.get('/dashboard', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const orgId = req.org!.id;
  const db = getDb();
  const executionsToday = (db.prepare("SELECT COUNT(*) AS c FROM agent_executions WHERE org_id = ? AND created_at >= ?").get(orgId, now() - 24 * 60 * 60 * 1000) as { c: number }).c;
  const pipeline = db.prepare('SELECT stage, COUNT(*) AS c, COALESCE(SUM(amount),0) AS total FROM opportunities WHERE org_id = ? GROUP BY stage').all(orgId);
  const recentAudit = listAudit(orgId, 10);
  json(res, 200, {
    counts: {
      contacts: contactsRepo.count(orgId),
      companies: companiesRepo.count(orgId),
      leads: leadsRepo.count(orgId),
      opportunities: opportunitiesRepo.count(orgId),
      openTickets: ticketsRepo.count(orgId, { status: 'open' }),
      openTasks: tasksRepo.count(orgId, { status: 'open' }),
      products: productsRepo.count(orgId),
      campaigns: campaignsRepo.count(orgId),
    },
    pipeline,
    agentExecutions24h: executionsToday,
    recentActivity: recentAudit,
  });
}));

/* ---------------- Global search ---------------- */
crmRouter.get('/search', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const q = String((req.query.q as string) || '');
  if (!q) throw badRequest('Query parameter q is required');
  const orgId = req.org!.id;
  const results = {
    contacts: contactsRepo.list(orgId, { search: q, limit: 10 }),
    companies: companiesRepo.list(orgId, { search: q, limit: 10 }),
    leads: leadsRepo.list(orgId, { search: q, limit: 10 }),
    opportunities: opportunitiesRepo.list(orgId, { search: q, limit: 10 }),
    tickets: ticketsRepo.list(orgId, { search: q, limit: 10 }),
    tasks: tasksRepo.list(orgId, { search: q, limit: 10 }),
  };
  json(res, 200, { query: q, results });
}));

/* ---------------- Audit trail ---------------- */
crmRouter.get('/audit', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(String(req.query.limit || '50'), 10) || 50, 1), 200);
  json(res, 200, { items: listAudit(req.org!.id, limit) });
}));

/* ---------------- Import / export ---------------- */
const ENTITY_MAP: Record<string, { repoObj: ReturnType<typeof repo>; fields: string[] }> = {
  contacts: { repoObj: contactsRepo, fields: ['first_name', 'last_name', 'email', 'phone', 'company', 'job_title', 'lifecycle_stage'] },
  companies: { repoObj: companiesRepo, fields: ['name', 'industry', 'website', 'phone', 'email', 'address'] },
  leads: { repoObj: leadsRepo, fields: ['contact_id', 'company_id', 'status', 'score', 'source', 'owner_id', 'notes'] },
  opportunities: { repoObj: opportunitiesRepo, fields: ['name', 'contact_id', 'company_id', 'stage', 'amount', 'probability', 'owner_id'] },
  tasks: { repoObj: tasksRepo, fields: ['title', 'description', 'status', 'priority', 'due_date', 'assignee_id'] },
  tickets: { repoObj: ticketsRepo, fields: ['contact_id', 'subject', 'description', 'status', 'priority', 'channel'] },
  products: { repoObj: productsRepo, fields: ['name', 'description', 'sku', 'price', 'currency', 'tax_rate', 'active'] },
};

crmRouter.post('/import', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const entity = String(body.entity || '');
  const rows = Array.isArray(body.rows) ? (body.rows as Array<Record<string, unknown>>) : null;
  const target = ENTITY_MAP[entity];
  if (!target || !rows) throw badRequest('entity (contacts|companies|leads|opportunities|tasks|tickets|products) and rows[] are required');
  let created = 0;
  for (const row of rows.slice(0, 500)) {
    target.repoObj.create(req.org!.id, sanitize(row, target.fields));
    created++;
  }
  recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'import', entity, meta: { count: created } });
  json(res, 201, { created, entity });
}));

crmRouter.get('/export', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const entity = String(req.query.entity || '');
  const target = ENTITY_MAP[entity];
  if (!target) throw badRequest('entity is required');
  const rows = target.repoObj.list(req.org!.id, { limit: 500 });
  const format = String(req.query.format || 'json');
  if (format === 'csv') {
    const keys = Array.from(new Set(rows.flatMap((r) => Object.keys(r as Record<string, unknown>))));
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [keys.join(','), ...rows.map((r) => keys.map((k) => esc((r as Record<string, unknown>)[k])).join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${entity}.csv"`);
    res.status(200).send(csv);
    return;
  }
  json(res, 200, { entity, count: rows.length, rows });
}));

/* ---------------- Notifications (derived from live records) ---------------- */
crmRouter.get('/notifications', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const orgId = req.org!.id;
  const ts = now();
  const allTasks = tasksRepo.list(orgId, { limit: 100, orderBy: 'due_date', orderDir: 'ASC' });
  const overdueTasks = allTasks.filter((t) => t.due_date && Number(t.due_date) < ts && t.status !== 'done');
  const dueSoonTasks = allTasks.filter((t) => t.due_date && Number(t.due_date) >= ts && Number(t.due_date) <= ts + 48 * 60 * 60 * 1000 && t.status !== 'done');
  const highTickets = ticketsRepo.list(orgId, { status: 'open', limit: 50 }).filter((t) => t.priority === 'high');
  const pendingApprovals = listApprovals(orgId, 'pending');
  const items = [
    ...overdueTasks.map((t) => ({ kind: 'overdue_task', title: String(t.title || ''), id: t.id, due_date: t.due_date, priority: t.priority })),
    ...dueSoonTasks.map((t) => ({ kind: 'due_soon_task', title: String(t.title || ''), id: t.id, due_date: t.due_date, priority: t.priority })),
    ...highTickets.map((t) => ({ kind: 'high_priority_ticket', title: String(t.subject || t.number || ''), id: t.id, priority: t.priority })),
    ...pendingApprovals.map((a) => ({ kind: 'pending_approval', title: String(a.type || 'Approval'), id: a.id, expires_at: (a as Record<string, unknown>).expires_at ?? null })),
  ];
  json(res, 200, {
    counts: { overdueTasks: overdueTasks.length, dueSoonTasks: dueSoonTasks.length, highTickets: highTickets.length, pendingApprovals: pendingApprovals.length, total: items.length },
    items,
  });
}));

/* ---------------- Analytics ---------------- */
crmRouter.get('/analytics/overview', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const orgId = req.org!.id;
  const db = getDb();
  const byDay = db.prepare(
    `SELECT date(created_at/1000,'unixepoch') AS day, COUNT(*) AS c FROM agent_executions WHERE org_id = ? GROUP BY day ORDER BY day DESC LIMIT 14`,
  ).all(orgId);
  const intents = db.prepare('SELECT intent, COUNT(*) AS c FROM agent_executions WHERE org_id = ? GROUP BY intent ORDER BY c DESC').all(orgId);
  const ticketStatus = db.prepare('SELECT status, COUNT(*) AS c FROM tickets WHERE org_id = ? GROUP BY status').all(orgId);
  const leadStatus = db.prepare('SELECT status, COUNT(*) AS c FROM leads WHERE org_id = ? GROUP BY status').all(orgId);
  json(res, 200, { executionsByDay: byDay, intents, ticketStatus, leadStatus });
}));

export { uid as _crmUid, jsonGet as _crmJsonGet };
