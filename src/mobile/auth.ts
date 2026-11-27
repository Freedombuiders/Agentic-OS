// Who is calling the mobile gateway, and may they? Every /mobile route except /mobile/pair needs a device token
// (`Authorization: Bearer aiosd_…`) of a device that is not revoked and was paired by the cloud account this machine is
// signed in to now. Each route declares one scope (routes/index.ts); a device without it gets 403. Requests are limited
// per device, and bad tokens are limited globally (everything arrives from the local tunnel, so there is no client IP).
import type { Context, MiddlewareHandler } from 'hono';
import type { DeviceScope } from '../../packages/api-types/src/index.js';
import type { DeviceRow, DeviceStore } from './devices.js';

export interface MobileEnv {
  Variables: { device: DeviceRow };
}

export interface RateLimiter {
  /** Counts one hit for `key`; `ok: false` once the window's limit is passed. */
  hit(key: string): { ok: boolean; retryAfterSec: number };
}

/** Fixed-window counters in memory. Enough for one machine; counts reset when the app restarts. */
export function createRateLimiter(opts: { limit: number; windowMs: number; now?: () => number }): RateLimiter {
  const now = opts.now ?? Date.now;
  const windows = new Map<string, { start: number; count: number }>();
  return {
    hit(key) {
      const t = now();
      const start = Math.floor(t / opts.windowMs) * opts.windowMs;
      if (windows.size > 1000) for (const [k, w] of windows) if (w.start !== start) windows.delete(k);
      const w = windows.get(key);
      const entry = w && w.start === start ? w : { start, count: 0 };
      entry.count++;
      windows.set(key, entry);
      return { ok: entry.count <= opts.limit, retryAfterSec: Math.max(1, Math.ceil((start + opts.windowMs - t) / 1000)) };
    },
  };
}

export const mobileError = (c: Context, status: 400 | 401 | 403 | 404 | 409 | 412 | 413 | 429 | 500 | 503, code: string, message: string, extra: Record<string, unknown> = {}) =>
  c.json({ error: { code, message, ...extra } }, status);

export interface DeviceAuthOptions {
  devices: DeviceStore;
  /** the cloud account signed in on this machine now; null when the phone feature is not set up */
  cloudUserId: () => string | null;
  perDevice: RateLimiter;
  failures: RateLimiter;
}

const bearer = (c: Context): string => {
  const m = /^Bearer\s+(\S+)$/i.exec(c.req.header('authorization') ?? '');
  return m?.[1] ?? '';
};

/** Middleware for one route: valid device token, then rate limit, then the route's scope. */
export function requireDevice(scope: DeviceScope, opts: DeviceAuthOptions): MiddlewareHandler<MobileEnv> {
  return async (c, next) => {
    const token = bearer(c);
    const device = token ? opts.devices.findByToken(token) : undefined;
    const owner = opts.cloudUserId();
    if (!device || !owner || device.cloudUserId !== owner) {
      const limited = opts.failures.hit('bad-token');
      if (!limited.ok) {
        c.header('Retry-After', String(limited.retryAfterSec));
        return mobileError(c, 429, 'rate_limited', 'Quá nhiều lần gọi với mã thiết bị sai. Thử lại sau.');
      }
      return mobileError(c, 401, 'unauthorized', 'Mã thiết bị không hợp lệ hoặc đã bị thu hồi. Ghép lại điện thoại với máy.');
    }
    const rate = opts.perDevice.hit(device.id);
    if (!rate.ok) {
      c.header('Retry-After', String(rate.retryAfterSec));
      return mobileError(c, 429, 'rate_limited', 'Điện thoại gọi máy quá nhiều lần. Thử lại sau ít phút.');
    }
    if (!device.scopes.includes(scope)) {
      return mobileError(c, 403, 'forbidden', 'Điện thoại này không có quyền làm việc này.', { scope });
    }
    c.set('device', device);
    await next();
  };
}
