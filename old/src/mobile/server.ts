// The mobile gateway: a second, separate Hono app that only knows /mobile/* routes. It listens on 127.0.0.1 (never
// another address) at AIOS_MOBILE_PORT, default 4382; only the cloudflared tunnel (tunnel.ts) brings it to the
// internet. The core API on 4380 stays local: this app does not mount, proxy or forward to any /api/* route, so a
// phone token can never reach them (server.test.ts checks a list of sensitive core routes).
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { createRateLimiter, mobileError, type MobileEnv, type RateLimiter } from './auth.js';
import { createMobileRouter, registerMobileRoutes, type MobileRouteContext, type MobileRouter, type MobileRouteSpec } from './routes/index.js';

export const MOBILE_HOST = '127.0.0.1';
export const DEFAULT_MOBILE_PORT = 4382;

export interface MobileLimits {
  /** requests per device per minute (default 120) */
  perDevicePerMin?: number;
  /** pairing attempts per minute, all callers together (default 10) */
  pairPerMin?: number;
  /** requests with a bad device token per minute, all callers together (default 30) */
  badTokensPerMin?: number;
}

export interface MobileAppOptions extends Omit<MobileRouteContext, 'pairLimiter'> {
  limits?: MobileLimits;
  now?: () => number;
  /** routes added by later work (T25) or tests, through the same scoped router */
  extraRoutes?: (r: MobileRouter) => void;
}

export interface MobileApp {
  app: Hono<MobileEnv>;
  routes: readonly MobileRouteSpec[];
}

export function createMobileApp(opts: MobileAppOptions): MobileApp {
  const app = new Hono<MobileEnv>();
  const minute = 60_000;
  const limiter = (limit: number): RateLimiter => createRateLimiter({ limit, windowMs: minute, now: opts.now });

  app.onError((err, c) => {
    // never echo the error: it could carry a request detail; the core logger is not reachable from here on purpose
    void err;
    return mobileError(c, 500, 'internal', 'Lỗi trên máy, thử lại sau.');
  });
  app.notFound((c) => mobileError(c, 404, 'not_found', 'Không có đường này.'));
  app.use('*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store');
    c.header('X-Content-Type-Options', 'nosniff');
  });
  app.use('/mobile/*', bodyLimit({ maxSize: 32 * 1024, onError: (c) => mobileError(c, 413, 'too_large', 'Thân yêu cầu quá lớn.') }));

  const router = createMobileRouter(app, {
    devices: opts.devices,
    cloudUserId: () => opts.identity()?.cloudUserId ?? null,
    perDevice: limiter(opts.limits?.perDevicePerMin ?? 120),
    failures: limiter(opts.limits?.badTokensPerMin ?? 30),
  });
  registerMobileRoutes(router, { ...opts, pairLimiter: limiter(opts.limits?.pairPerMin ?? 10) });
  opts.extraRoutes?.(router);
  return { app, routes: router.specs };
}

export interface MobileListener {
  port: number;
  host: string;
  close(): Promise<void>;
}

/** Listens on 127.0.0.1 only. Port 0 picks a free port (tests). */
export function listenMobileGateway(app: Hono<MobileEnv>, port: number): Promise<MobileListener> {
  return new Promise((resolve, reject) => {
    const server = serve({ fetch: app.fetch, hostname: MOBILE_HOST, port }, (info: AddressInfo) => {
      resolve({
        port: info.port,
        host: info.address,
        close: () =>
          new Promise<void>((done) => {
            const s = server as Server;
            s.closeAllConnections?.();
            s.close(() => done());
          }),
      });
    });
    server.on('error', reject);
  });
}

export function mobilePortFrom(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.AIOS_MOBILE_PORT);
  return Number.isInteger(n) && n > 0 && n < 65536 ? n : DEFAULT_MOBILE_PORT;
}
