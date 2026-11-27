// Settings › Điện thoại over the core API: owner only, an explicit confirmation to switch on, device management.
import { afterEach, describe, expect, it } from 'vitest';
import type { AppDeps } from '../../core/deps.js';
import { integrationServiceFor } from '../../integrations/mount.js';
import { createTestHarness } from '../../modules/test-deps.js';
import { banner, fakeCloud, fakeCloudflared, ticketSigner } from '../../mobile/test-mobile.js';
import { createApiServer } from '../server.js';
import { mobileServiceFor } from './mobile.js';

const TOKEN = 'owner-token';
const started: AppDeps[] = [];
afterEach(async () => {
  await Promise.all(started.splice(0).map((d) => mobileServiceFor(d).stop()));
});

function setup(opts: { signedIn?: boolean; pushFetchImpl?: (url: string, init?: RequestInit) => Promise<Response> } = {}) {
  const th = createTestHarness({ modulesDir: '/nonexistent', env: { AIOS_TOKEN: TOKEN } });
  const deps = { ...th.deps, modules: { mount() {} } } as unknown as AppDeps;
  const signer = ticketSigner();
  const cloud = fakeCloud({ jwks: [signer.jwk] });
  const fake = fakeCloudflared(`log(${JSON.stringify(banner('https://shop.trycloudflare.com'))}); setInterval(() => {}, 1000);`);
  if (opts.signedIn !== false) {
    integrationServiceFor(deps).oauthStore.save('agenticos-cloud', { cloud_url: cloud.base, session_token: 'machine-session' }, { ok: true, detail: 'ok', accountLabel: 'lan@example.com' });
  }
  mobileServiceFor(deps, { fetchImpl: cloud.fetchImpl, port: 0, cloudflaredPath: fake.bin, pushFetchImpl: opts.pushFetchImpl });
  started.push(deps);
  const app = createApiServer(deps).app;
  const req = async (method: string, url: string, body?: unknown, auth = true) => {
    const res = await app.request(url, {
      method,
      headers: { 'content-type': 'application/json', ...(auth ? { authorization: `Bearer ${TOKEN}` } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    return { status: res.status, json: (await res.json()) as any };
  };
  return { deps, req, signer, cloud };
}

describe('/api/mobile', () => {
  it('status says off by default', async () => {
    const { req } = setup();
    const r = await req('GET', '/api/mobile/status');
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ enabled: false, gateway: { listening: false, host: '127.0.0.1' }, tunnel: { state: 'off' }, devices: 0 });
  });

  it('switching on needs the owner and an explicit confirmation', async () => {
    const { req } = setup();
    expect((await req('POST', '/api/mobile/enable', { confirm: true }, false)).status).toBe(401);
    const unconfirmed = await req('POST', '/api/mobile/enable', {});
    expect(unconfirmed.status).toBe(400);
    const on = await req('POST', '/api/mobile/enable', { confirm: true, label: 'Máy ở tiệm' });
    expect(on.status).toBe(200);
    expect(on.json).toMatchObject({ enabled: true, gateway: { listening: true }, cloud: { machineLabel: 'Máy ở tiệm' } });
    const off = await req('POST', '/api/mobile/disable');
    expect(off.json).toMatchObject({ enabled: false, gateway: { listening: false } });
  });

  it('says to sign in to the cloud first', async () => {
    const { req } = setup({ signedIn: false });
    const r = await req('POST', '/api/mobile/enable', { confirm: true });
    expect(r.status).toBe(412);
    expect(r.json.error.code).toBe('requirements_missing');
  });

  it('lists, narrows and revokes paired phones; owner only', async () => {
    const { req, signer } = setup();
    const on = await req('POST', '/api/mobile/enable', { confirm: true });
    const res = await fetch(`http://127.0.0.1:${on.json.gateway.port}/mobile/pair`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticket: signer.sign({}, { now: Date.now() }), label: 'iPhone' }),
    });
    const { token } = (await res.json()) as { token: string };
    const list = await req('GET', '/api/mobile/devices');
    expect(list.json.items).toHaveLength(1);
    const id = list.json.items[0].id as string;
    expect(JSON.stringify(list.json)).not.toContain(token);

    expect((await req('PATCH', `/api/mobile/devices/${id}`, { scopes: ['read'] }, false)).status).toBe(401);
    expect((await req('PATCH', `/api/mobile/devices/${id}`, { scopes: ['read'] })).status).toBe(200);
    expect((await req('GET', '/api/mobile/devices')).json.items[0].scopes).toEqual(['read']);

    expect((await req('DELETE', `/api/mobile/devices/${id}`, undefined, false)).status).toBe(401);
    expect((await req('DELETE', `/api/mobile/devices/${id}`)).status).toBe(200);
    expect((await req('DELETE', `/api/mobile/devices/${id}`)).status).toBe(404);
    expect((await req('GET', '/api/mobile/devices')).json.items[0].revokedAt).toBeTruthy();
    expect((await fetch(`http://127.0.0.1:${on.json.gateway.port}/mobile/me`, { headers: { authorization: `Bearer ${token}` } })).status).toBe(401);
  });

  it('T25: a new "Cần bạn" item on the bus wakes a paired phone through the (fake) Expo push service, with no item text', async () => {
    const sent: string[] = [];
    const pushFetchImpl = async (url: string, init: RequestInit = {}) => {
      sent.push(`${url} ${String(init.body)}`);
      return new Response(JSON.stringify({ data: [{ status: 'ok', id: 't' }] }), { status: 200 });
    };
    const { req, signer, deps } = setup({ pushFetchImpl });
    const raise = () => deps.bus.emit({ type: 'attention', item: { key: 'module:care:care:draft:c9', kind: 'module', title: 'Chị Hoa: nháp chờ duyệt', severity: 'info', createdAt: new Date().toISOString() } });

    raise(); // feature off, nobody paired: nothing
    const on = await req('POST', '/api/mobile/enable', { confirm: true });
    const gw = `http://127.0.0.1:${on.json.gateway.port}`;
    const paired = await fetch(`${gw}/mobile/pair`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticket: signer.sign({}, { now: Date.now() }), label: 'iPhone' }),
    });
    const { token } = (await paired.json()) as { token: string };
    raise(); // paired, but no push token yet: nothing
    const reg = await fetch(`${gw}/mobile/push-token`, {
      method: 'PUT', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ token: 'ExponentPushToken[abcdefghijklmnop]' }),
    });
    expect(reg.status).toBe(200);
    raise();
    await mobileServiceFor(deps).push.flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('https://exp.host/--/api/v2/push/send');
    expect(sent[0]).toContain('Có việc cần bạn');
    expect(sent[0]).not.toContain('Hoa');
    expect(sent[0]).not.toContain('care:draft');
  });
});
