// The mobile gateway in memory: pairing with a cloud ticket, device tokens, scopes, revocation, rate limits, and that
// none of the core API is reachable through it.
import { describe, expect, it } from 'vitest';
import type { AppDeps } from '../core/deps.js';
import type { AttentionItem } from '../core/types.js';
import { createTestHarness } from '../modules/test-deps.js';
import { createApiServer } from '../api/server.js';
import { createDeviceStore, hashDeviceToken } from './devices.js';
import { createMobileApp, listenMobileGateway, type MobileAppOptions } from './server.js';
import { MACHINE_ID, T0, USER_ID, fakeAttention, memDb, ticketSigner } from './test-mobile.js';
import { verifyPairTicket, type Jwk } from './tickets.js';

const ITEMS: AttentionItem[] = [
  { key: 'task:12', kind: 'review', title: 'Cần duyệt: bài đăng thứ Sáu', taskId: 12, link: '/tasks/12', severity: 'info', createdAt: '2026-11-27T08:00:00.000Z' },
  { key: 'module:care:draft:4', kind: 'module', title: 'Nháp trả lời chị Hoa', detail: 'Chờ duyệt', moduleId: 'care', severity: 'warn', createdAt: '2026-11-27T07:00:00.000Z' },
];

function setup(over: Partial<MobileAppOptions> & { identity?: MobileAppOptions['identity'] } = {}) {
  const db = memDb();
  const clock = { now: T0 };
  const signer = ticketSigner();
  const keys = new Map<string, Jwk>([[signer.kid, signer.jwk]]);
  const devices = createDeviceStore({ db, now: () => clock.now });
  const attention = fakeAttention(ITEMS);
  const ident = { machineId: MACHINE_ID, machineLabel: 'Máy ở tiệm', cloudUserId: USER_ID };
  let current: typeof ident | null = ident;
  const paired: string[] = [];
  const { app, routes } = createMobileApp({
    devices,
    attention,
    identity: () => current,
    verifyTicket: (t) => verifyPairTicket(t, { machineId: MACHINE_ID, cloudUserId: current?.cloudUserId ?? '', keyFor: async (k) => keys.get(k), now: () => clock.now }),
    onPaired: (d) => paired.push(d.id),
    now: () => clock.now,
    // a route that needs `approve`, the way T25 will add them
    extraRoutes: (r) => r.post('/mobile/test/approve', 'approve', (c) => c.json({ ok: true, device: c.var.device.id })),
    ...over,
  });
  const call = (method: string, path: string, opts: { token?: string; json?: unknown; headers?: Record<string, string> } = {}) =>
    app.request(`http://127.0.0.1:4382${path}`, {
      method,
      headers: { ...(opts.json !== undefined ? { 'content-type': 'application/json' } : {}), ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}), ...opts.headers },
      body: opts.json === undefined ? undefined : JSON.stringify(opts.json),
    });
  const pair = async (body: Record<string, unknown> = {}) => {
    const res = await call('POST', '/mobile/pair', { json: { ticket: signer.sign({}, { now: clock.now }), label: 'iPhone của Lan', ...body } });
    return { res, json: (await res.json()) as any };
  };
  return { db, clock, signer, devices, attention, app, routes, call, pair, paired, setIdentity: (v: typeof ident | null) => { current = v; } };
}

