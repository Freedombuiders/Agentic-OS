// T25 push: the machine calls a FAKE Expo push service. Batching, no customer data in the payload, quiet hours, invalid
// tokens dropped, off without a paired phone, and the two push routes on the gateway.
import { describe, expect, it } from 'vitest';
import type { AttentionItem } from '../core/types.js';
import { createDeviceStore } from './devices.js';
import { buildPushMessage, createPushNotifier, EXPO_PUSH_URL, inQuietHours, PUSH_TITLE, PUSH_WINDOW_MS, type PushTimers } from './push.js';
import { createMobileApp } from './server.js';
import { MACHINE_ID, T0, USER_ID, fakeAttention, memDb } from './test-mobile.js';

const TOKEN_A = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]';
const TOKEN_B = 'ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]';

/** Manual clock and timers: nothing waits for real time. */
function manualTimers(clock: { now: number }) {
  const pending: { at: number; fn: () => void; id: number }[] = [];
  let seq = 0;
  const timers: PushTimers = {
    set: (fn, ms) => {
      const t = { at: clock.now + ms, fn, id: ++seq };
      pending.push(t);
      return t.id;
    },
    clear: (id) => {
      const i = pending.findIndex((t) => t.id === id);
      if (i >= 0) pending.splice(i, 1);
    },
  };
  const advance = (ms: number) => {
    clock.now += ms;
    for (;;) {
      pending.sort((a, b) => a.at - b.at);
      const next = pending[0];
      if (!next || next.at > clock.now) break;
      pending.shift();
      next.fn();
    }
  };
  return { timers, advance };
}

