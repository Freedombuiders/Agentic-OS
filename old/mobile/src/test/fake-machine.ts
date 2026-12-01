import type { ApiMachine, MobileAttentionItem, PairTicketResponse } from '../../../packages/api-types/src/index';

export const TUNNEL = 'https://quiet-river-1234.trycloudflare.com';
export const DEVICE_TOKEN = 'aiosd_test_device_token_0123456789';

export const machine = (over: Partial<ApiMachine> = {}): ApiMachine => ({
  id: 'mac_1', label: 'Máy ở tiệm', tunnelUrl: TUNNEL, online: true, lastSeenAt: '2026-11-27T08:55:00.000Z', createdAt: '2026-11-20T08:00:00.000Z', ...over,
});

export const ticket = (m: ApiMachine = machine()): PairTicketResponse => ({ ticket: 'eyJ.test.ticket', expiresAt: '2026-11-27T09:05:00.000Z', machine: m });

export const attentionItem = (over: Partial<MobileAttentionItem> = {}): MobileAttentionItem => ({
  key: 'task:12', kind: 'review', title: 'Cần duyệt: bài đăng thứ Sáu', detail: null, severity: 'info', taskId: 12, moduleId: null,
  createdAt: '2026-11-27T08:00:00.000Z', target: { type: 'attention' }, ...over,
});

export interface FakeMachineCall { method: string; url: string; auth: string | null; body: unknown }

/**
 * A fake computer behind its tunnel: answers /mobile/pair, /mobile/me, /mobile/attention, DELETE /mobile/me at the
 * addresses in `alive`. Any other address fails like a dead tunnel (network error). `handle` answers more routes (T25).
 */
export type FakeHandler = (method: string, url: URL, body: any) => { status: number; body: unknown } | undefined;

export function fakeMachine(opts: { alive?: string[]; items?: MobileAttentionItem[]; handle?: FakeHandler } = {}) {
  const calls: FakeMachineCall[] = [];
  const state = { alive: new Set(opts.alive ?? [TUNNEL]), items: opts.items ?? [attentionItem()], revoked: false, pairStatus: 200, pairBody: null as unknown };
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const device = { id: 'dev_1', label: 'iPhone của Lan', scopes: ['read', 'approve', 'reply'], createdAt: '2026-11-27T09:00:00.000Z', lastSeenAt: null };
  const fetchImpl = (async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    const headers = (init.headers ?? {}) as Record<string, string>;
    const method = init.method ?? 'GET';
    calls.push({ method, url: input, auth: headers.Authorization ?? null, body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined });
    if (!state.alive.has(url.origin)) throw new TypeError('Network request failed');
    if (url.pathname === '/mobile/pair' && method === 'POST') {
      if (state.pairStatus !== 200) return json(state.pairStatus, state.pairBody);
      const body = JSON.parse(String(init.body)) as { label: string };
      return json(200, { token: DEVICE_TOKEN, device: { ...device, label: body.label }, machine: { id: 'mac_1', label: 'Máy ở tiệm' } });
    }
    if (headers.Authorization !== `Bearer ${DEVICE_TOKEN}` || state.revoked) return json(401, { error: { code: 'unauthorized', message: 'Mã thiết bị không hợp lệ hoặc đã bị thu hồi.' } });
    if (url.pathname === '/mobile/me' && method === 'GET') return json(200, { device, machine: { id: 'mac_1', label: 'Máy ở tiệm' } });
    if (url.pathname === '/mobile/me' && method === 'DELETE') { state.revoked = true; return json(200, { ok: true }); }
    if (url.pathname === '/mobile/attention') return json(200, { items: state.items });
    const extra = opts.handle?.(method, url, typeof init.body === 'string' ? JSON.parse(init.body) : undefined);
    if (extra) return json(extra.status, extra.body);
    return json(404, { error: { code: 'not_found', message: 'Không có đường này.' } });
  }) as unknown as typeof fetch;
  return { calls, state, fetchImpl };
}

export const pairedSecrets = (tunnelUrl = TUNNEL) => ({
  'agenticos.device.token': DEVICE_TOKEN,
  'agenticos.device.machine': JSON.stringify({
    machineId: 'mac_1', machineLabel: 'Máy ở tiệm', tunnelUrl, deviceId: 'dev_1', deviceLabel: 'iPhone của Lan', scopes: ['read', 'approve', 'reply'], pairedAt: '2026-11-27T09:00:00.000Z',
  }),
});