describe('POST /mobile/pair', () => {
  it('trades a valid ticket for a device token, stored only as a hash', async () => {
    const s = setup();
    const { res, json } = await s.pair();
    expect(res.status).toBe(200);
    expect(json.token).toMatch(/^aiosd_[A-Za-z0-9_-]{43}$/);
    expect(json.device).toMatchObject({ label: 'iPhone của Lan', scopes: ['read', 'approve', 'reply'] });
    expect(json.machine).toEqual({ id: MACHINE_ID, label: 'Máy ở tiệm' });
    const row = s.db.prepare('SELECT * FROM devices').get() as Record<string, unknown>;
    expect(row.token_hash).toBe(hashDeviceToken(json.token));
    expect(JSON.stringify(s.db.prepare('SELECT * FROM devices').all())).not.toContain(json.token);
    expect(s.paired).toEqual([json.device.id]);
  });

  it('a ticket works once: the second use is refused', async () => {
    const s = setup();
    const ticket = s.signer.sign({}, { now: s.clock.now });
    expect((await s.call('POST', '/mobile/pair', { json: { ticket, label: 'a' } })).status).toBe(200);
    const again = await s.call('POST', '/mobile/pair', { json: { ticket, label: 'b' } });
    expect(again.status).toBe(401);
    expect(((await again.json()) as any).error.reason).toBe('used');
    expect(s.devices.list()).toHaveLength(1);
  });

  it('refuses a badly signed, expired, wrong-machine or wrong-account ticket, and creates no device', async () => {
    const s = setup();
    const other = ticketSigner('p2026'); // same kid, different key
    const cases: [string, string][] = [
      [other.sign({}, { now: s.clock.now }), 'bad_signature'],
      [s.signer.sign({ exp: Math.floor(s.clock.now / 1000) - 120 }, { now: s.clock.now - 5 * 60_000 }), 'expired'],
      [s.signer.sign({ aud: 'mac_other' }, { now: s.clock.now }), 'wrong_machine'],
      [s.signer.sign({ sub: 'usr_other' }, { now: s.clock.now }), 'wrong_user'],
    ];
    for (const [ticket, reason] of cases) {
      const res = await s.call('POST', '/mobile/pair', { json: { ticket, label: 'x' } });
      expect(res.status).toBe(401);
      expect(((await res.json()) as any).error).toMatchObject({ code: 'invalid_ticket', reason });
    }
    expect(s.devices.list()).toHaveLength(0);
  });

  it('grants only the scopes asked for', async () => {
    const s = setup();
    const { json } = await s.pair({ scopes: ['read'] });
    expect(json.device.scopes).toEqual(['read']);
    expect((await s.call('POST', '/mobile/pair', { json: { ticket: s.signer.sign(), label: 'x', scopes: ['admin'] } })).status).toBe(400);
  });

  it('is closed while the phone feature is off, and rate limited', async () => {
    const s = setup({ limits: { pairPerMin: 3 } });
    s.setIdentity(null);
    expect((await s.pair()).res.status).toBe(503);
    s.setIdentity({ machineId: MACHINE_ID, machineLabel: 'x', cloudUserId: USER_ID });
    expect((await s.pair()).res.status).toBe(200);
    expect((await s.pair()).res.status).toBe(200);
    const limited = await s.pair();
    expect(limited.res.status).toBe(429);
    expect(limited.res.headers.get('retry-after')).toBeTruthy();
  });

  it('caps the number of phones', async () => {
    const s = setup({ limits: { pairPerMin: 100 } });
    for (let i = 0; i < 10; i++) expect((await s.pair()).res.status).toBe(200);
    const full = await s.pair();
    expect(full.res.status).toBe(409);
    expect(full.json.error.code).toBe('too_many_devices');
  });
});

