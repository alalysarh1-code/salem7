import { Router } from 'express';
import { asyncHandler, requireUser, requireOrg, requireCap, json } from '../core/api.js';
import { badRequest, notFound } from '../core/errors.js';
import { repo, contactsRepo, companiesRepo, leadsRepo, opportunitiesRepo, tasksRepo, ticketsRepo, productsRepo, quotationsRepo, campaignsRepo, pipelinesRepo } from '../models/repo.js';
import { recordAudit, listAudit } from '../models/audit.js';
import { listApprovals } from '../models/agents.js';
import { getDb } from '../core/db.js';
import { jsonGet, jsonSet, uid, now } from '../core/util.js';
import { emitEvent } from '../automation/engine.js';
import {
  scoreLead, gradeForScore, pickLeadOwner, pipelineBoard, forecastByOwner,
  groupedReport, findContactDuplicates, mergeContacts, listCampaignMembers,
  addCampaignMember, campaignStats, slaDueAt, breachedTickets,
} from '../models/sales.js';
import { validateRecord, listValidationRules, createValidationRule, deleteValidationRule } from '../models/validation.js';
import {
  listCustomObjects, getCustomObjectBySlug, createCustomObject, deleteCustomObject,
  listCustomRecords, getCustomRecord, createCustomRecord, updateCustomRecord, deleteCustomRecord,
  validateCustomRecord, presentRecord, objectFields, type CustomFieldDef,
} from '../models/customObjects.js';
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
  'amount', 'score', 'price', 'total', 'probability', 'due_date', 'status', 'stage', 'grade',
]);

/** Query params allowed as equality filters on list endpoints (columns are
 * re-validated against the real table schema inside the repo). */
const FILTER_PARAMS = ['grade', 'stage', 'priority', 'channel', 'source', 'owner_id', 'forecast_category', 'lifecycle_stage', 'status'];

function parseListQuery(req: AppRequest) {
  const q = req.query as Record<string, string>;
  const sort = q.sort && SORT_ALLOWLIST.has(q.sort) ? q.sort : 'created_at';
  const filters: Record<string, string> = {};
  for (const f of FILTER_PARAMS) {
    if (f !== 'status' && q[f]) filters[f] = String(q[f]);
  }
  return {
    search: q.search || undefined,
    status: q.status || undefined,
    filters: Object.keys(filters).length ? filters : undefined,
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
  /** Post-create enrichment: return a patch applied immediately (scoring, SLA…). */
  decorate?: (orgId: string, item: Record<string, unknown>, body: Record<string, unknown>) => Record<string, unknown> | undefined | Promise<Record<string, unknown> | undefined>;
  /** Post-update enrichment, same contract as decorate. */
  decorateUpdate?: (orgId: string, item: Record<string, unknown>, body: Record<string, unknown>) => Record<string, unknown> | undefined | Promise<Record<string, unknown> | undefined>;
}

async function registerCrud(opts: CrudOpts): Promise<void>{
  const { base, repoObj, fields, required = [], event, readonly } = opts;

  crmRouter.get(base, requireUser, requireOrg, asyncHandler(async (req, res) => {
    const orgId = req.org!.id;
    const paging = parseListQuery(req as AppRequest);
    const items = await repoObj.list(orgId, paging);
    const total = await repoObj.count(orgId, paging);
    json(res, 200, { items, total, limit: paging.limit, offset: paging.offset });
  }));

  crmRouter.get(`${base}/:id`, requireUser, requireOrg, asyncHandler(async (req, res) => {
    const item = await repoObj.get(req.org!.id, req.params.id);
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
    const validationErrors = await validateRecord(req.org!.id, base.slice(1), data, 'create');
    if (validationErrors.length) throw badRequest(validationErrors.join('; '));
    let created = await repoObj.create(req.org!.id, data) as Record<string, unknown>;
    const patch = await opts.decorate?.(req.org!.id, created, body);
    if (patch && Object.keys(patch).length) {
      created = (await repoObj.update(req.org!.id, String(created.id), patch) as Record<string, unknown>) ?? { ...created, ...patch };
    }
    await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: `${base}.created`, entity: base, entityId: String(created.id), meta: data });
    if (event) void emitEvent(req.org!.id, event, { data: created });
    json(res, 201, { item: created });
  }));

  crmRouter.patch(`${base}/:id`, requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const data = sanitize(body, fields);
    const validationErrors = await validateRecord(req.org!.id, base.slice(1), data, 'update');
    if (validationErrors.length) throw badRequest(validationErrors.join('; '));
    let updated = await repoObj.update(req.org!.id, req.params.id, data);
    if (!updated) throw notFound('Record not found in this workspace');
    const patch = await opts.decorateUpdate?.(req.org!.id, updated as Record<string, unknown>, body);
    if (patch && Object.keys(patch).length) {
      updated = await repoObj.update(req.org!.id, req.params.id, patch) ?? updated;
    }
    await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: `${base}.updated`, entity: base, entityId: req.params.id, meta: data });
    json(res, 200, { item: updated });
  }));

  crmRouter.delete(`${base}/:id`, requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
    const removed = await repoObj.remove(req.org!.id, req.params.id);
    if (!removed) throw notFound('Record not found in this workspace');
    await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: `${base}.deleted`, entity: base, entityId: req.params.id });
    json(res, 200, { ok: true });
  }));
}

