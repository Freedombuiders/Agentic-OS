// Settings › Điện thoại (T23). The phone gateway itself is a separate app on its own port (src/mobile/server.ts);
// these core routes only switch it on and off and manage paired phones. Every write here is an owner route
// (src/api/owner.ts OWNER_ROUTES: /api/mobile/*).
//
//   GET    /api/mobile/status          on/off, gateway, tunnel, cloud registration, number of phones
//   POST   /api/mobile/enable          { confirm: true, label? }  (the settings screen shows what is opened first)
//   POST   /api/mobile/disable
//   GET    /api/mobile/devices         paired phones, revoked ones included
//   PATCH  /api/mobile/devices/:id     { scopes }
//   DELETE /api/mobile/devices/:id     revoke: the phone's next call gets 401
import type { Hono } from 'hono';
import { z } from 'zod';
import type { AppDeps } from '../../core/deps.js';
import { CLOUD_INTEGRATION_ID } from '../../integrations/agenticos-cloud/login.js';
import { normaliseCloudUrl } from '../../integrations/agenticos-cloud/client.js';
import { integrationServiceFor } from '../../integrations/mount.js';
import type { FetchImpl } from '../../integrations/media-http.js';
import { DEVICE_SCOPES } from '../../mobile/devices.js';
import { mobilePortFrom } from '../../mobile/server.js';
import { createMobileService, MobileSetupError, type MobileService, type MobileServiceOptions } from '../../mobile/service.js';
import type { SpawnImpl } from '../../mobile/tunnel.js';
import type { CareOwnerPort } from '../../mobile/routes/inbox.js';
import { badRequest, errorBody } from '../errors.js';
import { body } from '../util.js';

export interface MobileRouteOptions {
  /** tests: fake cloud, fake cloudflared, port 0 */
  fetchImpl?: FetchImpl;
  spawnImpl?: SpawnImpl;
  port?: number;
  cloudflaredPath?: string;
  limits?: MobileServiceOptions['limits'];
  /** tests: fake Expo push service */
  pushFetchImpl?: FetchImpl;
}

const services = new WeakMap<object, MobileService>();

/** One phone service per app: main.ts starts and stops it, the settings routes drive it. */
export function mobileServiceFor(deps: AppDeps, opts: MobileRouteOptions = {}): MobileService {
  let s = services.get(deps);
  if (!s) {
    const integrations = integrationServiceFor(deps);
    s = createMobileService({
      db: deps.db,
      cipher: deps.cipher,
      log: deps.log,
      attention: deps.attention,
      audit: deps.audit,
      cloudCredentials: () => {
        const v = integrations.credentials.loadValues(CLOUD_INTEGRATION_ID);
        if (!v?.session_token || !v.cloud_url) return null;
        try {
          return { cloudUrl: normaliseCloudUrl(v.cloud_url), token: v.session_token };
        } catch {
          return null;
        }
      },
      port: opts.port ?? mobilePortFrom(),
      cloudflaredPath: opts.cloudflaredPath ?? (process.env.AIOS_CLOUDFLARED_PATH?.trim() || 'cloudflared'),
      fetchImpl: opts.fetchImpl,
      spawnImpl: opts.spawnImpl,
      limits: opts.limits,
      // T25: the phone's inbox goes through care's own owner routes, in process (modules/care/server/api/owner-api.ts)
      care: () => (typeof deps.modules?.provides === 'function' ? deps.modules.provides<{ ownerApi?: CareOwnerPort }>('care')?.ownerApi : undefined),
      pushFetchImpl: opts.pushFetchImpl,
      expoAccessToken: () => process.env.AIOS_EXPO_ACCESS_TOKEN?.trim() || undefined,
    });
    services.set(deps, s);
    const svc = s;
    // T25: a new "Cần bạn" item may wake the owner's phone (push.ts decides whether and when)
    deps.bus.on('attention', (e) => {
      if (!e.resolved) svc.push.notify(e.item.key);
    });
  }
  return s;
}

export function mobileRoutes(app: Hono, deps: AppDeps, opts: MobileRouteOptions = {}): void {
  const svc = () => mobileServiceFor(deps, opts);

  app.get('/api/mobile/status', (c) => c.json(svc().status()));

  app.post('/api/mobile/enable', async (c) => {
    const input = await body(c, z.object({ confirm: z.boolean().optional(), label: z.string().max(80).optional() }), { optional: true });
    // the switch is only reachable through the explanation screen; a bare call without it is refused
    if (input.confirm !== true) throw badRequest('Hãy đọc phần giải thích điều gì được mở ra rồi xác nhận (confirm: true).');
    try {
      return c.json(await svc().enable(input.label));
    } catch (e) {
      if (e instanceof MobileSetupError) {
        const code = { 400: 'bad_request', 409: 'conflict', 412: 'requirements_missing', 502: 'bad_gateway' }[e.status];
        return c.json({ error: { code, message: e.message } }, e.status);
      }
      throw e;
    }
  });

  app.post('/api/mobile/disable', async (c) => c.json(await svc().disable()));

  app.get('/api/mobile/devices', (c) => c.json({ items: svc().listDevices() }));

  app.patch('/api/mobile/devices/:id', async (c) => {
    const input = await body(c, z.object({ scopes: z.array(z.enum(DEVICE_SCOPES as [string, ...string[]])).min(1).max(DEVICE_SCOPES.length) }));
    if (!svc().setDeviceScopes(c.req.param('id'), input.scopes as (typeof DEVICE_SCOPES)[number][])) {
      return c.json(errorBody('not_found', 'Không tìm thấy điện thoại này, hoặc nó đã bị thu hồi.'), 404);
    }
    return c.json({ ok: true });
  });

  app.delete('/api/mobile/devices/:id', (c) => {
    if (!svc().revokeDevice(c.req.param('id'))) return c.json(errorBody('not_found', 'Không tìm thấy điện thoại này, hoặc nó đã bị thu hồi.'), 404);
    return c.json({ ok: true });
  });
}
