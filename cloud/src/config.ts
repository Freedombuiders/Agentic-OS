/** Reads the Worker's vars and secrets into a typed Config. */
import type { Config } from './env';

export interface ConfigVars {
  GOOGLE_CLIENT_IDS?: string;
  GOOGLE_WEB_CLIENT_ID?: string;
  GOOGLE_WEB_CLIENT_SECRET?: string;
  ADMIN_EMAILS?: string;
  PUBLIC_URL?: string;
  AUTH_RATE_LIMIT?: string;
  PACK_SIGNING_KEYS?: string;
  UPLOAD_QUOTA_BYTES?: string;
  PAIR_SIGNING_KEY?: string;
  PAIR_PUBLIC_KEYS?: string;
  DEV_MODE?: string;
}

const list = (raw: string | undefined) => (raw ?? '').split(',').map((s) => s.trim()).filter(Boolean);

function positiveInt(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

function signingKeys(raw: string | undefined): Record<string, string> {
  if (!raw?.trim()) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter((e): e is [string, string] => typeof e[1] === 'string'));
  } catch {
    return {};
  }
}

type Jwk = JsonWebKey & { kid: string };
const isEcJwk = (k: unknown): k is Jwk => {
  const j = k as Record<string, unknown> | null;
  return !!j && typeof j === 'object' && j.kty === 'EC' && j.crv === 'P-256' && typeof j.x === 'string' && typeof j.y === 'string' && typeof j.kid === 'string' && j.kid.length > 0;
};

/** PAIR_SIGNING_KEY: one private EC P-256 JWK with a `kid`. Anything else counts as not configured. */
function pairSigningKey(raw: string | undefined): Jwk | undefined {
  if (!raw?.trim()) return undefined;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return isEcJwk(parsed) && typeof (parsed as { d?: unknown }).d === 'string' ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/** PAIR_PUBLIC_KEYS: a JSON array of public EC P-256 JWKs (private parts are dropped). */
function pairPublicKeys(raw: string | undefined): Jwk[] {
  if (!raw?.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isEcJwk).map(({ kty, crv, x, y, kid }) => ({ kty, crv, x, y, kid }));
  } catch {
    return [];
  }
}

export function readConfig(vars: ConfigVars): Config {
  const webClientId = vars.GOOGLE_WEB_CLIENT_ID?.trim() || undefined;
  const clientIds = list(vars.GOOGLE_CLIENT_IDS);
  if (webClientId && !clientIds.includes(webClientId)) clientIds.push(webClientId);
  return {
    googleClientIds: clientIds,
    googleWebClientId: webClientId,
    googleWebClientSecret: vars.GOOGLE_WEB_CLIENT_SECRET?.trim() || undefined,
    adminEmails: list(vars.ADMIN_EMAILS).map((e) => e.toLowerCase()),
    publicUrl: vars.PUBLIC_URL?.trim() || undefined,
    authRateLimit: { limit: positiveInt(vars.AUTH_RATE_LIMIT, 30), windowSec: 60 },
    packSigningKeys: signingKeys(vars.PACK_SIGNING_KEYS),
    uploadQuotaBytes: positiveInt(vars.UPLOAD_QUOTA_BYTES, 2 * 1024 ** 3),
    pairSigningKey: pairSigningKey(vars.PAIR_SIGNING_KEY),
    pairPublicKeys: pairPublicKeys(vars.PAIR_PUBLIC_KEYS),
    devMode: vars.DEV_MODE === '1' || vars.DEV_MODE === 'true',
  };
}
