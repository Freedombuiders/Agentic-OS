import { createLocalJWKSet, decodeProtectedHeader, exportJWK, generateKeyPair, jwtVerify } from 'jose';
import { describe, expect, it } from 'vitest';
import type { ApiMachine, MachineListResponse, PairTicketResponse } from '../../../packages/api-types/src/index';
import { errorCode, harness, type TestHarness } from '../../test/helpers';
import { tunnelSigningMessage } from '../keys/machine-signature';
import { PAIR_TICKET_ISSUER, PAIR_TICKET_TYP } from '../keys/pair-tickets';
import { toBase64Url } from '../lib/encoding';

const b64 = (u: Uint8Array) => toBase64Url(u).replace(/-/g, '+').replace(/_/g, '/');

async function pairKey(kid = 'p2026') {
  const pair = await generateKeyPair('ES256', { extractable: true });
  return { kid, jwk: { ...(await exportJWK(pair.privateKey)), kid } };
}

/** The machine's own Ed25519 key, as src/mobile/ generates it. */
async function machineKey() {
  const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']) as CryptoKeyPair;
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer);
  return {
    publicKey: b64(raw),
    async sign(machineId: string, tunnelUrl: string | null, ts: number) {
      return b64(new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, pair.privateKey, tunnelSigningMessage(machineId, tunnelUrl, ts))));
    },
  };
}

async function setup(opts: { signing?: boolean } = {}) {
  const key = await pairKey();
  const h = await harness({ vars: opts.signing === false ? {} : { PAIR_SIGNING_KEY: JSON.stringify(key.jwk) } });
  const machineSession = await h.login({}, 'machine');
  const phone = await h.login({}, 'mobile');
  const mk = await machineKey();
  const res = await h.call('POST', '/machines', { token: machineSession.token, json: { label: 'Máy ở tiệm', publicKey: mk.publicKey } });
  expect(res.status).toBe(201);
  const machine = await res.json() as ApiMachine;
  return { h, key, machineToken: machineSession.token, phoneToken: phone.token, userId: phone.userId, mk, machine };
}

async function report(h: TestHarness, token: string, mk: Awaited<ReturnType<typeof machineKey>>, id: string, tunnelUrl: string | null, ts = h.clock.now) {
  return h.call('PUT', `/machines/${id}/tunnel`, { token, json: { tunnelUrl, ts, signature: await mk.sign(id, tunnelUrl, ts) } });
}

describe('POST /machines', () => {
  it('only a machine session registers, with a 32-byte public key', async () => {
    const h = await harness();
    const phone = await h.login({}, 'mobile');
    const machine = await h.login({}, 'machine');
    const mk = await machineKey();
    const asPhone = await h.call('POST', '/machines', { token: phone.token, json: { label: 'x', publicKey: mk.publicKey } });
    expect(asPhone.status).toBe(403);
    const badKey = await h.call('POST', '/machines', { token: machine.token, json: { label: 'x', publicKey: b64(new Uint8Array(16)) } });
    expect(badKey.status).toBe(400);
    expect((await h.call('POST', '/machines', { json: { label: 'x', publicKey: mk.publicKey } })).status).toBe(401);
  });

  it('registering the same key again keeps the machine id and updates the label', async () => {
    const { h, machineToken, mk, machine } = await setup();
    const again = await h.call('POST', '/machines', { token: machineToken, json: { label: 'Máy mới tên', publicKey: mk.publicKey } });
    expect(again.status).toBe(200);
    expect((await again.json() as ApiMachine).id).toBe(machine.id);
    const list = await (await h.call('GET', '/machines', { token: machineToken })).json() as MachineListResponse;
    expect(list.items).toHaveLength(1);
    expect(list.items[0]!.label).toBe('Máy mới tên');
  });

  it('a machine is private to its owner', async () => {
    const { h, machine } = await setup();
    const stranger = await h.login({ sub: 'stranger', email: 's@example.com' }, 'mobile');
    expect((await (await h.call('GET', '/machines', { token: stranger.token })).json() as MachineListResponse).items).toHaveLength(0);
    expect((await h.call('GET', `/machines/${machine.id}`, { token: stranger.token })).status).toBe(404);
    expect((await h.call('DELETE', `/machines/${machine.id}`, { token: stranger.token })).status).toBe(404);
    expect((await h.call('POST', `/machines/${machine.id}/pair-ticket`, { token: stranger.token })).status).toBe(404);
  });
});

