// The route table of the mobile gateway. Every route is added through a MobileRouter so it must name a scope; the
// gateway test walks the app's routes and fails on any route that is not under /mobile/ or was added another way.
//
// Adding a route (T25 and later): write a file next to this one exporting `(r: MobileRouter, ctx: MobileRouteContext)`
// and call it from registerMobileRoutes below, e.g.
//   r.post('/mobile/drafts/:id/approve', 'approve', async (c) => { … c.var.device … });
import type { Context, Hono } from 'hono';
import type { DeviceScope } from '../../../packages/api-types/src/index.js';
import type { AttentionItem } from '../../core/types.js';
import { requireDevice, type DeviceAuthOptions, type MobileEnv, type RateLimiter } from '../auth.js';
import type { DeviceRow, DeviceStore } from '../devices.js';
import type { VerifiedTicket } from '../tickets.js';
import type { PushNotifier } from '../push.js';
import { attentionRoutes } from './attention.js';
import { inboxRoutes, type CareOwnerPort } from './inbox.js';
import { meRoutes } from './me.js';
import { pairRoutes } from './pair.js';
import { pushRoutes } from './push.js';

export type MobileHandler = (c: Context<MobileEnv>) => Response | Promise<Response>;
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface MobileRouteSpec {
  method: Method;
  path: string;
  /** 'pairing' = no device token yet (only POST /mobile/pair) */
  scope: DeviceScope | 'pairing';
}

export interface MobileRouter {
  get(path: string, scope: DeviceScope, handler: MobileHandler): void;
  post(path: string, scope: DeviceScope, handler: MobileHandler): void;
  put(path: string, scope: DeviceScope, handler: MobileHandler): void;
  patch(path: string, scope: DeviceScope, handler: MobileHandler): void;
  delete(path: string, scope: DeviceScope, handler: MobileHandler): void;
  readonly specs: readonly MobileRouteSpec[];
}

/** What routes may use. Nothing here reaches the core API's routes; only services. */
export interface MobileRouteContext {
  devices: DeviceStore;
  /** `resolve` (T25) lets the owner dismiss an item from the phone */
  attention: { list(): AttentionItem[]; resolve?(key: string): void };
  /** T25: care's owner actions, while the care module is enabled */
  care?: () => CareOwnerPort | undefined;
  /** T25: push notifications (token registration, refs) */
  push?: Pick<PushNotifier, 'getPrefs' | 'setPrefs' | 'resolveRef'>;
  /** T25: the core audit log; the phone's actions are recorded as "điện thoại <label>" */
  audit?: (entry: { actor: string; action: string; target?: string | null; detail?: Record<string, unknown> | null }) => void;
  /** this machine as the phone sees it; null while the phone feature is off or not set up */
  identity: () => { machineId: string; machineLabel: string; cloudUserId: string } | null;
  verifyTicket: (ticket: string) => Promise<VerifiedTicket>;
  pairLimiter: RateLimiter;
  onPaired?: (device: DeviceRow) => void;
  onUnpaired?: (device: DeviceRow) => void;
}

export function createMobileRouter(app: Hono<MobileEnv>, auth: DeviceAuthOptions, specs: MobileRouteSpec[] = []): MobileRouter & { pairing(path: string, handler: MobileHandler): void } {
  const add = (method: Method, path: string, scope: DeviceScope, handler: MobileHandler) => {
    if (!path.startsWith('/mobile/')) throw new Error(`mobile route outside /mobile/: ${path}`);
    specs.push({ method, path, scope });
    app.on(method, path, requireDevice(scope, auth), handler);
  };
  return {
    get: (p, s, h) => add('GET', p, s, h),
    post: (p, s, h) => add('POST', p, s, h),
    put: (p, s, h) => add('PUT', p, s, h),
    patch: (p, s, h) => add('PATCH', p, s, h),
    delete: (p, s, h) => add('DELETE', p, s, h),
    pairing(path, handler) {
      specs.push({ method: 'POST', path, scope: 'pairing' });
      app.post(path, handler);
    },
    specs,
  };
}

export function registerMobileRoutes(r: ReturnType<typeof createMobileRouter>, ctx: MobileRouteContext): void {
  pairRoutes(r, ctx);
  meRoutes(r, ctx);
  attentionRoutes(r, ctx);
  inboxRoutes(r, ctx);
  pushRoutes(r, ctx);
}