/* Duplicate detection MUST be registered before GET /contacts/:id. */
crmRouter.get('/contacts/duplicates', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const groups = await findContactDuplicates(req.org!.id);
  json(res, 200, { groups, total: groups.length });
}));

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
  decorate: async (orgId, item, body) => {
    const patch: Record<string, unknown> = {};
    // Score is system-derived from contact/company signals; an explicit
    // imported score (>0) on CREATE is honoured, grade always derives.
    if (typeof body.score === 'number' && body.score > 0) {
      patch.score = Math.min(100, Math.max(0, Math.round(body.score)));
      patch.grade = await gradeForScore(Number(patch.score));
    } else {
      const s = await scoreLead(orgId, item);
      patch.score = s.score;
      patch.grade = s.grade;
    }
    if (!item.owner_id) {
      const owner = await pickLeadOwner(orgId);
      if (owner) patch.owner_id = owner;
    }
    return patch;
  },
  decorateUpdate: async (orgId, item) => {
    // Signals may have changed (contact linked, source edited, notes added):
    // recompute deterministically so score/grade never go stale.
    const s = await scoreLead(orgId, item);
    return { score: s.score, grade: s.grade };
  },
});
registerCrud({
  base: '/opportunities', repoObj: opportunitiesRepo, event: 'opportunity.created',
  fields: ['pipeline_id', 'name', 'contact_id', 'company_id', 'stage', 'amount', 'probability', 'owner_id', 'close_date', 'forecast_category', 'custom_fields'], required: ['name'],
});
registerCrud({
  base: '/tasks', repoObj: tasksRepo, event: 'task.created',
  fields: ['title', 'description', 'status', 'priority', 'due_date', 'assignee_id', 'related_type', 'related_id'], required: ['title'],
});
registerCrud({
  base: '/tickets', repoObj: ticketsRepo, event: 'ticket.created',
  fields: ['number', 'contact_id', 'subject', 'description', 'status', 'priority', 'channel', 'assigned_to'],
  decorate: (_orgId, item) => ({ sla_due_at: slaDueAt(item.priority) }),
  decorateUpdate: (_orgId, item, body) => (body.priority !== undefined ? { sla_due_at: slaDueAt(item.priority) } : undefined),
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
  fields: ['name', 'channel', 'status', 'audience', 'schedule', 'budget', 'expected_revenue', 'actual_cost'], required: ['name'],
});
registerCrud({
  base: '/pipelines', repoObj: pipelinesRepo,
  fields: ['name', 'stages'], required: ['name'],
});
/* Activity timeline MUST be registered before GET /activities/:id. */
crmRouter.get('/activities/timeline', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const relatedType = String(req.query.related_type || '');
  const relatedId = String(req.query.related_id || '');
  if (!relatedType || !relatedId) throw badRequest('related_type and related_id are required');
  const db = getDb();
  const items = await db.prepare(
    `SELECT * FROM activities WHERE org_id = ? AND related_type = ? AND related_id = ?
     ORDER BY COALESCE(done_at, due_at, created_at) DESC, created_at DESC LIMIT 200`,
  ).all(req.org!.id, relatedType, relatedId);
  const open = (items as Array<Record<string, unknown>>).filter((a) => !a.done_at && a.due_at);
  json(res, 200, { items, open_followups: open.length });
}));