describe('PUT /machines/:id/tunnel', () => {
  it('a correctly signed report sets the address and the machine shows online', async () => {
    const { h, machineToken, phoneToken, mk, machine } = await setup();
    const res = await report(h, machineToken, mk, machine.id, 'https://abc-def.trycloudflare.com');
    expect(res.status).toBe(200);
    const got = await (await h.call('GET', `/machines/${machine.id}`, { token: phoneToken })).json() as ApiMachine;
    expect(got.tunnelUrl).toBe('https://abc-def.trycloudflare.com');
    expect(got.online).toBe(true);
    // goes offline when it stops reporting
    h.clock.now += 60 * 60_000;
    expect((await (await h.call('GET', `/machines/${machine.id}`, { token: phoneToken })).json() as ApiMachine).online).toBe(false);
  });

  it('refuses a signature from another key, or over another address', async () => {
    const { h, machineToken, mk, machine } = await setup();
    const other = await machineKey();
    const ts = h.clock.now;
    const foreign = await h.call('PUT', `/machines/${machine.id}/tunnel`, {
      token: machineToken, json: { tunnelUrl: 'https://evil.example.com', ts, signature: await other.sign(machine.id, 'https://evil.example.com', ts) },
    });
    expect(foreign.status).toBe(401);
    expect(await errorCode(foreign)).toBe('bad_signature');
    const swapped = await h.call('PUT', `/machines/${machine.id}/tunnel`, {
      token: machineToken, json: { tunnelUrl: 'https://evil.example.com', ts, signature: await mk.sign(machine.id, 'https://good.trycloudflare.com', ts) },
    });
    expect(swapped.status).toBe(401);
    const garbage = await h.call('PUT', `/machines/${machine.id}/tunnel`, { token: machineToken, json: { tunnelUrl: null, ts, signature: 'AAAA' } });
    expect(garbage.status).toBe(401);
    const row = await h.env.db.prepare('SELECT tunnel_url FROM machines WHERE id = ?').bind(machine.id).first<{ tunnel_url: string | null }>();
    expect(row!.tunnel_url).toBeNull();
    expect(h.logs.some((l) => l.includes('bad signature'))).toBe(true);
  });

  it('refuses a replayed or stale report, and a clock far off', async () => {
    const { h, machineToken, mk, machine } = await setup();
    const ts = h.clock.now;
    expect((await report(h, machineToken, mk, machine.id, 'https://one.trycloudflare.com', ts)).status).toBe(200);
    expect((await report(h, machineToken, mk, machine.id, 'https://one.trycloudflare.com', ts)).status).toBe(409);
    expect((await report(h, machineToken, mk, machine.id, 'https://old.trycloudflare.com', ts - 1000)).status).toBe(409);
    expect((await report(h, machineToken, mk, machine.id, 'https://two.trycloudflare.com', ts + 10 * 60_000)).status).toBe(400);
    expect((await report(h, machineToken, mk, machine.id, 'https://two.trycloudflare.com', ts + 1000)).status).toBe(200);
  });

  it('only https origins; null switches the phone gateway off', async () => {
    const { h, machineToken, mk, machine } = await setup();
    let ts = h.clock.now;
    for (const bad of ['http://abc.trycloudflare.com', 'https://abc.trycloudflare.com/path', 'https://u:p@abc.trycloudflare.com', 'https://abc.trycloudflare.com/?x=1', 'not a url']) {
      expect((await report(h, machineToken, mk, machine.id, bad, ++ts)).status).toBe(400);
    }
    expect((await report(h, machineToken, mk, machine.id, 'https://abc.trycloudflare.com', ++ts)).status).toBe(200);
    const off = await report(h, machineToken, mk, machine.id, null, ++ts);
    expect(off.status).toBe(200);
    expect((await off.json() as ApiMachine).tunnelUrl).toBeNull();
  });

  it('a phone session cannot report an address', async () => {
    const { h, phoneToken, mk, machine } = await setup();
    expect((await report(h, phoneToken, mk, machine.id, 'https://abc.trycloudflare.com')).status).toBe(403);
  });
});

