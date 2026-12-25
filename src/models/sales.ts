import { getDb } from '../core/db.js';
import { now, uid } from '../core/util.js';
import { contactsRepo } from './repo.js';
import { listMembers } from './orgs.js';

/**
 * Salesforce-class sales engine pieces on top of the generic CRM repos:
 * deterministic lead scoring + grading, round-robin lead ownership,
 * pipeline board, weighted forecast, grouped reports, duplicate
 * detection/merge, campaign membership, and ticket SLAs.
 */

type Row = Record<string, unknown>;

/* ---------------- Lead scoring & assignment ---------------- */

const SOURCE_POINTS: Record<string, number> = {
  referral: 20, demo: 18, 'trade-show': 15, webinar: 12, website: 10,
  partner: 15, ads: 8, 'social-media': 6, cold: 4, manual: 5, workflow: 5, import: 3,
};

export function gradeForScore(score: number): string {
  if (score >= 75) return 'A';
  if (score >= 50) return 'B';
  if (score >= 25) return 'C';
  return 'D';
}

/** Score a lead 0–100 from the linked contact/company signals. Transferable
 * to explicit scoring later; deterministic today so tests and demos agree. */
export async function scoreLead(orgId: string, lead: Row): Promise<{ score: number; grade: string }> {
  let score = 0;
  const contactId = lead.contact_id ? String(lead.contact_id) : '';
  const contact = contactId ? (await contactsRepo.get(orgId, contactId) as Row | undefined) : undefined;
  if (contact) {
    if (contact.email) score += 25;
    if (contact.phone) score += 20;
    if (contact.company) score += 15;
    if (contact.job_title) score += 10;
  }
  if (lead.company_id) score += 10;
  const source = String(lead.source || '').toLowerCase();
  score += SOURCE_POINTS[source] ?? 5;
  const notes = String(lead.notes || '').trim();
  if (notes.length >= 40) score += 10;
  else if (notes.length >= 10) score += 5;
  if (typeof lead.score === 'number' && lead.score > 0 && !contactId) score = Math.max(score, Math.min(100, Number(lead.score)));
  score = Math.min(100, score);
  return { score, grade: await gradeForScore(score) };
}

/** Round-robin by load: the member owning the fewest leads wins; ties break
 * by membership order (member list order), keeping assignment deterministic. */
export async function pickLeadOwner(orgId: string): Promise<string | undefined>{
  const members = await listMembers(orgId);
  if (!members.length) return undefined;
  const counts = await getDb().prepare('SELECT owner_id, COUNT(*) AS c FROM leads WHERE org_id = ? GROUP BY owner_id').all(orgId) as Array<{ owner_id: string | null; c: number }>;
  const byOwner = new Map(counts.map((r) => [r.owner_id ?? '', Number(r.c)]));
  let best: (typeof members)[number] | undefined;
  let bestCount = Infinity;
  for (const m of members) {
    const c = byOwner.get(m.user_id) ?? 0;
    if (c < bestCount) { bestCount = c; best = m; }
  }
  return best?.user_id;
}

/* ---------------- Pipeline board & forecast ---------------- */

const CLOSED_RE = /(closed|won|lost|dropped)/i;

