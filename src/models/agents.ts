import { getDb } from '../core/db.js';
import { uid, now, jsonGet, jsonSet } from '../core/util.js';
import { config } from '../core/config.js';

/* ================= Templates (Agent Store catalog) ================= */
export interface AgentTemplate {
  id: string; slug: string; name: string; name_ar?: string | null; category: string;
  sector: string; summary?: string | null; summary_ar?: string | null; job_description?: string | null;
  responsibilities: string; system_instruction?: string | null; policies: string; tools: string;
  integrations: string; permissions: string; knowledge_sources: string; memory_config: string;
  pricing: string; rating: number; reviews_count: number; version: string; status: string;
  created_by?: string | null; created_at: number; updated_at: number;
}

export async function listTemplates(opts: { category?: string; sector?: string; search?: string; status?: string } = {}): Promise<AgentTemplate[]>{
  const db = getDb();
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.status) { where.push('status = ?'); params.push(opts.status); }
  if (opts.category) { where.push('category = ?'); params.push(opts.category); }
  if (opts.sector) { where.push('sector = ?'); params.push(opts.sector); }
  if (opts.search) {
    where.push('(name LIKE ? OR name_ar LIKE ? OR summary LIKE ? OR summary_ar LIKE ? OR category LIKE ?)');
    const s = `%${opts.search}%`;
    params.push(s, s, s, s, s);
  }
  const sql = `SELECT * FROM agent_templates ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY rating DESC, reviews_count DESC, name ASC`;
  return await db.prepare(sql).all(...(params as never[])) as unknown as AgentTemplate[];
}

export async function getTemplateBySlug(slug: string): Promise<AgentTemplate | undefined>{
  return await getDb().prepare('SELECT * FROM agent_templates WHERE slug = ?').get(slug) as unknown as AgentTemplate | undefined;
}
export async function getTemplateById(id: string): Promise<AgentTemplate | undefined>{
  return await getDb().prepare('SELECT * FROM agent_templates WHERE id = ?').get(id) as unknown as AgentTemplate | undefined;
}

export async function upsertTemplate(t: Partial<AgentTemplate> & { slug: string; name: string; category: string }): Promise<AgentTemplate>{
  const db = getDb();
  const existing = await getTemplateBySlug(t.slug);
  const ts = now();
  if (existing) {
    const merged: Record<string, unknown> = { ...(existing as unknown as Record<string, unknown>), ...t, id: existing.id, slug: t.slug, updated_at: ts };
    const cols = Object.keys(merged).filter((c) => c !== 'id' && c !== 'slug');
    await db.prepare(`UPDATE agent_templates SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`)
      .run(...(cols.map((c) => merged[c]) as never[]), existing.id);
    return (await getTemplateById(existing.id))!;
  }
  const row: Record<string, unknown> = {
    id: uid('tmpl'), slug: t.slug, name: t.name, name_ar: t.name_ar ?? null, category: t.category,
    sector: t.sector ?? 'general', summary: t.summary ?? null, summary_ar: t.summary_ar ?? null,
    job_description: t.job_description ?? null, responsibilities: t.responsibilities ?? '[]',
    system_instruction: t.system_instruction ?? null, policies: t.policies ?? '[]', tools: t.tools ?? '[]',
    integrations: t.integrations ?? '[]', permissions: t.permissions ?? '[]',
    knowledge_sources: t.knowledge_sources ?? '[]', memory_config: t.memory_config ?? '{}',
    pricing: t.pricing ?? '[]', rating: t.rating ?? 0, reviews_count: t.reviews_count ?? 0,
    version: t.version ?? '1.0.0', status: t.status ?? 'published', created_by: t.created_by ?? null,
    created_at: ts, updated_at: ts,
  };
  const cols = Object.keys(row);
  await db.prepare(`INSERT INTO agent_templates (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`)
    .run(...(cols.map((c) => row[c]) as never[]));
  return (await getTemplateBySlug(t.slug))!;
}

export async function listReviews(templateId: string): Promise<Array<Record<string, unknown>>>{
  return await getDb().prepare('SELECT * FROM agent_reviews WHERE template_id = ? ORDER BY created_at DESC').all(templateId) as Array<Record<string, unknown>>;
}

