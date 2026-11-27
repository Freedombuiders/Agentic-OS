// Switching the phone feature on and off against a fake cloud and a fake cloudflared, then pairing a phone the way the
// owner's manual end-to-end test does (ticket → /mobile/pair → /mobile/attention), over real HTTP on 127.0.0.1.
import fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { testLog } from '../shared/test-kit.js';
import { createMobileService, MobileSetupError, type MobileService } from './service.js';
import { banner, fakeAttention, fakeCloud, fakeCloudflared, memDb, testCipher, ticketSigner, USER_ID } from './test-mobile.js';

const services: MobileService[] = [];
afterEach(async () => {
  await Promise.all(services.splice(0).map((s) => s.stop()));
});

const until = async (cond: () => boolean, ms = 5000) => {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 20));
  }
};

function setup(opts: { signedIn?: boolean } = {}) {
  const db = memDb();
  const signer = ticketSigner();
  const cloud = fakeCloud({ jwks: [signer.jwk] });
  const fake = fakeCloudflared(`log(${JSON.stringify(banner('https://home-shop-42.trycloudflare.com'))}); setInterval(() => {}, 1000);`);
  const attention = fakeAttention([{ key: 'task:1', kind: 'review', title: 'Cần duyệt: bài mới', severity: 'info', createdAt: '2026-11-27T08:00:00.000Z' }]);
  const audit: { action: string }[] = [];
  const svc = createMobileService({
    db, cipher: testCipher(), log: testLog, attention, audit: { log: (e) => audit.push(e) },
    cloudCredentials: () => (opts.signedIn === false ? null : cloud.credentials()),
    port: 0,
    cloudflaredPath: fake.bin,
    fetchImpl: cloud.fetchImpl,
  });
  services.push(svc);
  return { db, signer, cloud, fake, svc, attention, audit };
}

describe('phone feature', () => {
  it('is off by default: nothing listens, nothing runs', () => {
    const { svc } = setup();
    expect(svc.status()).toMatchObject({ enabled: false, gateway: { listening: false }, tunnel: { state: 'off' }, devices: 0 });
  });

  it('cannot be switched on before the machine is signed in to the cloud', async () => {
    const { svc } = setup({ signedIn: false });
    await expect(svc.enable()).rejects.toBeInstanceOf(MobileSetupError);
    expect(svc.status().enabled).toBe(false);
  });

  it('switching on registers the machine key, opens 127.0.0.1, starts the tunnel and reports the address signed', async () => {
    const { svc, cloud, db, audit } = setup();
    const st = await svc.enable('Máy ở tiệm');
    expect(st.enabled).toBe(true);
    expect(st.gateway).toMatchObject({ listening: true, host: '127.0.0.1' });
    const register = cloud.calls.find((c) => c.method === 'POST' && c.path === '/machines')!;
    expect(register.body.label).toBe('Máy ở tiệm');
    expect(Buffer.from(register.body.publicKey, 'base64')).toHaveLength(32);
    await until(() => cloud.state.tunnelUrl === 'https://home-shop-42.trycloudflare.com');
    expect(svc.status().cloud.lastReport).toMatchObject({ ok: true });
    expect(svc.status().cloud).toMatchObject({ account: 'lan@example.com', machineId: 'mac_test' });
    // the private key is stored encrypted, never in clear
    const kv = JSON.stringify(db.prepare("SELECT value FROM kv WHERE key = 'mobile.state'").get());
    expect(kv).not.toContain('PRIVATE KEY');
    expect(kv).toContain('v1:');
    expect(audit.map((a) => a.action)).toContain('mobile.enabled');
  });

  it('end to end: a phone pairs with a ticket over HTTP, reads /mobile/attention, and is cut off when revoked', async () => {
    const { svc, signer, attention } = setup();
    const st = await svc.enable();
    const base = `http://127.0.0.1:${st.gateway.port}`;
    const ticket = signer.sign({ sub: USER_ID, aud: 'mac_test' }, { now: Date.now() });
    const paired = await fetch(`${base}/mobile/pair`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticket, label: 'iPhone của Lan' }) });
    expect(paired.status).toBe(200);
    const { token, device } = (await paired.json()) as { token: string; device: { id: string } };
    expect(attention.raised.map((r) => r.key)).toEqual([`mobile:paired:${device.id}`]);
    const att = await fetch(`${base}/mobile/attention`, { headers: { authorization: `Bearer ${token}` } });
    expect(att.status).toBe(200);
    expect(((await att.json()) as { items: { title: string }[] }).items[0]!.title).toBe('Cần duyệt: bài mới');
    expect(svc.listDevices()).toHaveLength(1);
    expect(svc.revokeDevice(device.id)).toBe(true);
    expect((await fetch(`${base}/mobile/attention`, { headers: { authorization: `Bearer ${token}` } })).status).toBe(401);
  });

  it('switching off stops the tunnel, closes the port and tells the cloud there is no address', async () => {
    const { svc, cloud } = setup();
    const st = await svc.enable();
    await until(() => cloud.state.tunnelUrl !== null);
    const off = await svc.disable();
    expect(off).toMatchObject({ enabled: false, gateway: { listening: false }, tunnel: { state: 'off' } });
    expect(cloud.state.tunnelUrl).toBeNull();
    await expect(fetch(`http://127.0.0.1:${st.gateway.port}/mobile/me`)).rejects.toThrow();
  });

  it('comes back on at start when it was left on, and stays off when it was off', async () => {
    const a = setup();
    await a.svc.startIfEnabled();
    expect(a.svc.status().gateway.listening).toBe(false);
    await a.svc.enable();
    await a.svc.stop();
    expect(a.svc.status()).toMatchObject({ enabled: true, gateway: { listening: false } });
    await a.svc.startIfEnabled();
    expect(a.svc.status().gateway.listening).toBe(true);
  });

  it('signing the machine in to another cloud account revokes the phones of the old one', async () => {
    const { svc, cloud, signer } = setup();
    const st = await svc.enable();
    const ticket = signer.sign({}, { now: Date.now() });
    const res = await fetch(`http://127.0.0.1:${st.gateway.port}/mobile/pair`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticket, label: 'x' }) });
    expect(res.status).toBe(200);
    expect(svc.devices.countActive()).toBe(1);
    cloud.state.userId = 'usr_other';
    await svc.enable();
    expect(svc.devices.countActive()).toBe(0);
  });

  it('without cloudflared: the port opens, the tunnel says how to install it; switching on again after installing starts it', async () => {
    const { svc, cloud, fake } = setup();
    fs.renameSync(fake.bin, `${fake.bin}.off`);
    await svc.enable();
    await until(() => svc.status().tunnel.state === 'missing');
    expect(svc.status().tunnel.error).toMatch(/cloudflared/);
    expect(svc.status().gateway.listening).toBe(true);
    expect(cloud.state.tunnelUrl).toBeNull();
    fs.renameSync(`${fake.bin}.off`, fake.bin);
    await svc.enable();
    await until(() => cloud.state.tunnelUrl === 'https://home-shop-42.trycloudflare.com');
    expect(svc.status().tunnel.state).toBe('running');
  });

  it('a cloud refusing /me leaves the feature off with a clear message', async () => {
    const { svc, cloud } = setup();
    cloud.state.meStatus = 401;
    await expect(svc.enable()).rejects.toThrow(/đăng nhập cloud/i);
    expect(svc.status().enabled).toBe(false);
  });
});