export async function pipelineBoard(orgId: string, pipelineId?: string) {
  const db = getDb();
  let stages: string[] = [];
  if (pipelineId) {
    const p = await db.prepare('SELECT stages FROM pipelines WHERE org_id = ? AND id = ?').get(orgId, pipelineId) as { stages: string } | undefined;
    if (p) { try { stages = JSON.parse(p.stages || '[]'); } catch { stages = []; } }
  }
  const where = pipelineId ? 'AND pipeline_id = ?' : '';
  const params: unknown[] = pipelineId ? [orgId, pipelineId] : [orgId];
  const rows = await db.prepare(`SELECT * FROM opportunities WHERE org_id = ? ${where} ORDER BY amount DESC`).all(...(params as never[])) as Row[];
  if (!stages.length) {
    // Default funnel unioned with stages already in use, so empty target
    // stages still show as drop columns (drag-and-drop needs somewhere to
    // drop). Present-stage casing wins over the default's casing so existing
    // deals stay in their column instead of splitting into a twin column.
    const defaults = ['Qualification', 'Proposal', 'Negotiation', 'Closed Won', 'Closed Lost'];
    const present = [...new Set(rows.map((r) => String(r.stage || 'Qualification')))];
    const matched = new Set<string>();
    stages = defaults.map((dflt) => {
      const hit = present.find((x) => x.toLowerCase() === dflt.toLowerCase());
      if (hit) { matched.add(hit); return hit; }
      return dflt;
    });
    for (const x of present) if (!matched.has(x)) stages.push(x);
  }
  const columns = stages.map((stage) => {
    const items = rows.filter((r) => String(r.stage || 'Qualification') === stage);
    const total = items.reduce((s, r) => s + Number(r.amount || 0), 0);
    const weighted = items.reduce((s, r) => s + (Number(r.amount || 0) * Number(r.probability || 0)) / 100, 0);
    return { stage, closed: CLOSED_RE.test(stage), count: items.length, total, weighted: Math.round(weighted * 100) / 100, items };
  });
  // Any opps whose stage is not in the pipeline stage list still surface.
  const known = new Set(stages);
  const extra = rows.filter((r) => !known.has(String(r.stage || 'Qualification')));
  if (extra.length) {
    columns.push({
      stage: 'Other', closed: false, count: extra.length,
      total: extra.reduce((s, r) => s + Number(r.amount || 0), 0),
      weighted: Math.round(extra.reduce((s, r) => s + (Number(r.amount || 0) * Number(r.probability || 0)) / 100, 0) * 100) / 100,
      items: extra,
    });
  }
  return { stages, columns };
}

export async function forecastByOwner(orgId: string) {
  const db = getDb();
  const rows = await db.prepare('SELECT owner_id, COUNT(*) AS c, COALESCE(SUM(amount),0) AS total, COALESCE(SUM(amount * probability / 100.0),0) AS weighted FROM opportunities WHERE org_id = ? GROUP BY owner_id ORDER BY weighted DESC').all(orgId) as Row[];
  const byCategory = await db.prepare("SELECT COALESCE(forecast_category,'pipeline') AS cat, COUNT(*) AS c, COALESCE(SUM(amount),0) AS total, COALESCE(SUM(amount * probability / 100.0),0) AS weighted FROM opportunities WHERE org_id = ? GROUP BY cat").all(orgId) as Row[];
  const owners = new Map(rows.map((r) => [String(r.owner_id ?? ''), r]));
  const members = new Map((await listMembers(orgId)).map((m) => [m.user_id, `${m.name || ''} ${m.email || ''}`.trim()]));
  return {
    byOwner: rows.map((r) => ({
      owner_id: (r.owner_id as string | null) ?? null,
      owner_name: members.get(String(r.owner_id ?? '')) || null,
      count: Number(r.c), total: Number(r.total), weighted: Number(r.weighted),
    })),
    byCategory: byCategory.map((r) => ({ category: String(r.cat), count: Number(r.c), total: Number(r.total), weighted: Number(r.weighted) })),
    owners,
  };
}

/* ---------------- Grouped reports ---------------- */

const REPORT_ENTITIES: Record<string, { table: string; groupCols: string[]; valueCol?: string; extra?: string }> = {
  opportunities: { table: 'opportunities', groupCols: ['stage', 'owner_id', 'forecast_category', 'pipeline_id'], valueCol: 'amount' },
  leads: { table: 'leads', groupCols: ['status', 'source', 'owner_id', 'grade'], extra: 'AVG(score)' },
  tickets: { table: 'tickets', groupCols: ['status', 'priority', 'channel', 'assigned_to'] },
  contacts: { table: 'contacts', groupCols: ['lifecycle_stage', 'owner_id'] },
  campaigns: { table: 'campaigns', groupCols: ['status', 'channel'] },
};