registerCrud({
  base: '/activities', repoObj: activitiesRepo,
  fields: ['type', 'subject', 'body', 'related_type', 'related_id', 'owner_id', 'due_at', 'done_at'],
});

/* ---------------- Sales engine: pipeline, forecast, reports ---------------- */

crmRouter.get('/pipeline/board', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const pipelineId = req.query.pipeline_id ? String(req.query.pipeline_id) : undefined;
  json(res, 200, await pipelineBoard(req.org!.id, pipelineId));
}));

crmRouter.get('/forecast', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const { byOwner, byCategory } = await forecastByOwner(req.org!.id);
  json(res, 200, { by_owner: byOwner, by_category: byCategory });
}));

crmRouter.get('/reports/summary', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const entity = String(req.query.entity || 'opportunities');
  const groupBy = String(req.query.group_by || (entity === 'leads' ? 'status' : entity === 'tickets' ? 'status' : 'stage'));
  const report = await groupedReport(req.org!.id, entity, groupBy);
  if (!report) throw badRequest('entity/group_by combination is not supported');
  json(res, 200, report);
}));

/* ---------------- Lead rescoring ---------------- */

crmRouter.post('/leads/:id/rescore', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  const orgId = req.org!.id;
  const lead = await leadsRepo.get(orgId, req.params.id) as Record<string, unknown> | undefined;
  if (!lead) throw notFound('Lead not found in this workspace');
  const body = (req.body ?? {}) as Record<string, unknown>;
  let patch: Record<string, unknown>;
  if (typeof body.score === 'number') {
    const score = Math.min(100, Math.max(0, Math.round(body.score)));
    patch = { score, grade: await gradeForScore(score) };
  } else {
    const s = await scoreLead(orgId, lead);
    patch = { score: s.score, grade: s.grade };
  }
  const updated = await leadsRepo.update(orgId, req.params.id, patch);
  await recordAudit({ orgId, userId: req.user!.id, action: 'lead.rescored', entity: 'leads', entityId: req.params.id, meta: patch });
  json(res, 200, { item: updated });
}));

/* ---------------- Contact merge ---------------- */

crmRouter.post('/contacts/:id/merge', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const keepId = String(body.keep_id || '');
  if (!keepId || keepId === req.params.id) throw badRequest('keep_id (a different contact) is required');
  const merged = await mergeContacts(req.org!.id, keepId, req.params.id);
  if (!merged) throw notFound('Source or target contact not found in this workspace');
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'contact.merged', entity: 'contacts', entityId: req.params.id, meta: { keep_id: keepId } });
  json(res, 200, { item: merged });
}));

/* ---------------- Campaign membership & stats ---------------- */

crmRouter.get('/campaigns/:id/members', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const campaign = await campaignsRepo.get(req.org!.id, req.params.id);
  if (!campaign) throw notFound('Campaign not found in this workspace');
  json(res, 200, { items: await listCampaignMembers(req.org!.id, req.params.id) });
}));

crmRouter.post('/campaigns/:id/members', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  const campaign = await campaignsRepo.get(req.org!.id, req.params.id);
  if (!campaign) throw notFound('Campaign not found in this workspace');
  const body = (req.body ?? {}) as Record<string, unknown>;
  const memberType = String(body.member_type || '');
  const memberId = String(body.member_id || '');
  if (!['contact', 'lead'].includes(memberType) || !memberId) throw badRequest('member_type (contact|lead) and member_id are required');
  const member = await addCampaignMember(req.org!.id, req.params.id, memberType, memberId, String(body.status || 'sent'));
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'campaign.member_added', entity: 'campaigns', entityId: req.params.id, meta: { member_type: memberType, member_id: memberId } });
  json(res, 201, { item: member });
}));

crmRouter.patch('/campaigns/:id/members/:memberId', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const status = String(body.status || '');
  if (!status) throw badRequest('status is required');
  const db = getDb();
  const r = await db.prepare('UPDATE campaign_members SET status = ?, updated_at = ? WHERE org_id = ? AND campaign_id = ? AND id = ?')
    .run(status, now(), req.org!.id, req.params.id, req.params.memberId);
  if (!r.changes) throw notFound('Campaign member not found');
  const item = await db.prepare('SELECT * FROM campaign_members WHERE org_id = ? AND id = ?').get(req.org!.id, req.params.memberId);
  json(res, 200, { item });
}));

