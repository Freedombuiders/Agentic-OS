import { MachineError, createMachineClient, isUsableTunnelUrl, pairWithMachine } from './machine';
import { DEVICE_TOKEN, TUNNEL, fakeMachine } from '@/test/fake-machine';
import { draft, fakeInbox } from '@/test/fake-inbox';

const NEW_TUNNEL = 'https://new-address-77.trycloudflare.com';

function client(fetchImpl: typeof fetch, over: { refresh?: jest.Mock; onUnauthorized?: jest.Mock; timeoutMs?: number; conn?: null } = {}) {
  const refreshAddress = over.refresh ?? jest.fn(async () => null);
  const onUnauthorized = over.onUnauthorized ?? jest.fn();
  const api = createMachineClient({
    getConnection: () => (over.conn === null ? null : { machineId: 'mac_1', tunnelUrl: TUNNEL, token: DEVICE_TOKEN }),
    refreshAddress,
    onUnauthorized,
    fetch: fetchImpl,
    timeoutMs: over.timeoutMs,
  });
  return { api, refreshAddress, onUnauthorized };
}

async function caught(p: Promise<unknown>): Promise<MachineError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof MachineError) return e;
    throw e;
  }
  throw new Error('expected a MachineError');
}

describe('pairWithMachine', () => {
  it('posts the ticket and the phone name to the tunnel, and returns the device token once', async () => {
    const m = fakeMachine();
    const res = await pairWithMachine(TUNNEL, { ticket: 'eyJ.t', label: 'iPhone của Lan' }, { fetch: m.fetchImpl });
    expect(res.token).toBe(DEVICE_TOKEN);
    expect(m.calls[0]).toMatchObject({ method: 'POST', url: `${TUNNEL}/mobile/pair`, auth: null, body: { ticket: 'eyJ.t', label: 'iPhone của Lan' } });
  });

  it('a refused ticket is invalid_ticket with the reason; an unreachable computer is offline', async () => {
    const m = fakeMachine();
    m.state.pairStatus = 401;
    m.state.pairBody = { error: { code: 'invalid_ticket', message: 'Vé đã dùng.', reason: 'used' } };
    const e = await caught(pairWithMachine(TUNNEL, { ticket: 't', label: 'x' }, { fetch: m.fetchImpl }));
    expect(e).toMatchObject({ kind: 'invalid_ticket', reason: 'used', status: 401 });
    expect((await caught(pairWithMachine('https://dead.trycloudflare.com', { ticket: 't', label: 'x' }, { fetch: m.fetchImpl }))).kind).toBe('offline');
  });
});

