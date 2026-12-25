import { getDb } from '../core/db.js';
import { uid, now, jsonGet } from '../core/util.js';

/**
 * Tenant validation rules — declarative field constraints evaluated on
 * create/update for CRM entities and custom objects. Entities are named
 * either by CRM base ('leads', 'contacts', …) or 'custom:<slug>'.
 */
export type ValidationRuleType = 'required' | 'min_length' | 'max_length' | 'min' | 'max' | 'pattern' | 'enum' | 'email' | 'phone';

export interface ValidationRule {
  id: string;
  org_id: string;
  entity: string;
  field: string;
  rule: ValidationRuleType;
  param: string | null;
  message: string | null;
  active: number;
  created_at: number;
}

export async function listValidationRules(orgId: string, entity?: string): Promise<ValidationRule[]>{
  if (entity) {
    return await getDb().prepare('SELECT * FROM validation_rules WHERE org_id = ? AND entity = ? ORDER BY created_at ASC').all(orgId, entity) as unknown as ValidationRule[];
  }
  return await getDb().prepare('SELECT * FROM validation_rules WHERE org_id = ? ORDER BY created_at ASC').all(orgId) as unknown as ValidationRule[];
}

export async function createValidationRule(orgId: string, data: { entity: string; field: string; rule: string; param?: unknown; message?: string }): Promise<ValidationRule>{
  const id = uid('vr');
  const param = data.param === undefined || data.param === null ? null : (typeof data.param === 'string' ? data.param : JSON.stringify(data.param));
  await getDb().prepare('INSERT INTO validation_rules (id, org_id, entity, field, rule, param, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, orgId, data.entity, data.field, data.rule, param, data.message ?? null, now());
  return await getDb().prepare('SELECT * FROM validation_rules WHERE id = ?').get(id) as unknown as ValidationRule;
}

export async function deleteValidationRule(orgId: string, id: string): Promise<boolean>{
  return (await getDb().prepare('DELETE FROM validation_rules WHERE org_id = ? AND id = ?').run(orgId, id)).changes > 0;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[+()\-.\s\d]{6,24}$/;

function isEmpty(v: unknown): boolean {
  return v === undefined || v === null || v === '';
}

/** Evaluate all active rules for an entity against a record payload.
 * Returns human-readable error messages (empty = valid). On update, rules
 * only apply to fields actually present in the payload (partial patches). */
export async function validateRecord(orgId: string, entity: string, data: Record<string, unknown>, mode: 'create' | 'update'): Promise<string[]> {
  const rules = (await listValidationRules(orgId, entity)).filter((r) => r.active);
  const errors: string[] = [];
  for (const rule of rules) {
    const present = rule.field in data;
    const value = data[rule.field];
    const label = `${entity}.${rule.field}`;
    const fail = (fallback: string) => errors.push(rule.message || `${label}: ${fallback}`);
    if (rule.rule === 'required') {
      if (mode === 'create' ? isEmpty(value) : (present && isEmpty(value))) fail('is required');
      continue;
    }
    if (isEmpty(value)) continue;
    switch (rule.rule) {
      case 'min_length':
        if (String(value).length < Number(rule.param || 0)) fail(`must be at least ${rule.param} characters`);
        break;
      case 'max_length':
        if (String(value).length > Number(rule.param || 0)) fail(`must be at most ${rule.param} characters`);
        break;
      case 'min':
        if (!(Number(value) >= Number(rule.param || 0))) fail(`must be >= ${rule.param}`);
        break;
      case 'max':
        if (!(Number(value) <= Number(rule.param || 0))) fail(`must be <= ${rule.param}`);
        break;
      case 'pattern': {
        try {
          if (!new RegExp(String(rule.param || '')).test(String(value))) fail('has invalid format');
        } catch { /* malformed rule param: ignore */ }
        break;
      }
      case 'enum': {
        const options = jsonGet<string[]>(rule.param, []);
        if (options.length && !options.map(String).includes(String(value))) fail(`must be one of: ${options.join(', ')}`);
        break;
      }
      case 'email':
        if (!EMAIL_RE.test(String(value))) fail('must be a valid email address');
        break;
      case 'phone':
        if (!PHONE_RE.test(String(value))) fail('must be a valid phone number');
        break;
      default:
        break;
    }
  }
  return errors;
}
