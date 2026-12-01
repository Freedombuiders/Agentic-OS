// The slim edition: the modules a fresh install adds by itself (plan §5.9 việc 6, T27 "Bản gọn").
// Every other module stays on the Module page for the owner to add. `zalo` is never in this list: it is AGPL-3.0-only
// and relies on an unofficial library, so it is added only through the setup step that explains both (setup-state.ts).
//
// Seeding happens once, on the first start of a database that has no module rows. A module whose requirements are
// not met yet (marketing, ads, social need a Composio key; learn needs marketing) stays "pending" and is retried at
// each start and when the owner finishes the Composio step, until it is added. Modules the owner removes later are
// never added back: only pending ones are retried.
import type { DB } from '../core/db.js';
import type { Logger } from '../core/log.js';

export const DEFAULT_MODULES = ['care', 'crm', 'marketing', 'social', 'ads', 'learn', 'dream'] as const;

/** Modules that must not be in any default list, whatever the env says. */
export const NEVER_DEFAULT = new Set(['zalo']);

const KV_KEY = 'setup.defaultModules';

export interface DefaultModulesState {
  /** ISO time of the first seeding; null before it ran */
  seededAt: string | null;
  /** 'fresh' = this install got the default list; 'existing' = the database already had modules, nothing was added */
  mode: 'fresh' | 'existing' | null;
  list: string[];
  added: string[];
  /** not added yet, with the reason (missing Composio key, required module…) */
  pending: { id: string; reason: string }[];
}

export interface ModuleAdder {
  list(): { manifest: { id: string } }[];
  isEnabled(id: string): boolean;
  add(id: string, opts?: { skipConnectionCheck?: boolean }): Promise<unknown>;
}

/** The list from AIOS_DEFAULT_MODULES ("off" or a comma list) or the built-in one; never zalo, never unknown ids. */
export function defaultModuleList(env: string | undefined, known: readonly string[]): string[] {
  const raw = env?.trim();
  if (raw === 'off' || raw === 'none') return [];
  const wanted = raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : [...DEFAULT_MODULES];
  return [...new Set(wanted)].filter((id) => !NEVER_DEFAULT.has(id) && known.includes(id));
}

export function readDefaultModulesState(db: DB): DefaultModulesState {
  const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(KV_KEY) as { value: string } | undefined;
  const empty: DefaultModulesState = { seededAt: null, mode: null, list: [], added: [], pending: [] };
  if (!row) return empty;
  try {
    return { ...empty, ...(JSON.parse(row.value) as Partial<DefaultModulesState>) };
  } catch {
    return empty;
  }
}

function save(db: DB, state: DefaultModulesState): void {
  db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(KV_KEY, JSON.stringify(state));
}

/** Add what can be added now, in list order (so required modules come first), repeating while progress is made. */
async function addAll(ids: string[], modules: ModuleAdder, log: Logger): Promise<{ added: string[]; pending: { id: string; reason: string }[] }> {
  const added: string[] = [];
  let todo = ids.filter((id) => !modules.isEnabled(id));
  const reasons = new Map<string, string>();
  for (let round = 0; round < ids.length && todo.length; round++) {
    const next: string[] = [];
    for (const id of todo) {
      try {
        await modules.add(id);
        added.push(id);
      } catch (err) {
        reasons.set(id, err instanceof Error ? err.message : String(err));
        next.push(id);
      }
    }
    if (next.length === todo.length) break;
    todo = next;
  }
  for (const id of todo) log.info({ module: id, reason: reasons.get(id) }, 'default module not added yet; will retry');
  return { added, pending: todo.map((id) => ({ id, reason: reasons.get(id) ?? '' })) };
}

/**
 * Run at every start. First start of a fresh database: add the default list. Later starts: retry only the pending ones.
 * Never throws (a module that fails to add stays pending).
 */
export async function seedDefaultModules(input: { db: DB; modules: ModuleAdder; log: Logger; env?: string; now?: () => Date }): Promise<DefaultModulesState> {
  const { db, modules, log } = input;
  const now = input.now ?? (() => new Date());
  const state = readDefaultModulesState(db);
  if (!state.seededAt) {
    const hasRows = (db.prepare('SELECT COUNT(*) AS n FROM modules').get() as { n: number }).n > 0;
    const list = defaultModuleList(input.env, modules.list().map((m) => m.manifest.id));
    if (hasRows) {
      const s: DefaultModulesState = { seededAt: now().toISOString(), mode: 'existing', list, added: [], pending: [] };
      save(db, s);
      return s;
    }
    const r = await addAll(list, modules, log);
    const s: DefaultModulesState = { seededAt: now().toISOString(), mode: 'fresh', list, added: r.added, pending: r.pending };
    save(db, s);
    return s;
  }
  if (!state.pending.length) return state;
  const r = await addAll(state.pending.map((p) => p.id), modules, log);
  const s: DefaultModulesState = { ...state, added: [...state.added, ...r.added], pending: r.pending };
  save(db, s);
  return s;
}

/**
 * Enable every discovered module on boot so all screens are shown by default (no separate Module toggle screen).
 * Respects module-to-module dependencies via multi-round ordering and skips connection requirements so modules
 * still open cleanly before external keys are configured.
 */
export async function enableAllModules(input: { modules: ModuleAdder; log: Logger; env?: string }): Promise<string[]> {
  const raw = input.env?.trim();
  if (raw === 'off' || raw === 'none') return [];
  const allIds = input.modules.list().map((m) => m.manifest.id);
  const added: string[] = [];
  let todo = allIds.filter((id) => !input.modules.isEnabled(id));
  const reasons = new Map<string, string>();
  for (let round = 0; round < allIds.length && todo.length; round++) {
    const next: string[] = [];
    for (const id of todo) {
      try {
        await input.modules.add(id, { skipConnectionCheck: true });
        added.push(id);
      } catch (err) {
        reasons.set(id, err instanceof Error ? err.message : String(err));
        next.push(id);
      }
    }
    if (next.length === todo.length) break;
    todo = next;
  }
  for (const id of todo) input.log.warn({ module: id, reason: reasons.get(id) }, 'module could not be auto-enabled');
  return added;
}