crmRouter.delete('/campaigns/:id/members/:memberId', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  const r = await getDb().prepare('DELETE FROM campaign_members WHERE org_id = ? AND campaign_id = ? AND id = ?')
    .run(req.org!.id, req.params.id, req.params.memberId);
  if (!r.changes) throw notFound('Campaign member not found');
  json(res, 200, { ok: true });
}));

crmRouter.get('/campaigns/:id/stats', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const campaign = await campaignsRepo.get(req.org!.id, req.params.id) as Record<string, unknown> | undefined;
  if (!campaign) throw notFound('Campaign not found in this workspace');
  json(res, 200, await campaignStats(req.org!.id, campaign));
}));

/* ---------------- Activity completion ---------------- */

crmRouter.post('/activities/:id/complete', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  const item = await activitiesRepo.get(req.org!.id, req.params.id) as Record<string, unknown> | undefined;
  if (!item) throw notFound('Activity not found in this workspace');
  const updated = await activitiesRepo.update(req.org!.id, req.params.id, { done_at: now() });
  json(res, 200, { item: updated });
}));

/* ---------------- Custom Objects (tenant-defined entities) ---------------- */

function presentCustomObject(obj: Awaited<ReturnType<typeof listCustomObjects>>[number]) {
  return { ...obj, fields: jsonGet(obj.fields, []), layout: jsonGet(obj.layout, {}) };
}

crmRouter.get('/custom-objects', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { items: (await listCustomObjects(req.org!.id)).map(presentCustomObject) });
}));

crmRouter.post('/custom-objects', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const label = String(body.label || '').trim();
  if (!label) throw badRequest('label is required');
  const fieldsRaw = Array.isArray(body.fields) ? body.fields : [];
  const fields: CustomFieldDef[] = [];
  for (const f of fieldsRaw as Array<Record<string, unknown>>) {
    const name = String(f.name || '').trim();
    const type = String(f.type || 'text');
    if (!name || !/^[a-z][a-z0-9_]*$/.test(name)) throw badRequest(`Invalid field name '${name}' (use snake_case starting with a letter)`);
    if (!['text', 'number', 'email', 'phone', 'select', 'date', 'boolean', 'reference'].includes(type)) throw badRequest(`Unsupported field type '${type}'`);
    fields.push({
      name, label: String(f.label || name), type: type as CustomFieldDef['type'],
      required: Boolean(f.required),
      options: Array.isArray(f.options) ? (f.options as unknown[]).map(String) : undefined,
      reference: f.reference ? String(f.reference) : undefined,
    });
  }
  let created;
  try {
    created = await createCustomObject(req.org!.id, {
      slug: body.slug ? String(body.slug) : undefined,
      label, label_ar: body.label_ar ? String(body.label_ar) : undefined,
      fields, icon: body.icon ? String(body.icon) : undefined,
      layout: body.layout && typeof body.layout === 'object' ? body.layout : undefined,
    });
  } catch (e) {
    throw badRequest(e instanceof Error ? e.message : 'Could not create custom object');
  }
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'custom_object.created', entity: 'custom_objects', entityId: created.id, meta: { slug: created.slug } });
  json(res, 201, { item: presentCustomObject(created) });
}));

crmRouter.delete('/custom-objects/:id', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  if (!await deleteCustomObject(req.org!.id, req.params.id)) throw notFound('Custom object not found');
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'custom_object.deleted', entity: 'custom_objects', entityId: req.params.id });
  json(res, 200, { ok: true });
}));

crmRouter.get('/custom-objects/:slug/records', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const obj = await getCustomObjectBySlug(req.org!.id, req.params.slug);
  if (!obj) throw notFound('Custom object not found');
  const { items, total } = await listCustomRecords(req.org!.id, obj, {
    search: String(req.query.search || '') || undefined, limit: 200,
  });
  json(res, 200, { items: items.map((r) => presentRecord(obj, r)), total, object: presentCustomObject(obj) });
}));

