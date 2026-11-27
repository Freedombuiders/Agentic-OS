/** A fake treg.to for tests: no test ever reaches the real service. Records every request with its headers. */
import type { FetchImpl } from './client.js';

export interface FakeTregRequest { method: string; path: string; query: Record<string, string>; headers: Record<string, string>; body?: unknown }

export interface FakeTregCallReply {
  status?: number;
  body?: unknown;
  /** X-Treg-Cost-Micro; omit for a call served on the team's own key */
  costMicro?: number;
  callId?: string;
  tregError?: boolean;
  /** never answer (until the request is aborted) */
  hang?: boolean;
}

export const GOOD_TOKEN = 'treg_tok_good_123456';

export interface FakeTreg {
  fetch: FetchImpl;
  requests: FakeTregRequest[];
  calls: () => FakeTregRequest[];
  /** catalog price per endpoint id; absent = 404 from the catalog */
  prices: Record<string, { usd: number | null; type?: string; unit?: string; varies?: boolean; method?: string }>;
  /** reply per endpoint id for /call */
  replies: Record<string, FakeTregCallReply>;
  balanceMicro: number;
  /** when set, every request fails at the network level */
  offline: boolean;
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

export function createFakeTreg(): FakeTreg {
  const fake: FakeTreg = {
    requests: [],
    calls: () => fake.requests.filter((r) => r.path.startsWith('/call/')),
    prices: {},
    replies: {},
    balanceMicro: 930_000,
    offline: false,
    fetch: async (input, init) => {
      const url = new URL(input);
      const headers: Record<string, string> = {};
      new Headers(init?.headers).forEach((v, k) => { headers[k] = v; });
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) as unknown : undefined;
      fake.requests.push({ method: init?.method ?? 'GET', path: decodeURIComponent(url.pathname), query: Object.fromEntries(url.searchParams), headers, ...(body !== undefined ? { body } : {}) });
      if (fake.offline) throw new TypeError(`fetch failed ${input}`);
      const tregErr = { 'x-treg-error': '1' };
      if (url.pathname.startsWith('/catalog/')) {
        if (url.pathname === '/catalog/search') {
          return json(200, {
            query: url.searchParams.get('q'), count: 1, results: Object.entries(fake.prices).map(([id, p]) => ({
              id, provider: 'prov', name: `Tool ${id}`, summary: 'does a thing', method: p.method ?? 'POST', platform: 'tiktok', kind: 'data',
              cost: { type: p.type ?? 'per_call', usd: p.usd, unit: p.unit ?? 'call', varies: p.varies ?? false },
            })),
          });
        }
        const id = decodeURIComponent(url.pathname.slice('/catalog/endpoints/'.length));
        const p = fake.prices[id];
        if (!p) return json(404, { detail: 'unknown endpoint' }, tregErr);
        return json(200, { id, provider: 'prov', name: `Tool ${id}`, method: p.method ?? 'POST', cost: { type: p.type ?? 'per_call', usd: p.usd, unit: p.unit ?? 'call', varies: p.varies ?? false }, input: { body: { username: { type: 'string' } } } });
      }
      if (headers['x-treg-token'] !== GOOD_TOKEN) return json(401, { error: 'not_authenticated', message: 'bad token' }, tregErr);
      if (url.pathname === '/home') return json(200, { team: { name: 'Shop Hoa Sen', slug: 'hoa-sen' }, balance_micro: fake.balanceMicro });
      if (url.pathname.startsWith('/call/')) {
        const id = decodeURIComponent(url.pathname.slice('/call/'.length));
        const r = fake.replies[id] ?? { body: { ok: true }, costMicro: 1000, callId: `call_${fake.requests.length}` };
        if (r.hang) {
          return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
        }
        const h: Record<string, string> = { ...(r.tregError ? tregErr : {}) };
        if (r.costMicro !== undefined) h['x-treg-cost-micro'] = String(r.costMicro);
        if (r.callId) h['x-treg-call-id'] = r.callId;
        return json(r.status ?? 200, r.body ?? {}, h);
      }
      return json(404, { detail: 'not found' }, tregErr);
    },
  };
  return fake;
}
