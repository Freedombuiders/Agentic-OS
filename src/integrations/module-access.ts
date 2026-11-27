// Which integrations a module may use through ctx.integrations (values / read / treg).
//
// Rule: a module uses only the integrations it declares in module.json `integrations`, plus the ones it brings
// itself (ModuleDefinition.integrations). Anything else gets null / is refused.
// A `moduleOnly` integration (Treg) never hands its values to any module, declared or not: the credential stays in
// core, and modules reach it only through its own client (ctx.integrations.treg()), which also checks the owner's
// list of allowed modules (Kết nối › Treg). So a moduleOnly integration needs the declaration AND the owner's list.
import { getIntegration } from './registry.js';

export type ModuleIntegrationDecision = { ok: true } | { ok: false; reason: 'undeclared' | 'module-only' };

/** May this module use the integration at all (declared or its own)? */
export function moduleDeclaresIntegration(input: { declared: readonly string[]; own: readonly string[]; integrationId: string }): boolean {
  return input.declared.includes(input.integrationId) || input.own.includes(input.integrationId);
}

/** May this module read the integration's stored values (ctx.integrations.values / read)? */
export function moduleMayReadValues(input: { declared: readonly string[]; own: readonly string[]; integrationId: string }): ModuleIntegrationDecision {
  if (!moduleDeclaresIntegration(input)) return { ok: false, reason: 'undeclared' };
  if (getIntegration(input.integrationId)?.moduleOnly) return { ok: false, reason: 'module-only' };
  return { ok: true };
}
