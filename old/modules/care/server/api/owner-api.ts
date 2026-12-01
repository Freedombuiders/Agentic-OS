/**
 * T25: care's owner actions for callers that are not the dashboard (the paired phone, through the mobile gateway).
 *
 * There is deliberately no second implementation here. Each call runs the very same /api/m/care route handler the
 * dashboard uses (validation, read gate, dispatch gate, exact-revision approve, idempotent reply, handoff/pause rules,
 * the fixed error envelope), on a private in-process instance of the care routes whose `actor` is the caller's label,
 * so `approvedBy` records who acted ("điện thoại iPhone của Lan"). That instance is never mounted on any server.
 *
 * Only the routes in OWNER_API_ROUTES can be reached; anything else is a 404 without running a handler. The caller
 * (src/mobile) is responsible for authenticating the device and checking its scope before calling.
 */

import { Hono } from 'hono';
import { registerCareRoutes, type CareApiDeps, type CareApiHandle } from './index.js';
import { encodeCursor } from './util.js';

export type OwnerApiMethod = 'GET' | 'POST' | 'PUT' | 'PATCH';

/** The care routes a phone may reach (the T25 table), and nothing else. */
export const OWNER_API_ROUTES: ReadonlyArray<{ method: OwnerApiMethod; pattern: RegExp }> = [
  { method: 'GET', pattern: /^\/conversations$/ },
  { method: 'GET', pattern: /^\/conversations\/[^/]+$/ },
  { method: 'GET', pattern: /^\/conversations\/[^/]+\/messages$/ },
  { method: 'GET', pattern: /^\/conversations\/[^/]+\/drafts$/ },
  { method: 'GET', pattern: /^\/conversations\/[^/]+\/bot$/ },
  { method: 'POST', pattern: /^\/conversations\/[^/]+\/replies$/ },
  { method: 'PUT', pattern: /^\/conversations\/[^/]+\/ai$/ },
  { method: 'GET', pattern: /^\/drafts\/[^/]+$/ },
  { method: 'PATCH', pattern: /^\/drafts\/[^/]+$/ },
  { method: 'POST', pattern: /^\/drafts\/[^/]+\/approve$/ },
  { method: 'POST', pattern: /^\/drafts\/[^/]+\/discard$/ },
];

export interface CareOwnerApiResult {
  status: number;
  /** care's JSON answer: the DTO, or the error envelope `{ code, message, currentRevision? }` */
  body: unknown;
}

export interface CareOwnerApi {
  /**
   * Runs one allowed care route as `actor`. `path` is relative to /api/m/care and may carry a query string; ids in it
   * must already be URI-encoded. Never throws for an HTTP-level failure: the status and envelope come back.
   */
  request(actor: string, method: OwnerApiMethod, path: string, body?: unknown): Promise<CareOwnerApiResult>;
  /** The `after=` cursor of a message (for polling newer messages than the newest one the caller has). */
  messageCursor(sentAtMs: number, messageId: string): string;
}

const MAX_INSTANCES = 20;

export function isOwnerApiRoute(method: string, path: string): boolean {
  const pathname = path.split('?')[0] ?? '';
  return OWNER_API_ROUTES.some((r) => r.method === method && r.pattern.test(pathname));
}

/** `depsFor` returns the SAME deps the module mounts its routes with; only `actor` differs. */
export function createCareOwnerApi(depsFor: () => CareApiDeps): CareOwnerApi {
  const instances = new Map<string, { app: Hono; handle: CareApiHandle }>();

  const instanceFor = (actor: string) => {
    let hit = instances.get(actor);
    if (hit) {
      instances.delete(actor);
      instances.set(actor, hit); // most recently used last
      return hit;
    }
    const app = new Hono();
    const handle = registerCareRoutes(app, { ...depsFor(), actor });
    hit = { app, handle };
    instances.set(actor, hit);
    if (instances.size > MAX_INSTANCES) {
      const [oldest, entry] = instances.entries().next().value as [string, { handle: CareApiHandle }];
      entry.handle.close();
      instances.delete(oldest);
    }
    return hit;
  };

  return {
    messageCursor: (sentAtMs, messageId) => encodeCursor(sentAtMs, messageId),

    async request(actor, method, path, body) {
      if (!path.startsWith('/') || !isOwnerApiRoute(method, path)) {
        return { status: 404, body: { code: 'NOT_FOUND', message: 'Not found.' } };
      }
      const label = actor.trim().slice(0, 120) || 'unknown';
      const { app } = instanceFor(label);
      const res = await app.request(`http://care.local${path}`, {
        method,
        headers: body === undefined ? {} : { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      let json: unknown = null;
      try {
        const text = await res.text();
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }
      return { status: res.status, body: json };
    },
  };
}
