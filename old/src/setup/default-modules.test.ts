import { describe, expect, it } from 'vitest';
import { migrateCore, openDb } from '../core/db.js';
import { testLog } from '../shared/test-kit.js';
import { DEFAULT_MODULES, defaultModuleList, enableAllModules, readDefaultModulesState, seedDefaultModules, type ModuleAdder } from './default-modules.js';

const KNOWN = ['care', 'crm', 'marketing', 'social', 'ads', 'learn', 'dream', 'zalo', 'kol', 'video', 'radar', 'finance', 'gmail'];

/** A fake manager: marketing, ads and social need Composio; crm needs care; learn needs marketing. */
function fakeModules(db: ReturnType<typeof openDb>, opts: { composio: boolean }) {
  const enabled = new Set<string>();
  const needs: Record<string, string[]> = { crm: ['care'], learn: ['marketing'], social: ['marketing'] };
  const needsComposio = new Set(['marketing', 'ads', 'social']);
  const m: ModuleAdder & { enabled: Set<string>; composio: boolean } = {
    enabled,
    composio: opts.composio,
    list: () => KNOWN.map((id) => ({ manifest: { id } })),
    isEnabled: (id) => enabled.has(id),
    async add(id, opts) {
      if (needsComposio.has(id) && !m.composio && !opts?.skipConnectionCheck) throw new Error('Cần kết nối "composio" (vào trang Kết nối).');
      for (const r of needs[id] ?? []) if (!enabled.has(r)) throw new Error(`Cần thêm module "${r}" trước.`);
      enabled.add(id);
      db.prepare("INSERT INTO modules (id, enabled, version) VALUES (?, 1, '1') ON CONFLICT(id) DO UPDATE SET enabled = 1").run(id);
    },
  };
  return m;
}

const freshDb = () => {
  const db = openDb(':memory:');
  migrateCore(db);
  return db;
};

describe('default modules (slim edition)', () => {
  it('the list is the seven of the plan, never zalo, and can be changed or turned off by env', () => {
    expect([...DEFAULT_MODULES]).toEqual(['care', 'crm', 'marketing', 'social', 'ads', 'learn', 'dream']);
    expect(defaultModuleList(undefined, KNOWN)).toEqual([...DEFAULT_MODULES]);
    expect(defaultModuleList('off', KNOWN)).toEqual([]);
    expect(defaultModuleList('care, zalo, nope, care', KNOWN)).toEqual(['care']);
    // a module missing from this checkout is skipped
    expect(defaultModuleList(undefined, ['care', 'dream'])).toEqual(['care', 'dream']);
  });

  it('a fresh install adds what it can; the rest waits and is added once Composio is connected', async () => {
    const db = freshDb();
    const mods = fakeModules(db, { composio: false });
    const first = await seedDefaultModules({ db, modules: mods, log: testLog });
    expect(first.mode).toBe('fresh');
    expect(first.added.sort()).toEqual(['care', 'crm', 'dream']);
    expect(first.pending.map((p) => p.id)).toEqual(['marketing', 'social', 'ads', 'learn']);
    expect(first.pending[0]!.reason).toMatch(/composio/);
    expect(mods.isEnabled('zalo')).toBe(false);

    // next start without Composio: nothing changes
    expect((await seedDefaultModules({ db, modules: mods, log: testLog })).pending).toHaveLength(4);
    mods.composio = true;
    const later = await seedDefaultModules({ db, modules: mods, log: testLog });
    expect(later.pending).toEqual([]);
    expect([...mods.enabled].sort()).toEqual(['ads', 'care', 'crm', 'dream', 'learn', 'marketing', 'social']);
    expect(readDefaultModulesState(db).added).toHaveLength(7);
  });

  it('never adds back a module the owner removed', async () => {
    const db = freshDb();
    const mods = fakeModules(db, { composio: true });
    await seedDefaultModules({ db, modules: mods, log: testLog });
    mods.enabled.delete('dream');
    await seedDefaultModules({ db, modules: mods, log: testLog });
    expect(mods.isEnabled('dream')).toBe(false);
  });

  it('an existing install (modules already in the database) gets nothing added', async () => {
    const db = freshDb();
    db.prepare("INSERT INTO modules (id, enabled, version) VALUES ('kol', 1, '1')").run();
    const mods = fakeModules(db, { composio: true });
    const s = await seedDefaultModules({ db, modules: mods, log: testLog });
    expect(s.mode).toBe('existing');
    expect(mods.enabled.size).toBe(0);
  });

  it('enableAllModules activates every discovered module in dependency order even without Composio', async () => {
    const db = freshDb();
    const mods = fakeModules(db, { composio: false });
    const added = await enableAllModules({ modules: mods, log: testLog });
    expect(added.sort()).toEqual([...KNOWN].sort());
    expect(await enableAllModules({ modules: mods, log: testLog, env: 'off' })).toEqual([]);
  });
});
