/**
 * Pair tickets (T23): a phone asks the cloud for a ticket naming one of its
 * owner's machines, then hands the ticket to that machine through the machine's
 * tunnel. The machine checks it against the keys published at
 * /.well-known/jwks.json and issues a device token of its own; the cloud takes
 * no further part.
 *
 * A ticket is an ES256 JWT: `sub` = cloud user id, `aud` = machine id, 5 minutes,
 * a random `jti` the machine burns on first use, and `typ: agenticos-pair+jwt`
 * so no other JWT can be passed off as one.
 */
import { SignJWT, importJWK } from 'jose';
import type { Env } from '../env';
import { toBase64Url } from '../lib/encoding';

export const PAIR_TICKET_TTL_SEC = 5 * 60;
export const PAIR_TICKET_TYP = 'agenticos-pair+jwt';
export const PAIR_TICKET_ISSUER = 'agenticos-cloud';

export interface PublicJwk {
  kty: string;
  crv: string;
  x: string;
  y: string;
  kid: string;
  alg: 'ES256';
  use: 'sig';
}

const publicPart = (k: JsonWebKey & { kid: string }): PublicJwk => ({
  kty: k.kty!, crv: k.crv!, x: k.x!, y: k.y!, kid: k.kid, alg: 'ES256', use: 'sig',
});

/** The JWKS: the current signing key's public half, then older public keys still being honoured. */
export function pairJwks(env: Env): { keys: PublicJwk[] } {
  const keys: PublicJwk[] = [];
  const current = env.config.pairSigningKey;
  if (current) keys.push(publicPart(current));
  for (const k of env.config.pairPublicKeys) if (!keys.some((x) => x.kid === k.kid)) keys.push(publicPart(k));
  return { keys };
}

export const pairingConfigured = (env: Env) => !!env.config.pairSigningKey;

/** Signs a ticket for `userId` to pair with `machineId`. Caller checks `pairingConfigured` first. */
export async function signPairTicket(env: Env, userId: string, machineId: string): Promise<{ ticket: string; expiresAt: number }> {
  const jwk = env.config.pairSigningKey;
  if (!jwk) throw new Error('pair signing key not configured');
  const key = await importJWK({ ...jwk, alg: 'ES256' }, 'ES256');
  const nowSec = Math.floor(env.now() / 1000);
  const exp = nowSec + PAIR_TICKET_TTL_SEC;
  const ticket = await new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: jwk.kid, typ: PAIR_TICKET_TYP })
    .setIssuer(PAIR_TICKET_ISSUER)
    .setSubject(userId)
    .setAudience(machineId)
    .setIssuedAt(nowSec)
    .setNotBefore(nowSec - 30)
    .setExpirationTime(exp)
    .setJti(toBase64Url(env.randomBytes(18)))
    .sign(key);
  return { ticket, expiresAt: exp * 1000 };
}
