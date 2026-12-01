// Checks a pair ticket from the cloud (cloud/src/keys/pair-tickets.ts): an ES256 JWT with
//   header  { alg: ES256, typ: agenticos-pair+jwt, kid }
//   claims  { iss: agenticos-cloud, sub: <cloud user id>, aud: <machine id>, iat, nbf, exp, jti }
// The signature is checked against the cloud's JWKS (fetched from the cloud this machine is signed in to), then the
// audience must be this machine, the subject the cloud account signed in on this machine, and the ticket still valid.
// Burning the `jti` happens in the caller's transaction (devices.ts), together with creating the device.
import crypto from 'node:crypto';

export const PAIR_TICKET_TYP = 'agenticos-pair+jwt';
export const PAIR_TICKET_ISSUER = 'agenticos-cloud';
/** Allowed clock difference between cloud and machine. */
const SKEW_SEC = 60;
/** The cloud issues 5-minute tickets; anything claiming a longer life is not one of them. */
const MAX_LIFETIME_SEC = 10 * 60;

export type TicketFailure = 'malformed' | 'bad_signature' | 'unknown_key' | 'expired' | 'not_yet_valid' | 'wrong_machine' | 'wrong_user' | 'wrong_issuer';

export class TicketError extends Error {
  constructor(readonly reason: TicketFailure) {
    super(`pair ticket refused: ${reason}`);
    this.name = 'TicketError';
  }
}

export interface Jwk {
  kty?: string;
  crv?: string;
  x?: string;
  y?: string;
  kid?: string;
  alg?: string;
  use?: string;
}

export interface VerifiedTicket {
  sub: string;
  aud: string;
  jti: string;
  exp: number;
}

export interface VerifyOptions {
  machineId: string;
  cloudUserId: string;
  /** looks up a public key by kid (may refetch the JWKS once); undefined when unknown */
  keyFor: (kid: string) => Promise<Jwk | undefined>;
  now?: () => number;
}

const b64urlJson = (part: string): Record<string, unknown> => {
  const parsed = JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new TicketError('malformed');
  return parsed as Record<string, unknown>;
};

export async function verifyPairTicket(ticket: string, opts: VerifyOptions): Promise<VerifiedTicket> {
  if (typeof ticket !== 'string' || ticket.length > 4096) throw new TicketError('malformed');
  const parts = ticket.split('.');
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]*$/.test(p))) throw new TicketError('malformed');
  const [h, p, s] = parts as [string, string, string];
  let header: Record<string, unknown>;
  let claims: Record<string, unknown>;
  try {
    header = b64urlJson(h);
    claims = b64urlJson(p);
  } catch {
    throw new TicketError('malformed');
  }
  // Only ES256, only our ticket type: no `alg: none`, no HMAC-with-the-public-key confusion, no other JWT reused.
  if (header.alg !== 'ES256' || header.typ !== PAIR_TICKET_TYP || typeof header.kid !== 'string' || !header.kid) throw new TicketError('malformed');
  if (header.crit !== undefined || header.jku !== undefined || header.jwk !== undefined || header.x5u !== undefined) throw new TicketError('malformed');

  const jwk = await opts.keyFor(header.kid);
  if (!jwk || jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.x || !jwk.y) throw new TicketError('unknown_key');
  let key: crypto.KeyObject;
  try {
    key = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y }, format: 'jwk' });
  } catch {
    throw new TicketError('unknown_key');
  }
  const sig = Buffer.from(s, 'base64url');
  if (sig.length !== 64) throw new TicketError('bad_signature');
  const ok = crypto.verify('sha256', Buffer.from(`${h}.${p}`, 'ascii'), { key, dsaEncoding: 'ieee-p1363' }, sig);
  if (!ok) throw new TicketError('bad_signature');

  const nowSec = Math.floor((opts.now ?? Date.now)() / 1000);
  const { iss, sub, aud, exp, nbf, iat, jti } = claims;
  if (iss !== PAIR_TICKET_ISSUER) throw new TicketError('wrong_issuer');
  if (typeof exp !== 'number' || typeof jti !== 'string' || !jti || jti.length > 100) throw new TicketError('malformed');
  if (typeof iat === 'number' && exp - iat > MAX_LIFETIME_SEC) throw new TicketError('malformed');
  if (exp + SKEW_SEC <= nowSec) throw new TicketError('expired');
  if (typeof nbf === 'number' && nbf - SKEW_SEC > nowSec) throw new TicketError('not_yet_valid');
  if (typeof iat === 'number' && iat - SKEW_SEC > nowSec) throw new TicketError('not_yet_valid');
  const audOk = aud === opts.machineId || (Array.isArray(aud) && aud.length === 1 && aud[0] === opts.machineId);
  if (!audOk) throw new TicketError('wrong_machine');
  if (typeof sub !== 'string' || sub !== opts.cloudUserId) throw new TicketError('wrong_user');
  return { sub, aud: opts.machineId, jti, exp };
}
