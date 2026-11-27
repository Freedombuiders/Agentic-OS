// The machine's calls to the cloud for the phone feature (T23): who am I, register this machine, report the tunnel
// address (signed), and the public keys that sign pair tickets. The machine session token comes from the
// `agenticos-cloud` integration (stored encrypted); it never goes into an error message.
import type { ApiMachine } from '../../packages/api-types/src/index.js';
import type { FetchImpl } from '../integrations/media-http.js';
import { scrub } from '../integrations/media-http.js';
import { signTunnelReport } from './keys.js';
import type { Jwk } from './tickets.js';

export interface CloudCredentials {
  cloudUrl: string;
  token: string;
}

export class MobileCloudError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'MobileCloudError';
  }
}

const TIMEOUT_MS = 20_000;

export function createMobileCloud(opts: { credentials: () => CloudCredentials | null; fetchImpl?: FetchImpl }) {
  const fetchImpl: FetchImpl = opts.fetchImpl ?? ((input, init) => fetch(input, init));

  const creds = (): CloudCredentials => {
    const c = opts.credentials();
    if (!c?.cloudUrl || !c.token) throw new MobileCloudError('Máy chưa đăng nhập AgenticOS Cloud. Vào Kết nối hoặc Kho dữ liệu, bấm "Đăng nhập cloud" trước.', 412);
    return c;
  };

  async function call<T>(method: string, path: string, json?: unknown, auth = true): Promise<T> {
    const c = creds();
    let res: Response;
    try {
      res = await fetchImpl(`${c.cloudUrl}${path}`, {
        method,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        redirect: 'error',
        headers: {
          Accept: 'application/json',
          ...(auth ? { Authorization: `Bearer ${c.token}` } : {}),
          ...(json === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: json === undefined ? undefined : JSON.stringify(json),
      });
    } catch {
      throw new MobileCloudError('Không kết nối được AgenticOS Cloud.');
    }
    const text = await res.text().catch(() => '');
    let body: unknown = {};
    try { body = text ? JSON.parse(text) : {}; } catch { /* not json */ }
    if (!res.ok) {
      const msg = (body as { error?: { message?: unknown } }).error?.message;
      const detail = typeof msg === 'string' ? scrub(msg, c.token).slice(0, 300) : `HTTP ${res.status}`;
      if (res.status === 401 && auth) throw new MobileCloudError('Phiên đăng nhập cloud của máy đã hết hạn hoặc bị thu hồi. Đăng nhập cloud lại.', 401);
      throw new MobileCloudError(`AgenticOS Cloud: ${detail}`, res.status);
    }
    return body as T;
  }

  return {
    cloudUrl: (): string | null => opts.credentials()?.cloudUrl ?? null,

    async me(): Promise<{ id: string; email: string }> {
      const r = await call<{ user?: { id?: unknown; email?: unknown } }>('GET', '/me');
      if (typeof r.user?.id !== 'string' || typeof r.user.email !== 'string') throw new MobileCloudError('AgenticOS Cloud trả lời /me không hợp lệ.');
      return { id: r.user.id, email: r.user.email };
    },

    registerMachine: (label: string, publicKey: string) => call<ApiMachine>('POST', '/machines', { label, publicKey }),

    reportTunnel(machineId: string, tunnelUrl: string | null, privateKeyPem: string, now = Date.now()): Promise<ApiMachine> {
      const signature = signTunnelReport(privateKeyPem, machineId, tunnelUrl, now);
      return call<ApiMachine>('PUT', `/machines/${encodeURIComponent(machineId)}/tunnel`, { tunnelUrl, ts: now, signature });
    },

    async jwks(): Promise<Jwk[]> {
      const r = await call<{ keys?: unknown }>('GET', '/.well-known/jwks.json', undefined, false);
      return Array.isArray(r.keys) ? (r.keys.filter((k) => k && typeof k === 'object') as Jwk[]) : [];
    },
  };
}

export type MobileCloud = ReturnType<typeof createMobileCloud>;

/** Caches the cloud's JWKS; an unknown kid refetches, at most once every `minRefetchMs`. */
export function createJwksCache(fetchKeys: () => Promise<Jwk[]>, opts: { ttlMs?: number; minRefetchMs?: number; now?: () => number } = {}) {
  const ttl = opts.ttlMs ?? 10 * 60_000;
  const minRefetch = opts.minRefetchMs ?? 30_000;
  const now = opts.now ?? Date.now;
  let keys: Jwk[] = [];
  let fetchedAt = -Infinity;

  const refresh = async () => {
    keys = await fetchKeys();
    fetchedAt = now();
  };

  return {
    async keyFor(kid: string): Promise<Jwk | undefined> {
      if (now() - fetchedAt > ttl) await refresh();
      let hit = keys.find((k) => k.kid === kid);
      if (!hit && now() - fetchedAt >= minRefetch) {
        await refresh();
        hit = keys.find((k) => k.kid === kid);
      }
      return hit;
    },
    clear() {
      keys = [];
      fetchedAt = -Infinity;
    },
  };
}