export async function groupedReport(orgId: string, entity: string, groupBy: string) {
  const cfg = REPORT_ENTITIES[entity];
  if (!cfg || !cfg.groupCols.includes(groupBy)) return undefined;
  const valueExpr = cfg.valueCol ? `COALESCE(SUM(${cfg.valueCol}),0) AS value` : '0 AS value';
  const avgExpr = cfg.extra ? `, ${cfg.extra} AS avg_score` : '';
  const rows = await getDb().prepare(
    `SELECT COALESCE(${groupBy}, '') AS key, COUNT(*) AS c, ${valueExpr}${avgExpr} FROM ${cfg.table} WHERE org_id = ? GROUP BY key ORDER BY c DESC LIMIT 100`,
  ).all(orgId) as Row[];
  return {
    entity, group_by: groupBy,
    rows: rows.map((r) => ({ key: String(r.key ?? ''), count: Number(r.c), value: Number(r.value), ...(cfg.extra ? { avg_score: r.avg_score === null ? null : Number(r.avg_score) } : {}) })),
  };
}

/* ---------------- Duplicates & merge ---------------- */

async function normalizePhone(v: unknown): Promise<string>{
  return String(v || '').replace(/\D/g, '').slice(-9);
}

export async function findContactDuplicates(orgId: string) {
  const rows = await contactsRepo.list(orgId, { limit: 1000 }) as Row[];
  const byKey = new Map<string, Row[]>();
  for (const r of rows) {
    const keys: string[] = [];
    const email = String(r.email || '').trim().toLowerCase();
    if (email) keys.push(`e:${email}`);
    const phone = await normalizePhone(r.phone);
    if (phone.length >= 7) keys.push(`p:${phone}`);
    for (const k of keys) {
      const arr = byKey.get(k) ?? [];
      arr.push(r);
      byKey.set(k, arr);
    }
  }
  const groups: Array<{ key: string; contacts: Row[] }> = [];
  const seen = new Set<string>();
  for (const [key, arr] of byKey) {
    if (arr.length < 2) continue;
    const ids = arr.map((r) => String(r.id)).sort().join(',');
    if (seen.has(ids)) continue;
    seen.add(ids);
    groups.push({ key, contacts: arr });
  }
  return groups;
}

/** Merge `sourceId` into `keepId`: re-point references, fill blanks, delete source. */
export async function mergeContacts(orgId: string, keepId: string, sourceId: string): Promise<Row | undefined>{
  const keep = await contactsRepo.get(orgId, keepId) as Row | undefined;
  const source = await contactsRepo.get(orgId, sourceId) as Row | undefined;
  if (!keep || !source) return undefined;
  const db = getDb();
  const fill: Row = {};
  for (const f of ['first_name', 'last_name', 'email', 'phone', 'company', 'job_title', 'lifecycle_stage', 'owner_id']) {
    if ((keep[f] === null || keep[f] === undefined || keep[f] === '') && source[f]) fill[f] = source[f];
  }
  const tagSet = new Set<string>([...safeArray(keep.tags), ...safeArray(source.tags)]);
  if (!keep.tags && tagSet.size) fill.tags = JSON.stringify([...tagSet]);
  else if (tagSet.size) fill.tags = JSON.stringify([...tagSet]);
  await db.transaction(async (tx) => {
    await tx.prepare('UPDATE leads SET contact_id = ? WHERE org_id = ? AND contact_id = ?').run(keepId, orgId, sourceId);
    await tx.prepare('UPDATE opportunities SET contact_id = ? WHERE org_id = ? AND contact_id = ?').run(keepId, orgId, sourceId);
    await tx.prepare('UPDATE tickets SET contact_id = ? WHERE org_id = ? AND contact_id = ?').run(keepId, orgId, sourceId);
    await tx.prepare('UPDATE quotations SET contact_id = ? WHERE org_id = ? AND contact_id = ?').run(keepId, orgId, sourceId);
    await tx.prepare("UPDATE activities SET related_id = ? WHERE org_id = ? AND related_type = 'contact' AND related_id = ?").run(keepId, orgId, sourceId);
    await tx.prepare('UPDATE campaign_members SET member_id = ? WHERE org_id = ? AND member_type = \'contact\' AND member_id = ?').run(keepId, orgId, sourceId);
    const fillCols = Object.keys(fill);
    if (fillCols.length) {
      await tx.prepare(`UPDATE contacts SET ${fillCols.map((c) => `${c} = ?`).join(', ')}, updated_at = ? WHERE org_id = ? AND id = ?`)
        .run(...fillCols.map((c) => fill[c]), Date.now(), orgId, keepId);
    }
    await tx.prepare('DELETE FROM contacts WHERE org_id = ? AND id = ?').run(orgId, sourceId);
  });
  return await contactsRepo.get(orgId, keepId) as Row;
}

function safeArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === 'string') { try { const p = JSON.parse(v); return Array.isArray(p) ? p.map(String) : []; } catch { return []; } }
  return [];
}

/* ---------------- Campaign membership ---------------- */

export async function listCampaignMembers(orgId: string, campaignId: string): Promise<Row[]>{
  return await getDb().prepare('SELECT * FROM campaign_members WHERE org_id = ? AND campaign_id = ? ORDER BY created_at DESC').all(orgId, campaignId) as Row[];
}

export async function addCampaignMember(orgId: string, campaignId: string, memberType: string, memberId: string, status = 'sent'): Promise<Row>{
  const id = uid('cm');
  const ts = now();
  await getDb().prepare(
    `INSERT INTO campaign_members (id, org_id, campaign_id, member_type, member_id, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(campaign_id, member_type, member_id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at`,
  ).run(id, orgId, campaignId, memberType, memberId, status, ts, ts);
  const row = await getDb().prepare('SELECT * FROM campaign_members WHERE org_id = ? AND campaign_id = ? AND member_type = ? AND member_id = ?').get(orgId, campaignId, memberType, memberId) as Row;
  return row;
}

export async function campaignStats(orgId: string, campaign: Row): Promise<Record<string, unknown>> {
  const members = await listCampaignMembers(orgId, String(campaign.id));
  const byStatus: Record<string, number> = {};
  for (const m of members) byStatus[String(m.status)] = (byStatus[String(m.status)] || 0) + 1;
  const total = members.length;
  const converted = byStatus['converted'] || 0;
  return {
    campaign_id: campaign.id,
    members: total,
    by_status: byStatus,
    responded: byStatus['responded'] || 0,
    converted,
    conversion_rate: total ? Math.round((converted / total) * 10000) / 100 : 0,
    budget: Number(campaign.budget || 0),
    expected_revenue: Number(campaign.expected_revenue || 0),
    actual_cost: Number(campaign.actual_cost || 0),
  };
}

/* ---------------- Ticket SLA ---------------- */

export const SLA_HOURS: Record<string, number> = { urgent: 1, high: 4, normal: 24, low: 72 };

export function slaDueAt(priority: unknown, from = now()): number {
  const hours = SLA_HOURS[String(priority || 'normal').toLowerCase()] ?? 24;
  return from + hours * 60 * 60 * 1000;
}

export async function breachedTickets(orgId: string): Promise<Row[]>{
  return await getDb().prepare(
    "SELECT * FROM tickets WHERE org_id = ? AND sla_due_at IS NOT NULL AND sla_due_at < ? AND status NOT IN ('closed','resolved','done') ORDER BY sla_due_at ASC LIMIT 50",
  ).all(orgId, now()) as Row[];
}
