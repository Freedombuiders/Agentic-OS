// A module under another license (zalo: AGPL-3.0-only) is added only after the owner agrees; the agreement is kept.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import { afterEach, describe, expect, it } from 'vitest';
import { createModuleManager } from '../../modules/manager.js';
import { consentNotice, readConsent } from '../../modules/license-consent.js';
import { createTestHarness, type TestHarness } from '../../modules/test-deps.js';
import { errorBody, handleError } from '../errors.js';
import { modulesRoutes } from './modules.js';

const MODULES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'modules');
let h: TestHarness | undefined;
let stop: (() => Promise<void>) | undefined;
afterEach(async () => {
  await stop?.();
  h?.cleanup();
  h = undefined;
  stop = undefined;
});

function boot() {
  h = createTestHarness({ modulesDir: MODULES_DIR });
  const mgr = createModuleManager(h.deps, { fromDist: false });
  (h.deps as { modules: unknown }).modules = mgr;
  stop = () => mgr.stop();
  const app = new Hono();
  app.onError(handleError(h.deps.log));
  app.notFound((c) => c.json(errorBody('not_found', 'x'), 404));
  modulesRoutes(app, h.deps);
  const call = async (url: string, body?: unknown) => {
    const res = await app.request(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, json: (await res.json()) as any };
  };
  return { mgr, call, deps: h.deps };
}

describe('POST /api/modules/zalo/add needs the owner to accept AGPL and the nick-ban risk', () => {
  it('refuses without acceptLicense, adds with it, and remembers the agreement', async () => {
    const { mgr, call, deps } = boot();
    expect(mgr.discover().find((m) => m.manifest.id === 'zalo')?.manifest.license).toBe('AGPL-3.0-only');

    const refused = await call('/api/modules/zalo/add');
    expect(refused.status).toBe(409);
    expect(refused.json.error.message).toMatch(/AGPL-3\.0-only/);
    expect(refused.json.error.message).toMatch(/khoá/);
    expect(mgr.isEnabled('zalo')).toBe(false);
    expect(readConsent(deps.db, 'zalo')).toBeNull();

    const ok = await call('/api/modules/zalo/add', { acceptLicense: true });
    expect(ok.status).toBe(200);
    expect(mgr.isEnabled('zalo')).toBe(true);
    expect(readConsent(deps.db, 'zalo')).toMatchObject({ license: 'AGPL-3.0-only' });

    await mgr.remove('zalo');
    // agreed once: adding again does not ask again
    expect((await call('/api/modules/zalo/add')).status).toBe(200);
  });

  it('a module under the core license needs no agreement', async () => {
    const { call, mgr } = boot();
    expect((await call('/api/modules/dream/add')).status).toBe(200);
    expect(mgr.isEnabled('dream')).toBe(true);
  });

  it('the notice names the license and, for zalo, the unofficial library risk', () => {
    const text = consentNotice({ id: 'zalo', name: 'Zalo', license: 'AGPL-3.0-only' }).join(' ');
    expect(text).toMatch(/AGPL-3\.0-only/);
    expect(text).toMatch(/không chính thức/);
  });
});