describe('device token, scopes and limits', () => {
  it('GET /mobile/me and /mobile/attention with a device token', async () => {
    const s = setup();
    const { json } = await s.pair();
    const me = await s.call('GET', '/mobile/me', { token: json.token });
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ device: { id: json.device.id, label: 'iPhone của Lan' }, machine: { id: MACHINE_ID } });
    const att = await s.call('GET', '/mobile/attention', { token: json.token });
    expect(att.status).toBe(200);
    expect(att.headers.get('cache-control')).toBe('no-store');
    const body = (await att.json()) as any;
    expect(body.items).toHaveLength(2);
    expect(body.items[0]).toEqual({ key: 'task:12', kind: 'review', title: 'Cần duyệt: bài đăng thứ Sáu', detail: null, severity: 'info', taskId: 12, moduleId: null, createdAt: '2026-11-27T08:00:00.000Z', target: { type: 'attention' } });
  });

  it('no token, a wrong token, or a revoked token: 401 at once', async () => {
    const s = setup();
    const { json } = await s.pair();
    expect((await s.call('GET', '/mobile/me')).status).toBe(401);
    expect((await s.call('GET', '/mobile/me', { token: 'aiosd_wrong' })).status).toBe(401);
    expect((await s.call('GET', '/mobile/me', { token: json.token })).status).toBe(200);
    expect(s.devices.revoke(json.device.id)).toBe(true);
    expect((await s.call('GET', '/mobile/me', { token: json.token })).status).toBe(401);
    expect((await s.call('GET', '/mobile/attention', { token: json.token })).status).toBe(401);
  });

  it('DELETE /mobile/me: a phone unpairs itself and its token stops working', async () => {
    const s = setup();
    const a = (await s.pair()).json;
    const b = (await s.pair()).json;
    expect((await s.call('DELETE', '/mobile/me', { token: a.token })).status).toBe(200);
    expect((await s.call('GET', '/mobile/me', { token: a.token })).status).toBe(401);
    expect((await s.call('GET', '/mobile/me', { token: b.token })).status).toBe(200);
  });

  it('a device with only `read` gets 403 on a route that needs `approve`', async () => {
    const s = setup();
    const reader = (await s.pair({ scopes: ['read'] })).json;
    const res = await s.call('POST', '/mobile/test/approve', { token: reader.token, json: {} });
    expect(res.status).toBe(403);
    expect(((await res.json()) as any).error).toMatchObject({ code: 'forbidden', scope: 'approve' });
    expect((await s.call('GET', '/mobile/attention', { token: reader.token })).status).toBe(200);
    const full = (await s.pair()).json;
    expect((await s.call('POST', '/mobile/test/approve', { token: full.token, json: {} })).status).toBe(200);
    // narrowing the scopes takes effect on the next call
    s.devices.setScopes(full.device.id, ['read']);
    expect((await s.call('POST', '/mobile/test/approve', { token: full.token, json: {} })).status).toBe(403);
  });

  it('a phone paired by another cloud account stops working when the machine signs in as someone else', async () => {
    const s = setup();
    const { json } = await s.pair();
    s.setIdentity({ machineId: MACHINE_ID, machineLabel: 'x', cloudUserId: 'usr_someone_else' });
    expect((await s.call('GET', '/mobile/me', { token: json.token })).status).toBe(401);
  });

  it('limits requests per device', async () => {
    const s = setup({ limits: { perDevicePerMin: 5 } });
    const a = (await s.pair()).json;
    const b = (await s.pair()).json;
    for (let i = 0; i < 5; i++) expect((await s.call('GET', '/mobile/me', { token: a.token })).status).toBe(200);
    const limited = await s.call('GET', '/mobile/me', { token: a.token });
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBeTruthy();
    expect((await s.call('GET', '/mobile/me', { token: b.token })).status).toBe(200);
    s.clock.now += 61_000;
    expect((await s.call('GET', '/mobile/me', { token: a.token })).status).toBe(200);
  });

  it('limits guessing: many bad tokens in a minute get 429', async () => {
    const s = setup({ limits: { badTokensPerMin: 3 } });
    for (let i = 0; i < 3; i++) expect((await s.call('GET', '/mobile/me', { token: `aiosd_guess${i}` })).status).toBe(401);
    expect((await s.call('GET', '/mobile/me', { token: 'aiosd_guess9' })).status).toBe(429);
  });

  it('refuses a large body', async () => {
    const s = setup();
    const res = await s.call('POST', '/mobile/pair', { json: { ticket: 'x'.repeat(40_000), label: 'x' } });
    expect(res.status).toBe(413);
  });
});