export async function addReview(templateId: string, userId: string, orgId: string, rating: number, title: string, comment: string): Promise<void>{
  const db = getDb();
  await db.prepare('INSERT INTO agent_reviews (id, template_id, user_id, org_id, rating, title, comment, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(uid('rev'), templateId, userId, orgId, rating, title, comment, now());
  const agg = await db.prepare('SELECT AVG(rating) AS a, COUNT(*) AS c FROM agent_reviews WHERE template_id = ?').get(templateId) as { a: number; c: number };
  await db.prepare('UPDATE agent_templates SET rating = ?, reviews_count = ?, updated_at = ? WHERE id = ?')
    .run(Math.round((agg.a ?? 0) * 10) / 10, agg.c, now(), templateId);
}

/* ================= Installed agents (tenant instances) ================= */
export type AgentKind = 'ai_agent' | 'digital_employee';

export interface InstalledAgent {
  id: string; org_id: string; template_id?: string | null; name: string; status: string;
  /** Product distinction: internal AI agents work inside CRM; digital employees are independently deployable specialists. */
  kind: AgentKind;
  /** Digital employees only: 0 = operate fully independently of ENJAZ CRM. */
  crm_connected: number;
  config: string; knowledge: string; permissions: string; tool_overrides: string; version?: string | null;
  monthly_budget: number; used_budget: number; created_by?: string | null; created_at: number; activated_at?: number | null;
}

export async function listInstalledAgents(orgId: string, kind?: AgentKind): Promise<InstalledAgent[]>{
  if (kind) {
    return await getDb().prepare('SELECT * FROM installed_agents WHERE org_id = ? AND kind = ? ORDER BY created_at DESC').all(orgId, kind) as unknown as InstalledAgent[];
  }
  return await getDb().prepare('SELECT * FROM installed_agents WHERE org_id = ? ORDER BY created_at DESC').all(orgId) as unknown as InstalledAgent[];
}

export async function listAgentVersions(orgId: string, agentId: string): Promise<Array<Record<string, unknown>>>{
  return await getDb().prepare('SELECT * FROM agent_versions WHERE org_id = ? AND agent_id = ? ORDER BY created_at DESC').all(orgId, agentId) as Array<Record<string, unknown>>;
}
export async function getInstalledAgent(orgId: string, id: string): Promise<InstalledAgent | undefined>{
  return await getDb().prepare('SELECT * FROM installed_agents WHERE org_id = ? AND id = ?').get(orgId, id) as unknown as InstalledAgent | undefined;
}
export async function createInstalledAgent(orgId: string, data: Partial<InstalledAgent> & { name: string }): Promise<InstalledAgent>{
  const db = getDb();
  const row: Record<string, unknown> = {
    id: uid('agt'), org_id: orgId, template_id: data.template_id ?? null, name: data.name,
    kind: data.kind ?? 'digital_employee', crm_connected: data.crm_connected ?? 1,
    status: data.status ?? 'draft', config: data.config ?? '{}', knowledge: data.knowledge ?? '[]',
    permissions: data.permissions ?? '[]', tool_overrides: data.tool_overrides ?? '[]',
    version: data.version ?? 'v1', monthly_budget: data.monthly_budget ?? 0, used_budget: 0,
    created_by: data.created_by ?? null, created_at: now(), activated_at: null,
  };
  const cols = Object.keys(row);
  await db.prepare(`INSERT INTO installed_agents (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`)
    .run(...(cols.map((c) => row[c]) as never[]));
  return (await getInstalledAgent(orgId, row.id as string))!;
}
export async function updateInstalledAgent(orgId: string, id: string, patch: Partial<InstalledAgent>): Promise<InstalledAgent | undefined>{
  const db = getDb();
  const existing = await getInstalledAgent(orgId, id);
  if (!existing) return undefined;
  // Configuration versioning: snapshot the previous definition before a
  // meaningful change (config, permissions, tools, knowledge, template).
  const CONFIG_FIELDS = ['config', 'permissions', 'tool_overrides', 'knowledge', 'template_id'] as const;
  const configChanged = CONFIG_FIELDS.some((f) => patch[f] !== undefined && String(patch[f]) !== String(existing[f] ?? ''));
  if (configChanged) {
    const snapshot = { ...(existing as unknown as Record<string, unknown>) };
    delete snapshot.used_budget;
    await db.prepare('INSERT INTO agent_versions (id, org_id, agent_id, version, snapshot, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(uid('agv'), orgId, id, existing.version ?? null, JSON.stringify(snapshot), now());
    const match = /^v(\d+)$/.exec(existing.version || '');
    const next = (match ? Number(match[1]) : 1) + 1;
    patch = { ...patch, version: `v${next}` };
  }
  const merged: Record<string, unknown> = { ...(existing as unknown as Record<string, unknown>), ...patch, id, org_id: orgId };
  const cols = Object.keys(merged).filter((c) => c !== 'id' && c !== 'org_id');
  await db.prepare(`UPDATE installed_agents SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE org_id = ? AND id = ?`)
    .run(...(cols.map((c) => merged[c]) as never[]), orgId, id);
  return await getInstalledAgent(orgId, id);
}
export async function addUsedBudget(orgId: string, id: string, delta: number): Promise<void>{
  await getDb().prepare('UPDATE installed_agents SET used_budget = used_budget + ? WHERE org_id = ? AND id = ?').run(delta, orgId, id);
}

/* ================= Threads & messages ================= */
export interface AgentThread {
  id: string; org_id: string; agent_id?: string | null; customer_identifier?: string | null;
  channel?: string | null; status: string; crm_contact_id?: string | null;
  last_message_at?: number | null; created_at: number; updated_at: number;
}

export async function getOrCreateThread(orgId: string, agentId: string, customerId: string, channel: string): Promise<AgentThread>{
  const db = getDb();
  const found = await db.prepare('SELECT * FROM agent_threads WHERE org_id = ? AND agent_id = ? AND customer_identifier = ? AND channel = ? AND status = ? ORDER BY created_at DESC LIMIT 1')
    .get(orgId, agentId, customerId, channel, 'open') as unknown as AgentThread | undefined;
  if (found) return found;
  const ts = now();
  const row = { id: uid('thr'), org_id: orgId, agent_id: agentId, customer_identifier: customerId, channel, status: 'open', crm_contact_id: null, last_message_at: ts, created_at: ts, updated_at: ts };
  const cols = Object.keys(row);
  await db.prepare(`INSERT INTO agent_threads (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`)
    .run(...(cols.map((c) => (row as Record<string, unknown>)[c]) as never[]));
  return row as AgentThread;
}
export async function listThreads(orgId: string, limit = 50): Promise<AgentThread[]>{
  return await getDb().prepare('SELECT * FROM agent_threads WHERE org_id = ? ORDER BY last_message_at DESC LIMIT ?').all(orgId, limit) as unknown as AgentThread[];
}
export async function getThread(orgId: string, id: string): Promise<AgentThread | undefined>{
  return await getDb().prepare('SELECT * FROM agent_threads WHERE org_id = ? AND id = ?').get(orgId, id) as unknown as AgentThread | undefined;
}

/** Inbox management: assignment, workflow status and priority. */
export async function updateThread(orgId: string, id: string, patch: { assigned_member_id?: string | null; status?: string; priority?: string }): Promise<AgentThread | undefined>{
  const sets: string[] = [];
  const vals: unknown[] = [];
  if (patch.assigned_member_id !== undefined) { sets.push('assigned_member_id = ?'); vals.push(patch.assigned_member_id); }
  if (patch.status !== undefined) { sets.push('status = ?'); vals.push(patch.status); }
  if (patch.priority !== undefined) { sets.push('priority = ?'); vals.push(patch.priority); }
  if (!sets.length) return await getThread(orgId, id);
  sets.push('updated_at = ?'); vals.push(now());
  await getDb().prepare(`UPDATE agent_threads SET ${sets.join(', ')} WHERE org_id = ? AND id = ?`).run(...(vals as never[]), orgId, id);
  return await getThread(orgId, id);
}

export async function addThreadNote(orgId: string, threadId: string, authorId: string | null, body: string): Promise<Record<string, unknown>>{
  const id = uid('note');
  await getDb().prepare('INSERT INTO thread_notes (id, org_id, thread_id, author_id, body, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, orgId, threadId, authorId, body, now());
  return await getDb().prepare('SELECT * FROM thread_notes WHERE id = ?').get(id) as Record<string, unknown>;
}

export async function listThreadNotes(orgId: string, threadId: string, limit = 100): Promise<Array<Record<string, unknown>>>{
  return await getDb().prepare('SELECT * FROM thread_notes WHERE org_id = ? AND thread_id = ? ORDER BY created_at ASC LIMIT ?').all(orgId, threadId, limit) as Array<Record<string, unknown>>;
}
export async function addMessage(threadId: string, orgId: string, role: string, content: string): Promise<void>{
  const db = getDb();
  await db.prepare('INSERT INTO agent_messages (id, thread_id, org_id, role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(uid('msg'), threadId, orgId, role, content, now());
  await db.prepare('UPDATE agent_threads SET last_message_at = ?, updated_at = ? WHERE id = ?').run(now(), now(), threadId);
}
export async function listMessages(threadId: string, orgId: string, limit = 50): Promise<Array<Record<string, unknown>>>{
  return await getDb().prepare('SELECT * FROM agent_messages WHERE thread_id = ? AND org_id = ? ORDER BY created_at ASC LIMIT ?').all(threadId, orgId, limit) as Array<Record<string, unknown>>;
}

/** Most recent messages of a thread in chronological order (for LLM context). */
export async function listRecentMessages(threadId: string, orgId: string, limit = 10): Promise<Array<Record<string, unknown>>>{
  const rows = await getDb().prepare('SELECT * FROM agent_messages WHERE thread_id = ? AND org_id = ? ORDER BY created_at DESC LIMIT ?').all(threadId, orgId, limit) as Array<Record<string, unknown>>;
  return rows.reverse();
}

/* ================= Executions ================= */
export async function recordExecution(e: {
  orgId: string; agentId?: string | null; threadId?: string | null; channel?: string | null;
  customerIdentifier?: string | null; intent?: string | null; input?: string | null; output?: string | null;
  toolsUsed?: unknown; status?: string; cost?: number; tokens?: number; durationMs?: number;
}): Promise<string> {
  const id = uid('exe');
  await getDb().prepare(
    `INSERT INTO agent_executions (id, org_id, agent_id, thread_id, channel, customer_identifier, intent, input, output, tools_used, status, cost, tokens, duration_ms, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, e.orgId, e.agentId ?? null, e.threadId ?? null, e.channel ?? null, e.customerIdentifier ?? null,
    e.intent ?? null, e.input ?? null, e.output ?? null, jsonSet(e.toolsUsed ?? []), e.status ?? 'success',
    e.cost ?? 0, e.tokens ?? 0, e.durationMs ?? 0, now());
  return id;
}
export async function listExecutions(orgId: string, agentId?: string, limit = 50): Promise<Array<Record<string, unknown>>>{
  const db = getDb();
  if (agentId) {
    return await db.prepare('SELECT * FROM agent_executions WHERE org_id = ? AND agent_id = ? ORDER BY created_at DESC LIMIT ?').all(orgId, agentId, limit) as Array<Record<string, unknown>>;
  }
  return await db.prepare('SELECT * FROM agent_executions WHERE org_id = ? ORDER BY created_at DESC LIMIT ?').all(orgId, limit) as Array<Record<string, unknown>>;
}

/* ================= Approvals ================= */
export async function createApproval(orgId: string, agentId: string | null, executionId: string | null, type: string, payload: unknown): Promise<string>{
  const id = uid('appr');
  const expiresAt = now() + Math.max(config.approvalExpiryHours, 1) * 60 * 60 * 1000;
  await getDb().prepare('INSERT INTO agent_approvals (id, org_id, agent_id, execution_id, type, payload, status, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, orgId, agentId, executionId, type, jsonSet(payload), 'pending', now(), expiresAt);
  return id;
}
export async function expireStaleApprovals(orgId: string): Promise<void>{
  const ts = now();
  await getDb().prepare(
    `UPDATE agent_approvals SET status = 'expired', resolved_at = ?
     WHERE org_id = ? AND status = 'pending' AND expires_at IS NOT NULL AND expires_at < ?`,
  ).run(ts, orgId, ts);
}

export async function listApprovals(orgId: string, status?: string): Promise<Array<Record<string, unknown>>>{
  await expireStaleApprovals(orgId);
  const db = getDb();
  const base = 'SELECT * FROM agent_approvals WHERE org_id = ?';
  if (status) return await db.prepare(base + ' AND status = ? ORDER BY created_at DESC').all(orgId, status) as Array<Record<string, unknown>>;
  return await db.prepare(base + ' ORDER BY created_at DESC').all(orgId) as Array<Record<string, unknown>>;
}
export async function resolveApproval(orgId: string, id: string, status: string, resolvedBy: string): Promise<Record<string, unknown> | undefined>{
  await getDb().prepare('UPDATE agent_approvals SET status = ?, resolved_by = ?, resolved_at = ? WHERE org_id = ? AND id = ?')
    .run(status, resolvedBy, now(), orgId, id);
  return await getDb().prepare('SELECT * FROM agent_approvals WHERE org_id = ? AND id = ?').get(orgId, id) as Record<string, unknown> | undefined;
}

/* ================= Memory & knowledge ================= */
export async function setMemory(orgId: string, agentId: string, key: string, value: unknown): Promise<void>{
  await getDb().prepare(
    `INSERT INTO agent_memory (org_id, agent_id, key, value, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(org_id, agent_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(orgId, agentId, key, jsonSet(value), now());
}
export async function getMemory(orgId: string, agentId: string, key: string): Promise<unknown>{
  const r = await getDb().prepare('SELECT value FROM agent_memory WHERE org_id = ? AND agent_id = ? AND key = ?').get(orgId, agentId, key) as { value: string } | undefined;
  return r ? jsonGet(r.value, null) : null;
}
export async function listMemory(orgId: string, agentId: string): Promise<Record<string, unknown>>{
  const rows = await getDb().prepare('SELECT key, value FROM agent_memory WHERE org_id = ? AND agent_id = ?').all(orgId, agentId) as Array<{ key: string; value: string }>;
  const out: Record<string, unknown> = {};
  for (const r of rows) out[r.key] = jsonGet(r.value, null);
  return out;
}
export async function createKnowledgeSource(orgId: string, agentId: string | null, name: string, type: string, content: unknown): Promise<Record<string, unknown>>{
  const id = uid('kb');
  await getDb().prepare('INSERT INTO knowledge_sources (id, org_id, agent_id, name, type, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, orgId, agentId, name, type, jsonSet(content), now(), now());
  return await getDb().prepare('SELECT * FROM knowledge_sources WHERE id = ?').get(id) as Record<string, unknown>;
}
export async function listKnowledgeSources(orgId: string, agentId?: string): Promise<Array<Record<string, unknown>>>{
  const db = getDb();
  if (agentId) return await db.prepare('SELECT * FROM knowledge_sources WHERE org_id = ? AND (agent_id = ? OR agent_id IS NULL) ORDER BY updated_at DESC').all(orgId, agentId) as Array<Record<string, unknown>>;
  return await db.prepare('SELECT * FROM knowledge_sources WHERE org_id = ? ORDER BY updated_at DESC').all(orgId) as Array<Record<string, unknown>>;
}

/* ================= Knowledge search (tenant-isolated, scored) =================
 * Tokenizes the query (Latin + Arabic words), chunks each source's text into
 * paragraph-sized passages, scores by term frequency, and returns the best
 * excerpts with source attribution. Sources are always filtered by org_id
 * (and by agent when an agent is specified), so one tenant's knowledge can
 * never surface in another tenant's results. */
export interface KnowledgeHit {
  source_id: string; name: string; type: string; score: number; excerpt: string;
}

function knowledgeText(row: Record<string, unknown>): string {
  const content = jsonGet<Record<string, unknown>>(row.content, {});
  if (typeof content.text === 'string') return content.text;
  return JSON.stringify(content);
}

function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+|[\u0600-\u06FF]+/g)?.filter((w) => w.length > 2) ?? [];
}

function countOccurrences(haystack: string, needle: string): number {
  let count = 0;
  let idx = haystack.indexOf(needle);
  while (idx !== -1 && count < 10) {
    count++;
    idx = haystack.indexOf(needle, idx + needle.length);
  }
  return count;
}

export async function searchKnowledgeSources(orgId: string, agentId: string | null | undefined, query: string, limit = 5): Promise<KnowledgeHit[]> {
  const sources = await listKnowledgeSources(orgId, agentId ?? undefined);
  const terms = tokenize(query);
  const hits: KnowledgeHit[] = [];
  for (const src of sources) {
    const text = knowledgeText(src);
    const chunks = text.split(/\n\s*\n/).map((c) => c.trim()).filter(Boolean);
    const passages = chunks.length ? chunks : [text];
    for (const passage of passages) {
      const lower = passage.toLowerCase();
      let score = 0;
      for (const term of terms) score += countOccurrences(lower, term);
      if (score <= 0) continue;
      let firstIdx = -1;
      for (const term of terms) {
        const i = lower.indexOf(term);
        if (i !== -1 && (firstIdx === -1 || i < firstIdx)) firstIdx = i;
      }
      const start = Math.max(0, (firstIdx === -1 ? 0 : firstIdx) - 40);
      hits.push({
        source_id: String(src.id), name: String(src.name), type: String(src.type),
        score, excerpt: passage.slice(start, start + 400),
      });
    }
  }
  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, Math.max(1, Math.min(limit, 20)));
}

/** Plain text of a knowledge source (exported for embedding pipelines). */
export function knowledgeSourceText(row: Record<string, unknown>): string {
  return knowledgeText(row);
}

export async function setKnowledgeEmbedding(orgId: string, id: string, embedding: number[]): Promise<void>{
  await getDb().prepare('UPDATE knowledge_sources SET embedding = ? WHERE org_id = ? AND id = ?').run(JSON.stringify(embedding), orgId, id);
}

function cosine(a: number[], b: number[]): number {
  let dot = 0; let na = 0; let nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

/** Semantic (embedding) knowledge search over sources that have embeddings.
 * Ranks by cosine similarity; excerpts pick the passage with the strongest
 * keyword overlap with the query text for readability. */
export async function semanticSearchKnowledge(orgId: string, agentId: string | null | undefined, queryText: string, queryEmb: number[], limit = 5): Promise<KnowledgeHit[]> {
  if (!queryEmb.length) return [];
  const sources = (await listKnowledgeSources(orgId, agentId ?? undefined)).filter((s) => typeof s.embedding === 'string' && s.embedding);
  const terms = tokenize(queryText);
  const hits: KnowledgeHit[] = [];
  for (const src of sources) {
    let emb: number[];
    try { emb = JSON.parse(String(src.embedding)); } catch { continue; }
    if (!Array.isArray(emb) || !emb.length) continue;
    const sim = cosine(queryEmb, emb.map(Number));
    if (sim <= 0) continue;
    const text = knowledgeText(src);
    const chunks = text.split(/\n\s*\n/).map((c) => c.trim()).filter(Boolean);
    const passages = chunks.length ? chunks : [text];
    let best = passages[0] || '';
    let bestOverlap = -1;
    for (const p of passages) {
      const lower = p.toLowerCase();
      let overlap = 0;
      for (const t of terms) overlap += countOccurrences(lower, t);
      if (overlap > bestOverlap) { bestOverlap = overlap; best = p; }
    }
    hits.push({
      source_id: String(src.id), name: String(src.name), type: String(src.type),
      score: Math.round(sim * 1000) / 1000, excerpt: best.slice(0, 400),
    });
  }
  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, Math.max(1, Math.min(limit, 20)));
}

export async function getKnowledgeSource(orgId: string, id: string): Promise<Record<string, unknown> | undefined>{
  return await getDb().prepare('SELECT * FROM knowledge_sources WHERE org_id = ? AND id = ?').get(orgId, id) as Record<string, unknown> | undefined;
}

export async function deleteKnowledgeSource(orgId: string, id: string): Promise<boolean>{
  return (await getDb().prepare('DELETE FROM knowledge_sources WHERE org_id = ? AND id = ?').run(orgId, id)).changes > 0;
}

/* ================= Workforce statistics (from real execution records) ================= */
export async function workforceStats(orgId: string): Promise<Array<Record<string, unknown>>>{
  return await getDb().prepare(
    `SELECT a.id AS agent_id, a.name AS agent_name, a.status AS agent_status,
            a.used_budget, a.monthly_budget,
            COUNT(e.id) AS executions,
            COALESCE(SUM(CASE WHEN e.status LIKE 'success%' THEN 1 ELSE 0 END), 0) AS successes,
            COALESCE(SUM(CASE WHEN e.status NOT LIKE 'success%' THEN 1 ELSE 0 END), 0) AS failures,
            COALESCE(AVG(e.duration_ms), 0) AS avg_duration_ms,
            COALESCE(SUM(e.cost), 0) AS total_cost,
            COALESCE(SUM(e.tokens), 0) AS total_tokens,
            MAX(e.created_at) AS last_execution_at
     FROM installed_agents a
     LEFT JOIN agent_executions e ON e.agent_id = a.id AND e.org_id = a.org_id
     WHERE a.org_id = ?
     GROUP BY a.id
     ORDER BY executions DESC, a.name ASC`,
  ).all(orgId) as Array<Record<string, unknown>>;
}