crmRouter.post('/custom-objects/:slug/records', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  const obj = await getCustomObjectBySlug(req.org!.id, req.params.slug);
  if (!obj) throw notFound('Custom object not found');
  const body = (req.body ?? {}) as Record<string, unknown>;
  const data = (body.data && typeof body.data === 'object' ? body.data : body) as Record<string, unknown>;
  const { data: clean, errors } = await validateCustomRecord(req.org!.id, obj, data, 'create');
  if (errors.length) throw badRequest(errors.join('; '));
  const record = await createCustomRecord(req.org!.id, obj, clean!, typeof body.owner_id === 'string' ? body.owner_id : req.user!.id);
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'custom_record.created', entity: `custom:${obj.slug}`, entityId: record.id });
  json(res, 201, { item: presentRecord(obj, record) });
}));

crmRouter.get('/custom-objects/:slug/records/:recordId', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const obj = await getCustomObjectBySlug(req.org!.id, req.params.slug);
  if (!obj) throw notFound('Custom object not found');
  const record = await getCustomRecord(req.org!.id, obj, req.params.recordId);
  if (!record) throw notFound('Record not found');
  json(res, 200, { item: presentRecord(obj, record) });
}));

crmRouter.patch('/custom-objects/:slug/records/:recordId', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  const obj = await getCustomObjectBySlug(req.org!.id, req.params.slug);
  if (!obj) throw notFound('Custom object not found');
  const body = (req.body ?? {}) as Record<string, unknown>;
  const data = (body.data && typeof body.data === 'object' ? body.data : body) as Record<string, unknown>;
  const { errors } = await validateCustomRecord(req.org!.id, obj, data, 'update');
  if (errors.length) throw badRequest(errors.join('; '));
  const updated = await updateCustomRecord(req.org!.id, obj, req.params.recordId, data);
  if (!updated) throw notFound('Record not found');
  json(res, 200, { item: presentRecord(obj, updated) });
}));

crmRouter.delete('/custom-objects/:slug/records/:recordId', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  const obj = await getCustomObjectBySlug(req.org!.id, req.params.slug);
  if (!obj) throw notFound('Custom object not found');
  if (!await deleteCustomRecord(req.org!.id, obj, req.params.recordId)) throw notFound('Record not found');
  json(res, 200, { ok: true });
}));

/* ---------------- Validation rules ---------------- */

crmRouter.get('/validation-rules', requireUser, requireOrg, asyncHandler(async (req, res) => {
  json(res, 200, { items: await listValidationRules(req.org!.id, String(req.query.entity || '') || undefined) });
}));

crmRouter.post('/validation-rules', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const entity = String(body.entity || '').trim();
  const field = String(body.field || '').trim();
  const rule = String(body.rule || '').trim();
  const ALLOWED = ['required', 'min_length', 'max_length', 'min', 'max', 'pattern', 'enum', 'email', 'phone'];
  if (!entity || !field || !ALLOWED.includes(rule)) throw badRequest(`entity, field and a valid rule (${ALLOWED.join('|')}) are required`);
  const created = await createValidationRule(req.org!.id, { entity, field, rule, param: body.param, message: body.message ? String(body.message) : undefined });
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'validation_rule.created', entity: 'validation_rules', entityId: created.id, meta: { entity, field, rule } });
  json(res, 201, { item: created });
}));

crmRouter.delete('/validation-rules/:id', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  if (!await deleteValidationRule(req.org!.id, req.params.id)) throw notFound('Validation rule not found');
  json(res, 200, { ok: true });
}));

/* ---------------- Related records (record detail pages) ---------------- */

const RELATED_MAP: Record<string, { repoObj: ReturnType<typeof repo>; key: string; singular: string }> = {
  leads: { repoObj: leadsRepo, key: 'contact_id', singular: 'lead' },
  opportunities: { repoObj: opportunitiesRepo, key: 'contact_id', singular: 'opportunity' },
  tickets: { repoObj: ticketsRepo, key: 'contact_id', singular: 'ticket' },
  quotations: { repoObj: quotationsRepo, key: 'contact_id', singular: 'quotation' },
};

