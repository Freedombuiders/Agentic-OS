import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { MACHINE_ID, T0, USER_ID, ticketSigner } from './test-mobile.js';
import { TicketError, verifyPairTicket, type Jwk } from './tickets.js';

const signer = ticketSigner();
const keys = new Map<string, Jwk>([[signer.kid, signer.jwk]]);
const verify = (ticket: string, over: { now?: number; machineId?: string; cloudUserId?: string } = {}) =>
  verifyPairTicket(ticket, {
    machineId: over.machineId ?? MACHINE_ID,
    cloudUserId: over.cloudUserId ?? USER_ID,
    keyFor: async (kid) => keys.get(kid),
    now: () => over.now ?? T0,
  });

async function reason(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    if (e instanceof TicketError) return e.reason;
    throw e;
  }
  return 'accepted';
}

describe('verifyPairTicket', () => {
  it('accepts a ticket signed by the cloud for this machine and this account', async () => {
    const t = await verify(signer.sign());
    expect(t.sub).toBe(USER_ID);
    expect(t.aud).toBe(MACHINE_ID);
    expect(t.jti).toBeTruthy();
  });

  it('refuses a ticket signed with another key, even under the right kid', async () => {
    const other = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey;
    expect(await reason(verify(signer.sign({}, { key: other })))).toBe('bad_signature');
  });

  it('refuses a ticket whose claims were changed after signing', async () => {
    const [h, , s] = signer.sign().split('.');
    const forged = Buffer.from(JSON.stringify({ iss: 'agenticos-cloud', sub: USER_ID, aud: 'mac_other', exp: Math.floor(T0 / 1000) + 300, jti: 'x' })).toString('base64url');
    expect(await reason(verify(`${h}.${forged}.${s}`))).toBe('bad_signature');
  });

  it('refuses an expired ticket, and one not valid yet', async () => {
    const ticket = signer.sign();
    expect(await reason(verify(ticket, { now: T0 + 5 * 60_000 + 61_000 }))).toBe('expired');
    expect(await reason(verify(signer.sign({ nbf: Math.floor(T0 / 1000) + 600, iat: Math.floor(T0 / 1000) + 600, exp: Math.floor(T0 / 1000) + 900 })))).toBe('not_yet_valid');
  });

  it('refuses a ticket for another machine (aud) or another account (sub)', async () => {
    expect(await reason(verify(signer.sign({ aud: 'mac_other' })))).toBe('wrong_machine');
    expect(await reason(verify(signer.sign(), { machineId: 'mac_other' }))).toBe('wrong_machine');
    expect(await reason(verify(signer.sign({ sub: 'usr_stranger' })))).toBe('wrong_user');
    expect(await reason(verify(signer.sign(), { cloudUserId: 'usr_other' }))).toBe('wrong_user');
  });

  it('refuses other algorithms, other token types and unknown keys', async () => {
    const [, p] = signer.sign().split('.');
    const none = `${Buffer.from(JSON.stringify({ alg: 'none', typ: 'agenticos-pair+jwt', kid: 'p2026' })).toString('base64url')}.${p}.`;
    expect(await reason(verify(none))).toBe('malformed');
    // HS256 with the public key as the secret: the classic confusion
    const hsHeader = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'agenticos-pair+jwt', kid: 'p2026' })).toString('base64url');
    const hsSig = crypto.createHmac('sha256', JSON.stringify(signer.jwk)).update(`${hsHeader}.${p}`).digest('base64url');
    expect(await reason(verify(`${hsHeader}.${p}.${hsSig}`))).toBe('malformed');
    expect(await reason(verify(signer.sign({}, { header: { typ: 'JWT' } })))).toBe('malformed');
    expect(await reason(verify(signer.sign({}, { header: { kid: 'unknown' } })))).toBe('unknown_key');
    expect(await reason(verify(signer.sign({ iss: 'someone-else' })))).toBe('wrong_issuer');
    expect(await reason(verify('not.a.jwt!'))).toBe('malformed');
    expect(await reason(verify('abc'))).toBe('malformed');
  });

  it('refuses a ticket that claims a long life', async () => {
    const now = Math.floor(T0 / 1000);
    expect(await reason(verify(signer.sign({ iat: now, exp: now + 24 * 3600 })))).toBe('malformed');
  });
});
