import { AsyncLocalStorage } from 'node:async_hooks';
import type { ModuleContext } from '../../../src/modules/sdk.js';
const contexts = new AsyncLocalStorage<ModuleContext>();
export const currentContext = () => contexts.getStore();
export const withContext = <T>(ctx: ModuleContext, fn: () => T): T => contexts.run(ctx, fn);
export const isFbStudioEnabled = () => currentContext()?.settings.get<boolean>('enabled', true) ?? true;
export async function notifyOwner(detail: string): Promise<void> {
 currentContext()?.attention.raise({ key: 'ads:connection', title: 'Kết nối quảng cáo cần kiểm tra', detail, link: '/m/ads', severity: 'warn' });
}
/** Only test harnesses bind a context outside a request or scheduled callback. */
export const bindTestContext = (ctx: ModuleContext): void => contexts.enterWith(ctx);

/** Rules the owner can switch off on the Quản lý screen (R5, "leave learning alone", is always on). */
export const TOGGLEABLE_RULES = ['R1', 'R2', 'R3', 'R4', 'CLONE'] as const;

export interface AdsSettings {
  /** Owner approved writes to Meta (one click per write). Off unless the owner turns it on. */
  writeEnabled: boolean;
  /** R4: results per week an object needs before a +20% budget is suggested. */
  minResultsPerWeek: number;
  rulesDisabled: string[];
}

export const DEFAULT_MIN_RESULTS_PER_WEEK = 10;

function parseRules(raw: unknown): string[] {
  try {
    const list = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(list) ? list.filter((r): r is string => (TOGGLEABLE_RULES as readonly string[]).includes(r)) : [];
  } catch {
    return [];
  }
}

/** The module's settings with their defaults; read fresh on every call (never cached). */
export function adsSettings(): AdsSettings {
  const s = currentContext()?.settings;
  const min = Number(s?.get<number>('minResultsPerWeek', DEFAULT_MIN_RESULTS_PER_WEEK));
  return {
    writeEnabled: s?.get<boolean>('writeEnabled', false) === true,
    minResultsPerWeek: Number.isFinite(min) && min >= 1 ? Math.round(min) : DEFAULT_MIN_RESULTS_PER_WEEK,
    rulesDisabled: parseRules(s?.get<string>('rulesDisabled', '[]')),
  };
}