crmRouter.get('/:entity/:id/related', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const orgId = req.org!.id;
  const entity = req.params.entity;
  const id = req.params.id;
  const db = getDb();
  const byContact = async (table: string) => db.prepare(`SELECT * FROM ${table} WHERE org_id = ? AND contact_id = ? ORDER BY created_at DESC LIMIT 100`).all(orgId, id);
  const byRelated = async (type: string) => db.prepare('SELECT * FROM activities WHERE org_id = ? AND related_type = ? AND related_id = ? ORDER BY created_at DESC LIMIT 100').all(orgId, type, id);
  let item: Record<string, unknown> | undefined;
  const related: Record<string, unknown> = {};
  if (entity === 'contacts') {
    item = await contactsRepo.get(orgId, id) as Record<string, unknown> | undefined;
    if (item) {
      related.leads = await byContact('leads');
      related.opportunities = await byContact('opportunities');
      related.tickets = await byContact('tickets');
      related.quotations = await byContact('quotations');
      related.activities = await byRelated('contact');
    }
  } else if (entity === 'companies') {
    item = await companiesRepo.get(orgId, id) as Record<string, unknown> | undefined;
    if (item) {
      related.leads = await db.prepare('SELECT * FROM leads WHERE org_id = ? AND company_id = ? ORDER BY created_at DESC LIMIT 100').all(orgId, id);
      related.opportunities = await db.prepare('SELECT * FROM opportunities WHERE org_id = ? AND company_id = ? ORDER BY created_at DESC LIMIT 100').all(orgId, id);
      related.activities = await byRelated('company');
    }
  } else if (RELATED_MAP[entity]) {
    const cfg = RELATED_MAP[entity];
    item = await cfg.repoObj.get(orgId, id) as Record<string, unknown> | undefined;
    if (item) {
      if (item.contact_id) related.contact = await contactsRepo.get(orgId, String(item.contact_id)) ?? null;
      if (item.company_id) related.company = await companiesRepo.get(orgId, String(item.company_id)) ?? null;
      related.tasks = await db.prepare('SELECT * FROM tasks WHERE org_id = ? AND related_type = ? AND related_id = ? ORDER BY created_at DESC LIMIT 100').all(orgId, cfg.singular, id);
      related.activities = await byRelated(cfg.singular);
    }
  } else {
    throw notFound('Related records are not available for this entity');
  }
  if (!item) throw notFound('Record not found in this workspace');
  json(res, 200, { item, related });
}));

/* ---------------- Custom fields ---------------- */
crmRouter.get('/custom-fields', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const items = await customFieldsRepo.list(req.org!.id, { limit: 200 });
  json(res, 200, { items });
}));
crmRouter.post('/custom-fields', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  if (!body.entity || !body.name || !body.label || !body.type) throw badRequest('entity, name, label and type are required');
  const created = await customFieldsRepo.create(req.org!.id, sanitize(body, ['entity', 'name', 'label', 'type', 'options', 'required']));
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'custom_field.created', entity: 'custom_fields', entityId: String((created as Record<string, unknown>).id) });
  json(res, 201, { item: created });
}));
crmRouter.delete('/custom-fields/:id', requireUser, requireOrg, requireCap('edit_crm'), asyncHandler(async (req, res) => {
  const removed = await customFieldsRepo.remove(req.org!.id, req.params.id);
  if (!removed) throw notFound('Custom field not found');
  json(res, 200, { ok: true });
}));

/* ---------------- Dashboard & analytics ---------------- */
crmRouter.get('/dashboard', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const orgId = req.org!.id;
  const db = getDb();
  const executionsToday = (await db.prepare("SELECT COUNT(*) AS c FROM agent_executions WHERE org_id = ? AND created_at >= ?").get(orgId, now() - 24 * 60 * 60 * 1000) as { c: number }).c;
  const pipeline = await db.prepare('SELECT stage, COUNT(*) AS c, COALESCE(SUM(amount),0) AS total FROM opportunities WHERE org_id = ? GROUP BY stage').all(orgId);
  const recentAudit = await listAudit(orgId, 10);
  json(res, 200, {
    counts: {
      contacts: await contactsRepo.count(orgId),
      companies: await companiesRepo.count(orgId),
      leads: await leadsRepo.count(orgId),
      opportunities: await opportunitiesRepo.count(orgId),
      openTickets: await ticketsRepo.count(orgId, { status: 'open' }),
      openTasks: await tasksRepo.count(orgId, { status: 'open' }),
      products: await productsRepo.count(orgId),
      campaigns: await campaignsRepo.count(orgId),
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
    contacts: await contactsRepo.list(orgId, { search: q, limit: 10 }),
    companies: await companiesRepo.list(orgId, { search: q, limit: 10 }),
    leads: await leadsRepo.list(orgId, { search: q, limit: 10 }),
    opportunities: await opportunitiesRepo.list(orgId, { search: q, limit: 10 }),
    tickets: await ticketsRepo.list(orgId, { search: q, limit: 10 }),
    tasks: await tasksRepo.list(orgId, { search: q, limit: 10 }),
  };
  json(res, 200, { query: q, results });
}));