describe('machine client', () => {
  it('sends the device token and reads /mobile/me and /mobile/attention', async () => {
    const m = fakeMachine();
    const { api } = client(m.fetchImpl);
    expect((await api.me()).machine.label).toBe('Máy ở tiệm');
    expect((await api.attention()).items).toHaveLength(1);
    expect(m.calls.every((c) => c.auth === `Bearer ${DEVICE_TOKEN}`)).toBe(true);
  });

  it('a network failure asks the cloud for the address exactly once and retries there when it changed', async () => {
    const m = fakeMachine({ alive: [NEW_TUNNEL] });
    const refresh = jest.fn(async () => NEW_TUNNEL);
    const { api } = client(m.fetchImpl, { refresh });
    const res = await api.attention();
    expect(res.items).toHaveLength(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledWith('mac_1');
    expect(m.calls.map((c) => c.url)).toEqual([`${TUNNEL}/mobile/attention`, `${NEW_TUNNEL}/mobile/attention`]);
  });

  it('still unreachable after the refresh: offline, with one refresh and at most two attempts', async () => {
    const m = fakeMachine({ alive: [] });
    const refresh = jest.fn(async () => NEW_TUNNEL);
    const { api } = client(m.fetchImpl, { refresh });
    expect((await caught(api.attention())).kind).toBe('offline');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(m.calls).toHaveLength(2);
  });

  it('same address from the cloud (or none, or the cloud unreachable): no second attempt, offline', async () => {
    for (const refresh of [jest.fn(async () => TUNNEL), jest.fn(async () => null), jest.fn(async () => { throw new Error('cloud down'); })]) {
      const m = fakeMachine({ alive: [] });
      const { api } = client(m.fetchImpl, { refresh });
      expect((await caught(api.me())).kind).toBe('offline');
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(m.calls).toHaveLength(1);
    }
  });

  it('the tunnel edge answering 530 for a gone computer counts as unreachable', async () => {
    const fetchImpl = jest.fn(async () => new Response('<html>Error 1033</html>', { status: 530 })) as unknown as typeof fetch;
    const refresh = jest.fn(async () => null);
    const { api } = client(fetchImpl, { refresh });
    expect((await caught(api.me())).kind).toBe('offline');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('a time limit: a computer that never answers is offline, not a spinner', async () => {
    const fetchImpl = jest.fn((_u: string, init: RequestInit) => new Promise<Response>((_r, reject) => {
      init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    })) as unknown as typeof fetch;
    const { api } = client(fetchImpl, { timeoutMs: 20 });
    expect((await caught(api.me())).kind).toBe('offline');
  });

  it('401: the computer revoked this phone; the hook gets the rejected token, no address refresh', async () => {
    const m = fakeMachine();
    m.state.revoked = true;
    const { api, onUnauthorized, refreshAddress } = client(m.fetchImpl);
    const e = await caught(api.me());
    expect(e.kind).toBe('unauthorized');
    expect(onUnauthorized).toHaveBeenCalledWith(DEVICE_TOKEN);
    expect(refreshAddress).not.toHaveBeenCalled();
    expect(e.message).not.toContain(DEVICE_TOKEN);
  });

  it('maps 403 (scope), 429, 503 not_enabled and odd bodies', async () => {
    const answer = (status: number, body: unknown) => jest.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
    expect((await caught(client(answer(403, { error: { code: 'forbidden', message: 'x', scope: 'approve' } })).api.request('/mobile/x', { method: 'POST' }))).kind).toBe('forbidden');
    expect((await caught(client(answer(429, { error: { code: 'rate_limited', message: 'x' } })).api.me())).kind).toBe('rate_limited');
    expect((await caught(client(answer(503, { error: { code: 'not_enabled', message: 'x' } })).api.me())).kind).toBe('not_enabled');
    expect((await caught(client(answer(200, ['not', 'an', 'object'])).api.me())).kind).toBe('invalid_response');
  });

  it('not paired: no call at all', async () => {
    const fetchImpl = jest.fn() as unknown as typeof fetch;
    expect((await caught(client(fetchImpl, { conn: null }).api.me())).kind).toBe('not_paired');
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('isUsableTunnelUrl', () => {
  it('https only; http only on loopback when allowed', () => {
    expect(isUsableTunnelUrl(TUNNEL)).toBe(true);
    expect(isUsableTunnelUrl('http://abc.trycloudflare.com')).toBe(false);
    expect(isUsableTunnelUrl('http://127.0.0.1:4382')).toBe(false);
    expect(isUsableTunnelUrl('http://127.0.0.1:4382', true)).toBe(true);
    expect(isUsableTunnelUrl('https://u:p@x.example.com')).toBe(false);
    expect(isUsableTunnelUrl(null)).toBe(false);
  });
});

describe('T25 calls', () => {
  it('reach the right /mobile routes with the device token, ids encoded', async () => {
    const inbox = fakeInbox();
    const m = fakeMachine({ handle: inbox.handle });
    const { api } = client(m.fetchImpl);
    await api.inbox('unanswered');
    await api.conversation('c1');
    await api.messages('c1', { after: 'cur-m1' });
    await api.draft('c1');
    await api.approveDraft('d1', { expectedRevision: 1 });
    await api.send('c1', 'req-12345678', 'Dạ');
    await api.setMode('c1', 'off');
    await api.resolveAttention('module:learn:weekly');
    await api.registerPush({ token: 'ExponentPushToken[x]', quietHours: null, utcOffsetMinutes: 420 });
    expect(m.calls.map((c) => `${c.method} ${c.url.slice(TUNNEL.length)}`)).toEqual([
      'GET /mobile/inbox?filter=unanswered',
      'GET /mobile/inbox/c1',
      'GET /mobile/inbox/c1/messages?after=cur-m1',
      'GET /mobile/inbox/c1/draft',
      'POST /mobile/drafts/d1/approve',
      'POST /mobile/inbox/c1/send',
      'PUT /mobile/inbox/c1/mode',
      'POST /mobile/attention/module%3Alearn%3Aweekly/resolve',
      'PUT /mobile/push-token',
    ]);
    expect(m.calls.every((c) => c.auth === `Bearer ${DEVICE_TOKEN}`)).toBe(true);
    expect(m.calls[5]!.body).toEqual({ clientRequestId: 'req-12345678', text: 'Dạ' });
  });

  it('409 is a conflict carrying the computer\'s code (stale_revision), 403 is forbidden', async () => {
    const inbox = fakeInbox({ draft: draft({ revision: 2 }) });
    const m = fakeMachine({ handle: inbox.handle });
    const { api } = client(m.fetchImpl);
    const e = await caught(api.approveDraft('d1', { expectedRevision: 1 }));
    expect(e).toMatchObject({ kind: 'conflict', status: 409, code: 'stale_revision' });
    const forbidden = fakeMachine({ handle: () => ({ status: 403, body: { error: { code: 'forbidden', message: 'x', scope: 'reply' } } }) });
    expect(await caught(client(forbidden.fetchImpl).api.send('c1', 'req-12345678', 'x'))).toMatchObject({ kind: 'forbidden' });
  });
});
