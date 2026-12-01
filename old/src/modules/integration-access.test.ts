// A module uses only the integrations it declares in module.json; moduleOnly ones (Treg) never give out values.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { integrationServiceFor } from '../integrations/mount.js';
import { registerIntegration, unregisterIntegration } from '../integrations/registry.js';
import type { IntegrationDefinition } from '../integrations/types.js';
import { createModuleContext } from './context.js';
import { readManifest } from './loader.js';
import type { ModuleContext, ModuleManifest } from './sdk.js';
import { createSettingsStore } from './settings.js';
import { createTestHarness, type TestHarness } from './test-deps.js';

const FX = path.join(path.dirname(fileURLToPath(import.meta.url)), '__tests__', 'modules', 'fx');

const secretBox: IntegrationDefinition = {
  id: 'hop-kin',
  name: 'Hộp kín',
  category: 'Thử',
  description: 'Chỉ module được chủ cho phép mới đọc được.',
  setupSteps: [],
  fields: [{ key: 'api_key', label: 'Khoá', kind: 'secret', required: true }],
  test: async () => ({ ok: true, detail: 'ok' }),
  commands: [],
  agentGuide: 'test only',
  moduleOnly: true,
};

let h: TestHarness;
const stops: Set<() => void>[] = [];

function ctxFor(patch: Partial<ModuleManifest>, own: string[] = []): ModuleContext {
  const manifest = { ...readManifest(FX), ...patch };
  const settings = createSettingsStore(h.deps.db, h.deps.cipher, () => manifest);
  const res = { stops: new Set<() => void>() };
  stops.push(res.stops);
  return createModuleContext(h.deps, manifest, FX, res, { settings, isEnabled: () => false, provides: () => undefined, ownIntegrations: () => own });
}

beforeEach(() => {
  h = createTestHarness();
  registerIntegration(secretBox);
  const store = integrationServiceFor(h.deps).oauthStore;
  store.save('pancake', { api_key: 'PANCAKE-SECRET', shop_id: '1' }, { ok: true, detail: 'ok' });
  store.save('pexels', { api_key: 'PEXELS-SECRET' }, { ok: true, detail: 'ok' });
  store.save('hop-kin', { api_key: 'BOX-SECRET' }, { ok: true, detail: 'ok' });
});
afterEach(() => {
  unregisterIntegration(secretBox.id);
  for (const set of stops.splice(0)) for (const s of [...set]) s();
  h.cleanup();
});

describe('ctx.integrations: declared integrations only', () => {
  it('returns the values of a declared integration', () => {
    const ctx = ctxFor({ integrations: ['pancake'] });
    expect(ctx.integrations.values('pancake')).toMatchObject({ api_key: 'PANCAKE-SECRET' });
  });

  it('gives null for an undeclared integration, and logs the refusal once', () => {
    const ctx = ctxFor({ integrations: ['pancake'] });
    expect(ctx.integrations.values('pexels')).toBeNull();
    expect(ctx.integrations.values('pexels')).toBeNull();
    const denied = h.deps.audit.list({ action: 'integration.module.denied' });
    expect(denied).toHaveLength(1);
    expect(denied[0]).toMatchObject({ actor: 'module:fx', target: 'pexels' });
  });

  it('gives null when the module declares nothing at all', () => {
    const ctx = ctxFor({ integrations: [] });
    expect(ctx.integrations.values('pancake')).toBeNull();
  });

  it('refuses read() of an undeclared integration before reaching the service', async () => {
    const ctx = ctxFor({ integrations: [] });
    await expect(ctx.integrations.read('pancake', 'orders list')).rejects.toMatchObject({ name: 'IntegrationAccessDeniedError' });
  });

  it('allows an integration the module brings itself without declaring it', () => {
    const ctx = ctxFor({}, ['pexels']);
    expect(ctx.integrations.values('pexels')).toMatchObject({ api_key: 'PEXELS-SECRET' });
  });

  it('a moduleOnly integration never gives values, even when declared', () => {
    expect(ctxFor({ integrations: ['hop-kin'] }).integrations.values('hop-kin')).toBeNull();
    expect(ctxFor({}).integrations.values('hop-kin')).toBeNull();
    // null by design for moduleOnly: no audit noise
    expect(h.deps.audit.list({ action: 'integration.module.denied' }).map((e) => e.target)).toEqual(['hop-kin']);
  });

  it('treg() is refused unless the module declares "treg"', async () => {
    const undeclared = ctxFor({ integrations: [] }).integrations.treg();
    expect(undeclared.available()).toMatchObject({ ok: false, code: 'not_allowed' });
    expect((undeclared.available() as { reason: string }).reason).toMatch(/module\.json/);
    await expect(undeclared.call('x/y')).rejects.toMatchObject({ name: 'TregError', code: 'not_allowed' });
    // declared: the Treg client itself decides (here: not connected yet), not the declaration check
    const declared = ctxFor({ integrations: ['treg'] }).integrations.treg();
    expect(declared.available()).toMatchObject({ ok: false, code: 'not_connected' });
  });
});