function fakeExpo(answer: (messages: any[]) => unknown = (m) => ({ data: m.map(() => ({ status: 'ok', id: 'tk' })) })) {
  const calls: { url: string; headers: Record<string, string>; messages: any[]; raw: string }[] = [];
  const fetchImpl = async (url: string, init: RequestInit = {}) => {
    const raw = String(init.body);
    const messages = JSON.parse(raw) as any[];
    calls.push({ url, headers: init.headers as Record<string, string>, messages, raw });
    return new Response(JSON.stringify(answer(messages)), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return { calls, fetchImpl };
}

function setup(opts: { enabled?: boolean; answer?: Parameters<typeof fakeExpo>[0]; accessToken?: string } = {}) {
  const db = memDb();
  const clock = { now: T0 };
  const devices = createDeviceStore({ db, now: () => clock.now });
  const expo = fakeExpo(opts.answer);
  const { timers, advance } = manualTimers(clock);
  const state = { enabled: opts.enabled ?? true };
  const push = createPushNotifier({ db, devices, enabled: () => state.enabled, fetchImpl: expo.fetchImpl, now: () => clock.now, timers, accessToken: () => opts.accessToken });
  let jti = 0;
  const phone = (label: string, token: string | null) => {
    const { device } = devices.pair({ jti: `j${++jti}`, label, scopes: ['read'], cloudUserId: USER_ID });
    if (token) devices.setPushToken(device.id, token);
    return device;
  };
  return { db, clock, devices, expo, push, advance, phone, state };
}

describe('push notifier', () => {
  it('sends nothing without a phone that registered for notifications', async () => {
    const s = setup();
    s.phone('Không bật thông báo', null);
    s.push.notify('module:care:care:draft:c1');
    await s.push.flush();
    expect(s.expo.calls).toHaveLength(0);
  });

  it('sends nothing while the phone feature is off', async () => {
    const s = setup({ enabled: false });
    s.phone('iPhone', TOKEN_A);
    s.push.notify('module:care:care:draft:c1');
    await s.push.flush();
    expect(s.expo.calls).toHaveLength(0);
  });

  it('first item at once, the rest of the minute merged into one notification with a count', async () => {
    const s = setup();
    s.phone('iPhone', TOKEN_A);
    s.push.notify('k1');
    await s.push.flush();
    expect(s.expo.calls).toHaveLength(1);
    expect(s.expo.calls[0]!.url).toBe(EXPO_PUSH_URL);
    expect(s.expo.calls[0]!.messages).toEqual([{ to: TOKEN_A, title: PUSH_TITLE, body: 'Mở app để xem.', data: { ref: expect.any(String), count: 1 }, sound: 'default', priority: 'high' }]);

    s.advance(10_000);
    s.push.notify('k2');
    s.advance(10_000);
    s.push.notify('k3');
    s.push.notify('k4');
    await s.push.flush();
    expect(s.expo.calls).toHaveLength(1); // still inside the window
    s.advance(PUSH_WINDOW_MS);
    await s.push.flush();
    expect(s.expo.calls).toHaveLength(2);
    expect(s.expo.calls[1]!.messages[0]).toMatchObject({ title: PUSH_TITLE, body: '3 việc mới. Mở app để xem.', data: { count: 3 } });
    expect(s.push.resolveRef(s.expo.calls[1]!.messages[0].data.ref)?.keys).toEqual(['k2', 'k3', 'k4']);

    // a quiet minute closes the window; the next item goes out at once again
    s.advance(PUSH_WINDOW_MS * 2);
    s.push.notify('k5');
    await s.push.flush();
    expect(s.expo.calls).toHaveLength(3);
  });

  it('carries no customer data: not the item title, detail, key, conversation id, name or message text', async () => {
    const s = setup();
    s.phone('iPhone', TOKEN_A);
    const item: AttentionItem = {
      key: 'module:care:care:draft:conv-chi-lan-0912345678', kind: 'module', title: 'Chị Lan 0912 345 678: có tin nháp chờ duyệt',
      detail: 'Khách hỏi: áo len size M còn không', link: '/m/care/inbox/conv-chi-lan-0912345678', severity: 'info', createdAt: '2026-11-27T09:00:00.000Z',
    };
    s.push.notify(item.key);
    await s.push.flush();
    const raw = s.expo.calls[0]!.raw;
    for (const leak of ['Lan', '0912', '345 678', 'áo len', 'conv-chi-lan', 'care:draft', 'nháp', item.detail!]) expect(raw).not.toContain(leak);
    expect(Object.keys(s.expo.calls[0]!.messages[0].data).sort()).toEqual(['count', 'ref']);
    expect(s.expo.calls[0]!.messages[0].data.ref).toMatch(/^[A-Za-z0-9_-]{16}$/);
    expect(JSON.stringify(buildPushMessage(TOKEN_A, 'r', 2))).toBe(JSON.stringify({ to: TOKEN_A, title: 'Có việc cần bạn', body: '2 việc mới. Mở app để xem.', data: { ref: 'r', count: 2 }, sound: 'default', priority: 'high' }));
  });

  it('does not push the same item twice within ten minutes (care re-raises its items on restart)', async () => {
    const s = setup();
    s.phone('iPhone', TOKEN_A);
    s.push.notify('k1');
    s.advance(PUSH_WINDOW_MS * 2);
    s.push.notify('k1');
    await s.push.flush();
    expect(s.expo.calls).toHaveLength(1);
    s.advance(11 * 60_000);
    s.push.notify('k1');
    await s.push.flush();
    expect(s.expo.calls).toHaveLength(2);
  });

  it('respects each phone\'s quiet hours in its own time zone', async () => {
    const s = setup();
    const a = s.phone('Đang ngủ', TOKEN_A);
    s.phone('Thức', TOKEN_B);
    // T0 is 09:00 UTC = 16:00 in Vietnam (UTC+7); quiet 15:00–17:00 there
    s.push.setPrefs(a.id, { quietHours: { start: '15:00', end: '17:00' }, utcOffsetMinutes: 420 });
    s.push.notify('k1');
    await s.push.flush();
    expect(s.expo.calls[0]!.messages.map((m) => m.to)).toEqual([TOKEN_B]);
    expect(inQuietHours({ quietHours: { start: '22:00', end: '07:00' }, utcOffsetMinutes: 420 }, Date.UTC(2026, 10, 27, 16, 30))).toBe(true); // 23:30 local
    expect(inQuietHours({ quietHours: { start: '22:00', end: '07:00' }, utcOffsetMinutes: 420 }, Date.UTC(2026, 10, 27, 1, 0))).toBe(false); // 08:00 local
  });

  it('a token Expo reports as DeviceNotRegistered is removed from devices; others stay', async () => {
    const s = setup({ answer: (m) => ({ data: m.map((x) => (x.to === TOKEN_A ? { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } } : { status: 'ok', id: 't' })) }) });
    const a = s.phone('Đã gỡ app', TOKEN_A);
    const b = s.phone('Còn app', TOKEN_B);
    s.push.notify('k1');
    await s.push.flush();
    expect(s.devices.get(a.id)!.pushToken).toBeNull();
    expect(s.devices.get(b.id)!.pushToken).toBe(TOKEN_B);
  });

  it('sends the Expo access token only when one is configured', async () => {
    const s = setup({ accessToken: 'expo-secret' });
    s.phone('iPhone', TOKEN_A);
    s.push.notify('k1');
    await s.push.flush();
    expect(s.expo.calls[0]!.headers.authorization).toBe('Bearer expo-secret');
    const t = setup();
    t.phone('iPhone', TOKEN_A);
    t.push.notify('k1');
    await t.push.flush();
    expect(t.expo.calls[0]!.headers.authorization).toBeUndefined();
  });

  it('an unreachable push service does not throw', async () => {
    const s = setup();
    s.phone('iPhone', TOKEN_A);
    const failing = createPushNotifier({ db: s.db, devices: s.devices, enabled: () => true, fetchImpl: async () => { throw new TypeError('fetch failed'); } });
    failing.notify('k1');
    await expect(failing.flush()).resolves.toBeUndefined();
    failing.stop();
  });

  it('a revoked phone gets nothing', async () => {
    const s = setup();
    const a = s.phone('iPhone', TOKEN_A);
    s.devices.revoke(a.id);
    s.push.notify('k1');
    await s.push.flush();
    expect(s.expo.calls).toHaveLength(0);
  });
});

describe('push routes on the gateway', () => {
  function gateway() {
    const s = setup();
    const items: AttentionItem[] = [
      { key: 'module:care:care:draft:c42', kind: 'module', title: 'Có nháp trả lời khách đang chờ duyệt', link: '/m/care/inbox/c42', severity: 'info', createdAt: '2026-11-27T09:00:00.000Z' },
      { key: 'task:7', kind: 'review', title: 'Cần duyệt: bài đăng', link: '/tasks/7', severity: 'info', createdAt: '2026-11-27T09:00:00.000Z' },
    ];
    const { app } = createMobileApp({
      devices: s.devices,
      attention: fakeAttention(items),
      identity: () => ({ machineId: MACHINE_ID, machineLabel: 'Máy', cloudUserId: USER_ID }),
      verifyTicket: async () => { throw new Error('unused'); },
      push: s.push,
      now: () => s.clock.now,
    });
    const { token, device } = s.devices.pair({ jti: 'jx', label: 'iPhone', scopes: ['read'], cloudUserId: USER_ID });
    const call = async (method: string, url: string, json?: unknown) => {
      const res = await app.request(`http://127.0.0.1:4382${url}`, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: json === undefined ? undefined : JSON.stringify(json) });
      return { status: res.status, json: (await res.json()) as any };
    };
    return { ...s, call, device, items };
  }

  it('PUT /mobile/push-token stores a valid Expo token and quiet hours (read scope is enough); junk is refused; null turns it off', async () => {
    const g = gateway();
    expect((await g.call('PUT', '/mobile/push-token', { token: 'not-a-token' })).status).toBe(400);
    expect((await g.call('PUT', '/mobile/push-token', { token: TOKEN_A, quietHours: { start: '25:00', end: '07:00' } })).status).toBe(400);
    expect((await g.call('PUT', '/mobile/push-token', { token: TOKEN_A, quietHours: { start: '22:00', end: '07:00' }, utcOffsetMinutes: 420 })).status).toBe(200);
    expect(g.devices.get(g.device.id)!.pushToken).toBe(TOKEN_A);
    expect(g.push.getPrefs(g.device.id)).toEqual({ quietHours: { start: '22:00', end: '07:00' }, utcOffsetMinutes: 420 });
    expect((await g.call('PUT', '/mobile/push-token', { token: null })).status).toBe(200);
    expect(g.devices.get(g.device.id)!.pushToken).toBeNull();
    expect(g.push.getPrefs(g.device.id).quietHours).toEqual({ start: '22:00', end: '07:00' }); // kept when not sent
  });

  it('GET /mobile/push/:ref turns the opaque ref into the screen to open', async () => {
    const g = gateway();
    await g.call('PUT', '/mobile/push-token', { token: TOKEN_A });
    g.push.notify('module:care:care:draft:c42');
    await g.push.flush();
    const ref = g.expo.calls[0]!.messages[0].data.ref as string;
    expect((await g.call('GET', `/mobile/push/${ref}`)).json).toEqual({ target: { type: 'conversation', conversationId: 'c42' }, count: 1 });
    g.advance(PUSH_WINDOW_MS + 1);
    g.push.notify('task:7');
    await g.push.flush();
    expect((await g.call('GET', `/mobile/push/${g.expo.calls[1]!.messages[0].data.ref}`)).json.target).toEqual({ type: 'attention' });
    expect((await g.call('GET', '/mobile/push/unknownref123')).status).toBe(404);
  });

  it('attention items say where they lead', async () => {
    const g = gateway();
    const list = await g.call('GET', '/mobile/attention');
    expect(list.json.items.map((a: any) => a.target)).toEqual([{ type: 'conversation', conversationId: 'c42' }, { type: 'attention' }]);
  });
});
