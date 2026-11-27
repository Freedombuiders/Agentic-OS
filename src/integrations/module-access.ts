// Which integrations a module may read through ctx.integrations (values / read).
//
// Rule: a module reads only the integrations it declares in module.json `integrations`, plus the ones it brings
// itself (ModuleDefinition.integrations). An integration marked `moduleOnly` must also be allowed for that module by
// the owner (kv `integration.modules.<id>`). Everything else gets null / is refused.
import type { DB } from '../core/db.js';
import { getIntegration } from './registry.js';

const KV_PREFIX = 'integration.modules.';

/** Module ids the owner allowed to use a moduleOnly integration. */
export function ownerModuleGrants(db: DB, integrationId: string): string[] {
  const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(KV_PREFIX + integrationId) as { value: string } | undefined;
  if (!row) return [];
  try {
    const parsed = JSON.parse(row.value) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function setOwnerModuleGrants(db: DB, integrationId: string, moduleIds: string[]): string[] {
  const clean = [...new Set(moduleIds.map((m) => m.trim()).filter((m) => /^[a-z][a-z0-9-]*$/.test(m)))].sort();
  db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(KV_PREFIX + integrationId, JSON.stringify(clean));
  return clean;
}

export type ModuleIntegrationDecision = { ok: true } | { ok: false; reason: 'undeclared' | 'module-only' };

export function moduleMayUseIntegration(
  input: { moduleId: string; declared: readonly string[]; own: readonly string[]; integrationId: string },
  ownerGrants: (integrationId: string) => string[],
): ModuleIntegrationDecision {
  const { moduleId, declared, own, integrationId } = input;
  if (!declared.includes(integrationId) && !own.includes(integrationId)) return { ok: false, reason: 'undeclared' };
  if (getIntegration(integrationId)?.moduleOnly && !ownerGrants(integrationId).includes(moduleId)) return { ok: false, reason: 'module-only' };
  return { ok: true };
}
