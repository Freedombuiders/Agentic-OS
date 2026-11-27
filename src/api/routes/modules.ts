import type { Hono } from 'hono';
import { z } from 'zod';
import type { AppDeps } from '../../core/deps.js';
import { body, found, readJson, parse } from '../util.js';
import { ApiError, badRequest } from '../errors.js';
import { consentNotice, hasConsent, needsConsent, recordConsent } from '../../modules/license-consent.js';

export function modulesRoutes(app: Hono, deps: AppDeps): void {
  const mod = (id: string) => found(deps.modules.get(id), 'module');

  app.get('/api/modules', (c) => c.json({ items: deps.modules.list() }));
  app.get('/api/modules/:id', (c) => c.json(mod(c.req.param('id'))));
  app.post('/api/modules/:id/add', async (c) => {
    const m = mod(c.req.param('id'));
    const { acceptLicense, ...opts } = await body(c, z.object({ installAgents: z.boolean().optional(), acceptLicense: z.boolean().optional() }), { optional: true });
    // a module under another license (zalo: AGPL-3.0-only, unofficial Zalo library) needs the owner's agreement first
    if (needsConsent(m.manifest) && !hasConsent(deps.db, m.manifest)) {
      if (acceptLicense !== true) {
        throw new ApiError('conflict', `Cần đồng ý trước khi thêm: ${consentNotice(m.manifest).join(' ')} Gửi lại với acceptLicense: true.`);
      }
      recordConsent(deps.db, m.manifest);
      deps.audit.log({ actor: 'user', action: 'module.license.accept', target: m.manifest.id, detail: { license: m.manifest.license } });
    }
    return c.json(await deps.modules.add(c.req.param('id'), opts));
  });
  app.post('/api/modules/:id/remove', async (c) => {
    mod(c.req.param('id'));
    return c.json(await deps.modules.remove(c.req.param('id')));
  });
  app.post('/api/modules/:id/purge', async (c) => {
    mod(c.req.param('id'));
    const { confirm } = await body(c, z.object({ confirm: z.string() }));
    await deps.modules.purge(c.req.param('id'), confirm);
    return c.json({ ok: true });
  });
  app.get('/api/modules/:id/settings', (c) => c.json(deps.modules.settings(mod(c.req.param('id')).manifest.id)));
  app.put('/api/modules/:id/settings', async (c) => {
    const id = mod(c.req.param('id')).manifest.id;
    const patch = parse(z.record(z.string(), z.unknown()), await readJson(c));
    if (Array.isArray(patch)) throw badRequest('Cài đặt phải là một đối tượng.');
    return c.json(deps.modules.updateSettings(id, patch));
  });
}