describe('only /mobile/* is reachable through the gateway', () => {
  const SENSITIVE: [string, string][] = [
    ['GET', '/api/settings'],
    ['PUT', '/api/settings'],
    ['GET', '/api/events'],
    ['GET', '/api/attention'],
    ['POST', '/api/agents'],
    ['PATCH', '/api/agents/sales'],
    ['POST', '/api/tasks'],
    ['POST', '/api/tasks/1/approve'],
    ['POST', '/api/owner/pair'],
    ['POST', '/api/owner/pair-link'],
    ['GET', '/api/owner/pair?code=AAAA-BBBB-CCCC'],
    ['POST', '/api/integrations/call'],
    ['PUT', '/api/integrations/agenticos-cloud'],
    ['GET', '/api/brain/file?path=x'],
    ['PUT', '/api/brain/file'],
    ['POST', '/api/packs/x/install'],
    ['POST', '/api/m/care/drafts/1/approve'],
    ['POST', '/api/m/care/conversations/1/replies'],
    ['POST', '/api/m/zalo/threads/1/send'],
    ['POST', '/api/m/marketing/content/1/publish-now'],
    ['POST', '/api/m/ads/campaigns/1/pause'],
    ['POST', '/api/mobile/enable'],
    ['DELETE', '/api/mobile/devices/dev_1'],
    ['GET', '/api/cloud/callback?code=x&state=y'],
    ['GET', '/'],
    ['GET', '/index.html'],
    ['GET', '/mobile/../api/settings'],
    ['GET', '/mobile/%2e%2e/api/settings'],
    ['GET', '//api/settings'],
  ];

  it('every sensitive core route answers 404 from the gateway, with or without a valid device token', async () => {
    const s = setup();
    const { json } = await s.pair();
    for (const [method, path] of SENSITIVE) {
      for (const token of [undefined, json.token]) {
        const res = await s.call(method, path, { token, json: method === 'GET' ? undefined : {} });
        expect([404, 401], `${method} ${path}`).toContain(res.status);
        if (res.status === 401) expect(path.startsWith('/mobile/'), `${method} ${path} must not reach a core route`).toBe(true);
      }
    }
  });

  it('the gateway route table holds only /mobile/ routes, each with a scope', () => {
    const s = setup();
    for (const r of s.app.routes) expect(r.path === '/*' || r.path.startsWith('/mobile/'), r.path).toBe(true);
    expect(s.routes.map((r) => `${r.method} ${r.path} ${r.scope}`)).toEqual([
      'POST /mobile/pair pairing',
      'GET /mobile/me read',
      'DELETE /mobile/me read',
      'GET /mobile/attention read',
      // T25: each phone action names the scope it needs (read for lists, approve for drafts and settings, reply for typing)
      'POST /mobile/attention/:key/resolve approve',
      'GET /mobile/inbox read',
      'GET /mobile/inbox/:id read',
      'GET /mobile/inbox/:id/messages read',
      'GET /mobile/inbox/:id/draft read',
      'POST /mobile/drafts/:id/approve approve',
      'POST /mobile/drafts/:id/discard approve',
      'POST /mobile/inbox/:id/send reply',
      'PUT /mobile/inbox/:id/mode approve',
      'PUT /mobile/push-token read',
      'GET /mobile/push/:ref read',
      'POST /mobile/test/approve approve',
    ]);
  });

  it('no route of the real core API (every module mounted in the test harness) answers on the gateway', async () => {
    const th = createTestHarness({ modulesDir: '/nonexistent' });
    const deps = { ...th.deps, modules: { mount() {} } } as unknown as AppDeps;
    const core = createApiServer(deps).app;
    const s = setup();
    const paths = [...new Set(core.routes.map((r) => `${r.method} ${r.path.replace(/:[^/]+/g, 'x').replace(/\*$/, 'y')}`))];
    expect(paths.length).toBeGreaterThan(50);
    for (const entry of paths) {
      const [method, path] = entry.split(' ') as [string, string];
      if (method === 'ALL' || path === '/y' || path === '/api/y') continue;
      const res = await s.call(method, path, { json: method === 'GET' || method === 'HEAD' ? undefined : {} });
      expect(res.status, entry).toBe(404);
    }
  });

  it('listens on 127.0.0.1 only; over HTTP /api/* is 404 and /mobile/me needs a token', async () => {
    const s = setup();
    const l = await listenMobileGateway(s.app, 0);
    try {
      expect(l.host).toBe('127.0.0.1');
      const base = `http://127.0.0.1:${l.port}`;
      expect((await fetch(`${base}/api/settings`)).status).toBe(404);
      expect((await fetch(`${base}/api/agents`, { method: 'POST', body: '{}' })).status).toBe(404);
      expect((await fetch(`${base}/mobile/me`)).status).toBe(401);
    } finally {
      await l.close();
    }
  });
});
