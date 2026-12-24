import { getDb } from '../core/db.js';
import { uid, now, jsonSet } from '../core/util.js';

export function recordAudit(opts: {
  orgId: string;
  userId?: string;
  action: string;
  entity: string;
  entityId?: string;
  meta?: unknown;
}): void {
  getDb()
    .prepare(
      `INSERT INTO audit_logs (id, org_id, user_id, action, entity, entity_id, meta, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      uid('aud'),
      opts.orgId,
      opts.userId ?? null,
      opts.action,
      opts.entity,
      opts.entityId ?? null,
      jsonSet(opts.meta ?? {}),
      now(),
    );
}

export function listAudit(orgId: string, limit = 50): Array<Record<string, unknown>> {
  return getDb()
    .prepare('SELECT * FROM audit_logs WHERE org_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(orgId, limit) as Array<Record<string, unknown>>;
}
