// Who can reach the Meta writes: architecture (no ModuleAction, no integration command, one import path) and the
// owner principal over the real HTTP stack (S1): no owner, an agent's run token, or a cross-site page is refused.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../_lib/composio.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../_lib/composio.js')>();
  return { ...actual, graphProxy: vi.fn(async () => { throw new Error('no Meta call is expected in this test'); }) };
});

import { graphProxy } from '../../_lib/composio.js';
import type { AppDeps } from '../../../src/core/deps.js';
import { createOwnerAuth, OWNER_HEADER } from '../../../src/api/owner.js';
import { createApiServer } from '../../../src/api/server.js';
import { integrationServiceFor } from '../../../src/integrations/mount.js';
import { createModuleManager } from '../../../src/modules/manager.js';
import { createTestHarness, type TestHarness } from '../../../src/modules/test-deps.js';
import { createAdsModule } from './index.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..', '..');
const MODULES_DIR = path.join(REPO, 'modules');

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) sourceFiles(p, out);
    else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

describe('architecture: the Meta writes are reachable from the owner route only', () => {
  const files = [...sourceFiles(path.join(REPO, 'src')), ...sourceFiles(MODULES_DIR)];
  const rel = (p: string) => path.relative(REPO, p).split(path.sep).join('/');

  it('the ads module declares no ModuleAction and no integration', () => {
    const def = createAdsModule();
    expect(def.actions).toBeUndefined();
    expect(def.integrations).toBeUndefined();
    const index = fs.readFileSync(path.join(HERE, 'index.ts'), 'utf8');
    expect(index).not.toMatch(/\bactions\s*:/);
    expect(index).not.toMatch(/\bintegrations\s*:/);
  });

  it('only routes.ts imports apply.ts, and only apply.ts calls pauseEntity / setDailyBudget', () => {
    const applyFile = path.join(HERE, 'apply');
    const importsApply = files.filter((f) => {
      const specs = [...fs.readFileSync(f, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]!);
      return specs.some((s) => s.startsWith('.') && path.resolve(path.dirname(f), s).replace(/\.(js|ts)$/, '') === applyFile);
    });
    expect(importsApply.map(rel)).toEqual(['modules/ads/server/routes.ts']);

    const writers = files.filter((f) => /\b(pauseEntity|setDailyBudget)\b/.test(fs.readFileSync(f, 'utf8'))).map(rel).sort();
    expect(writers).toEqual(['modules/ads/server/apply.ts', 'modules/ads/server/graph-tools.ts']);
  });

  it('no file that defines ModuleActions or integration commands points at apply.ts or the writes', () => {
    const offenders = files.filter((f) => {
      // code only: apply.ts's own header comment explains that it is not a ModuleAction
      const text = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      const definesActions = /\bModuleAction\b|\bactions\s*:\s*\{|IntegrationDefinition|\bcommands\s*:/.test(text);
      return definesActions && /\bapplyRecommendation\b|ads\/server\/apply|\bpauseEntity\b|\bsetDailyBudget\b/.test(text);
    });
    expect(offenders.map(rel)).toEqual([]);
  });

  it('the route lives on the ads sub-app under /recommendations/:id/apply and nowhere else', () => {
    const hits = files.filter((f) => fs.readFileSync(f, 'utf8').includes('/apply\'') && fs.readFileSync(f, 'utf8').includes('applyRecommendation'));
    expect(hits.map(rel)).toEqual(['modules/ads/server/routes.ts']);
  });
});

let h: TestHarness | undefined;
let stop: (() => Promise<void>) | undefined;
afterEach(async () => {
  await stop?.();
  stop = undefined;
  h?.cleanup();
  h = undefined;
});

async function boot() {
  h = createTestHarness({ modulesDir: MODULES_DIR });
  h.fakes.connections.set('composio', { id: 'composio', type: 'composio' } as never);
  const mgr = createModuleManager(h.deps, { fromDist: false });
  (h.deps as { modules: unknown }).modules = mgr;
  const owner = createOwnerAuth({ db: h.deps.db, token: h.deps.config.token, print: () => {} });
  const server = createApiServer(h.deps, { owner });
  const r = await mgr.add('ads', { installAgents: false });
  expect(r.module.error).toBeUndefined();
  stop = () => mgr.stop();
  const now = Math.floor(Date.now() / 1000);
  h.deps.db.prepare(`INSERT INTO fb_ad_accounts (id, name, currency, connection_id, entity_id, enabled, status, synced_at, created_at, updated_at)
    VALUES ('act_1', 'Thử', 'VND', 'ca_1', 'e1', 1, 'ACTIVE', ?, ?, ?)`).run(now, now, now);
  const recId = Number(h.deps.db.prepare(`INSERT INTO fb_ads_recommendations (account_id, level, object_id, object_name, action, rule, reason, state, created_at, updated_at)
    VALUES ('act_1', 'campaign', '120001', 'Chiến dịch thử', 'off_now', 'R1', 'Lý do', 'open', ?, ?)`).run(now, now).lastInsertRowid);
  return { app: server.app, owner, deps: h.deps, recId };
}

const stateOf = (deps: AppDeps, id: number) => (deps.db.prepare('SELECT state FROM fb_ads_recommendations WHERE id = ?').get(id) as { state: string }).state;

describe('owner principal over HTTP', () => {
  it('refuses the apply route without the owner, with an agent run token, and from another site', async () => {
    const { app, owner, deps, recId } = await boot();
    const apply = (headers: Record<string, string> = {}) =>
      app.request(`/api/m/ads/recommendations/${recId}/apply`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: '{}' });

    const anon = await apply();
    expect(anon.status).toBe(401);
    expect(anon.headers.get(OWNER_HEADER)).toBe('required');

    // an agent (or a bot) holds a run token for the MCP bridge; it is not the owner
    const run = integrationServiceFor(deps as AppDeps).createRunToken('ads-analyst', 3);
    expect((await apply({ authorization: `Bearer ${run}` })).status).toBe(401);
    // nor can it turn writes on
    const put = await app.request('/api/m/ads/settings', { method: 'PUT', headers: { 'content-type': 'application/json', authorization: `Bearer ${run}` }, body: JSON.stringify({ writeEnabled: true }) });
    expect(put.status).toBe(401);
    const core = await app.request('/api/modules/ads/settings', { method: 'PUT', headers: { 'content-type': 'application/json', authorization: `Bearer ${run}` }, body: JSON.stringify({ writeEnabled: true }) });
    expect(core.status).toBe(401);

    // the owner's paired browser
    const paired = await app.request('/api/owner/pair', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost', 'sec-fetch-site': 'same-origin' },
      body: JSON.stringify({ code: owner.issueCode() }),
    });
    const cookie = paired.headers.get('set-cookie')!.split(';')[0]!;
    // ...but from another site
    expect((await apply({ cookie, origin: 'http://evil.example' })).status).toBe(403);

    // the owner reaches the module, which still refuses: writes are off by default
    const ok = await apply({ cookie, origin: 'http://localhost', 'sec-fetch-site': 'same-origin' });
    expect(ok.status).toBe(409);
    expect((await ok.json()).code).toBe('write_disabled');

    expect(stateOf(deps, recId)).toBe('open');
    expect(vi.mocked(graphProxy)).not.toHaveBeenCalled();
  });
});