describe('POST /machines/:id/pair-ticket', () => {
  it('gives a phone an ES256 ticket for that machine and user, valid 5 minutes, checkable with the JWKS', async () => {
    const { h, machineToken, phoneToken, userId, mk, machine } = await setup();
    await report(h, machineToken, mk, machine.id, 'https://abc.trycloudflare.com');
    const res = await h.call('POST', `/machines/${machine.id}/pair-ticket`, { token: phoneToken });
    expect(res.status).toBe(200);
    const body = await res.json() as PairTicketResponse;
    expect(body.machine.tunnelUrl).toBe('https://abc.trycloudflare.com');
    expect(Date.parse(body.expiresAt) - h.clock.now).toBe(5 * 60_000);

    const jwks = await (await h.call('GET', '/.well-known/jwks.json')).json() as { keys: Record<string, unknown>[] };
    expect(jwks.keys).toHaveLength(1);
    expect(jwks.keys[0]).toMatchObject({ kid: 'p2026', alg: 'ES256', kty: 'EC', crv: 'P-256' });
    expect(jwks.keys[0]!.d).toBeUndefined();
    const { payload, protectedHeader } = await jwtVerify(body.ticket, createLocalJWKSet(jwks as never), {
      audience: machine.id, issuer: PAIR_TICKET_ISSUER, subject: userId, currentDate: new Date(h.clock.now), typ: PAIR_TICKET_TYP,
    });
    expect(protectedHeader.alg).toBe('ES256');
    expect(typeof payload.jti).toBe('string');
    // a second ticket has its own jti
    const second = await (await h.call('POST', `/machines/${machine.id}/pair-ticket`, { token: phoneToken })).json() as PairTicketResponse;
    expect(decodeProtectedHeader(second.ticket).kid).toBe('p2026');
    expect(second.ticket).not.toBe(body.ticket);
  });

  it('only a phone session, only when the machine has a tunnel, only when the cloud has a signing key', async () => {
    const { h, machineToken, phoneToken, mk, machine } = await setup();
    const offline = await h.call('POST', `/machines/${machine.id}/pair-ticket`, { token: phoneToken });
    expect(offline.status).toBe(409);
    expect(await errorCode(offline)).toBe('machine_offline');
    await report(h, machineToken, mk, machine.id, 'https://abc.trycloudflare.com');
    expect((await h.call('POST', `/machines/${machine.id}/pair-ticket`, { token: machineToken })).status).toBe(403);

    const bare = await setup({ signing: false });
    await report(bare.h, bare.machineToken, bare.mk, bare.machine.id, 'https://abc.trycloudflare.com');
    const res = await bare.h.call('POST', `/machines/${bare.machine.id}/pair-ticket`, { token: bare.phoneToken });
    expect(res.status).toBe(503);
    expect((await (await bare.h.call('GET', '/.well-known/jwks.json')).json() as { keys: unknown[] }).keys).toHaveLength(0);
  });

  it('is rate limited per user', async () => {
    const { h, machineToken, phoneToken, mk, machine } = await setup();
    await report(h, machineToken, mk, machine.id, 'https://abc.trycloudflare.com');
    for (let i = 0; i < 30; i++) expect((await h.call('POST', `/machines/${machine.id}/pair-ticket`, { token: phoneToken })).status).toBe(200);
    const res = await h.call('POST', `/machines/${machine.id}/pair-ticket`, { token: phoneToken });
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBeTruthy();
  });

  it('publishes older public keys during a rotation, never a private part', async () => {
    const current = await pairKey('p2027');
    const old = await pairKey('p2026');
    const h = await harness({ vars: { PAIR_SIGNING_KEY: JSON.stringify(current.jwk), PAIR_PUBLIC_KEYS: JSON.stringify([old.jwk]) } });
    const jwks = await (await h.call('GET', '/.well-known/jwks.json')).json() as { keys: Record<string, unknown>[] };
    expect(jwks.keys.map((k) => k.kid)).toEqual(['p2027', 'p2026']);
    expect(jwks.keys.every((k) => k.d === undefined)).toBe(true);
  });
});

describe('contract with packages/api-types', () => {
  it('machine responses carry exactly the declared keys', async () => {
    const keys = <T extends object>(spec: Record<keyof T, true>) => Object.keys(spec).sort();
    const MACHINE = keys<ApiMachine>({ id: true, label: true, tunnelUrl: true, online: true, lastSeenAt: true, createdAt: true });
    const TICKET = keys<PairTicketResponse>({ ticket: true, expiresAt: true, machine: true });
    const { h, machineToken, phoneToken, mk, machine } = await setup();
    expect(Object.keys(machine).sort()).toEqual(MACHINE);
    await report(h, machineToken, mk, machine.id, 'https://abc.trycloudflare.com');
    const list = await (await h.call('GET', '/machines', { token: phoneToken })).json() as MachineListResponse;
    expect(Object.keys(list)).toEqual(['items']);
    expect(Object.keys(list.items[0]!).sort()).toEqual(MACHINE);
    const t = await (await h.call('POST', `/machines/${machine.id}/pair-ticket`, { token: phoneToken })).json() as PairTicketResponse;
    expect(Object.keys(t).sort()).toEqual(TICKET);
    expect(Object.keys(t.machine).sort()).toEqual(MACHINE);
  });
});

describe('forgetting a machine', () => {
  it('DELETE /machines/:id and DELETE /me remove it', async () => {
    const { h, machineToken, phoneToken, machine } = await setup();
    expect((await h.call('DELETE', `/machines/${machine.id}`, { token: phoneToken })).status).toBe(200);
    expect((await h.call('GET', `/machines/${machine.id}`, { token: phoneToken })).status).toBe(404);
    const mk = await machineKey();
    expect((await h.call('POST', '/machines', { token: machineToken, json: { label: 'b', publicKey: mk.publicKey } })).status).toBe(201);
    expect((await h.call('DELETE', '/me', { token: phoneToken })).status).toBe(200);
    expect((await h.env.db.prepare('SELECT COUNT(*) AS n FROM machines').first<{ n: number }>())!.n).toBe(0);
  });
});