/* ---------------- Audit trail ---------------- */
crmRouter.get('/audit', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(String(req.query.limit || '50'), 10) || 50, 1), 200);
  json(res, 200, { items: await listAudit(req.org!.id, limit) });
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
    await target.repoObj.create(req.org!.id, sanitize(row, target.fields));
    created++;
  }
  await recordAudit({ orgId: req.org!.id, userId: req.user!.id, action: 'import', entity, meta: { count: created } });
  json(res, 201, { created, entity });
}));

crmRouter.get('/export', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const entity = String(req.query.entity || '');
  const target = ENTITY_MAP[entity];
  if (!target) throw badRequest('entity is required');
  const rows = await target.repoObj.list(req.org!.id, { limit: 500 });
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
  const allTasks = await tasksRepo.list(orgId, { limit: 100, orderBy: 'due_date', orderDir: 'ASC' });
  const overdueTasks = allTasks.filter((t) => t.due_date && Number(t.due_date) < ts && t.status !== 'done');
  const dueSoonTasks = allTasks.filter((t) => t.due_date && Number(t.due_date) >= ts && Number(t.due_date) <= ts + 48 * 60 * 60 * 1000 && t.status !== 'done');
  const highTickets = (await ticketsRepo.list(orgId, { status: 'open', limit: 50 })).filter((t) => t.priority === 'high');
  const slaBreaches = await breachedTickets(orgId);
  const pendingApprovals = await listApprovals(orgId, 'pending');
  const items = [
    ...overdueTasks.map((t) => ({ kind: 'overdue_task', title: String(t.title || ''), id: t.id, due_date: t.due_date, priority: t.priority })),
    ...dueSoonTasks.map((t) => ({ kind: 'due_soon_task', title: String(t.title || ''), id: t.id, due_date: t.due_date, priority: t.priority })),
    ...highTickets.map((t) => ({ kind: 'high_priority_ticket', title: String(t.subject || t.number || ''), id: t.id, priority: t.priority })),
    ...slaBreaches.map((t) => ({ kind: 'sla_breach', title: String(t.subject || t.number || ''), id: t.id, priority: t.priority, sla_due_at: t.sla_due_at })),
    ...pendingApprovals.map((a) => ({ kind: 'pending_approval', title: String(a.type || 'Approval'), id: a.id, expires_at: (a as Record<string, unknown>).expires_at ?? null })),
  ];
  json(res, 200, {
    counts: { overdueTasks: overdueTasks.length, dueSoonTasks: dueSoonTasks.length, highTickets: highTickets.length, slaBreaches: slaBreaches.length, pendingApprovals: pendingApprovals.length, total: items.length },
    items,
  });
}));

/* ---------------- Analytics ---------------- */
crmRouter.get('/analytics/overview', requireUser, requireOrg, asyncHandler(async (req, res) => {
  const orgId = req.org!.id;
  const db = getDb();
  const byDay = await db.prepare(
    `SELECT date(created_at/1000,'unixepoch') AS day, COUNT(*) AS c FROM agent_executions WHERE org_id = ? GROUP BY day ORDER BY day DESC LIMIT 14`,
  ).all(orgId);
  const intents = await db.prepare('SELECT intent, COUNT(*) AS c FROM agent_executions WHERE org_id = ? GROUP BY intent ORDER BY c DESC').all(orgId);
  const ticketStatus = await db.prepare('SELECT status, COUNT(*) AS c FROM tickets WHERE org_id = ? GROUP BY status').all(orgId);
  const leadStatus = await db.prepare('SELECT status, COUNT(*) AS c FROM leads WHERE org_id = ? GROUP BY status').all(orgId);
  json(res, 200, { executionsByDay: byDay, intents, ticketStatus, leadStatus });
}));

export { uid as _crmUid, jsonGet as _crmJsonGet };
