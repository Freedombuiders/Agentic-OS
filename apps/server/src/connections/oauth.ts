// MCP Authorization (OAuth 2.1): dò máy chủ, đăng ký client (DCR), PKCE, đổi và làm mới token.
import { createHash, randomBytes } from 'node:crypto';
import type { ConnectionPerm } from '@aios/shared';
import type { BeginSignInInput, NetDeps, OAuthBlob, PendingAuth } from './net-types.js';

export interface OAuthDiscovery {
  resource: string;
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  registrationEndpoint?: string;
  scopesSupported: string[];
  challengeScope?: string;
}

const TIMEOUT = 15_000;
const b64url = (b: Buffer) => b.toString('base64url');

async function getJson(f: typeof fetch, url: string): Promise<any | null> {
  try {
    const r = await f(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT) });
    if (!r.ok) {
      r.body?.cancel().catch(() => {});
      return null;
    }
    const j = await r.json();
    return j && typeof j === 'object' ? j : null;
  } catch {
    return null;
  }
}

/** RFC 8707: dùng `resource` mà máy chủ khai nếu nó bao trùm URL đã nhập (cùng nguồn, đường dẫn nằm dưới), không thì dùng chính URL. */
export function canonicalResource(url: string, prmResource?: string): string {
  const clean = (s: string) => {
    const u = new URL(s);
    u.hash = '';
    return u.toString();
  };
  try {
    const a = new URL(url);
    if (!prmResource?.trim()) return clean(url);
    const r = new URL(prmResource.trim());
    if (r.protocol !== a.protocol || r.host.toLowerCase() !== a.host.toLowerCase()) return clean(url);
    const rp = r.pathname.endsWith('/') ? r.pathname : r.pathname + '/';
    const ap = a.pathname.endsWith('/') ? a.pathname : a.pathname + '/';
    if (!ap.startsWith(rp)) return clean(url);
    return clean(prmResource.trim());
  } catch {
    return url;
  }
}

export async function discoverOAuth(url: string, deps: NetDeps = {}): Promise<OAuthDiscovery> {
  const f = deps.fetch ?? fetch;
  const mcp = new URL(url);
  const origin = mcp.origin;
  let prmUrl: string | undefined;
  let challengeScope: string | undefined;

  // 1) Gọi không xác thực để đọc WWW-Authenticate.
  try {
    const r = await f(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'aios', version: '0.2.0' } },
      }),
      signal: AbortSignal.timeout(TIMEOUT),
    });
    const wa = r.headers.get('www-authenticate') ?? '';
    r.body?.cancel().catch(() => {});
    prmUrl = /resource_metadata="?([^",\s]+)"?/i.exec(wa)?.[1];
    challengeScope = /\bscope="([^"]*)"/i.exec(wa)?.[1]?.trim() || undefined;
  } catch {
    /* thử well-known */
  }

  // 2) Protected Resource Metadata.
  let prm: any = null;
  const path = mcp.pathname.replace(/\/+$/, '');
  const prmCandidates = [prmUrl, path ? `${origin}/.well-known/oauth-protected-resource${path}` : undefined, `${origin}/.well-known/oauth-protected-resource`];
  for (const c of prmCandidates) {
    if (!c) continue;
    prm = await getJson(f, c);
    if (prm) break;
  }
  const issuerRaw: string = typeof prm?.authorization_servers?.[0] === 'string' ? prm.authorization_servers[0] : origin;

  // 3) Authorization Server Metadata.
  const iss = new URL(issuerRaw);
  const ipath = iss.pathname.replace(/\/+$/, '');
  const names = ['oauth-authorization-server', 'openid-configuration'];
  const cands: string[] = [];
  for (const n of names) {
    if (ipath) {
      cands.push(`${iss.origin}/.well-known/${n}${ipath}`, `${iss.origin}${ipath}/.well-known/${n}`);
    } else cands.push(`${iss.origin}/.well-known/${n}`);
  }
  let as: any = null;
  for (const c of cands) {
    as = await getJson(f, c);
    if (as?.authorization_endpoint && as?.token_endpoint) break;
    as = null;
  }
  if (!as) throw new Error('Máy chủ này không hỗ trợ đăng nhập OAuth (không tìm thấy thông tin xác thực).');

  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()) : []);
  const prmScopes = strs(prm?.scopes_supported);
  return {
    resource: canonicalResource(url, typeof prm?.resource === 'string' ? prm.resource : undefined),
    issuer: typeof as.issuer === 'string' ? as.issuer : issuerRaw,
    authorizationEndpoint: as.authorization_endpoint,
    tokenEndpoint: as.token_endpoint,
    registrationEndpoint: typeof as.registration_endpoint === 'string' ? as.registration_endpoint : undefined,
    scopesSupported: strs(as.scopes_supported).length ? strs(as.scopes_supported) : prmScopes,
    challengeScope,
  };
}

const WRITE_SCOPE = /write|delete|admin|manage|send|trade|publish/i;

export function pickScopes(disc: Pick<OAuthDiscovery, 'scopesSupported' | 'challengeScope'>, perm: ConnectionPerm, templateScopes?: string[]): string | undefined {
  let picked: string[];
  if (templateScopes?.length) picked = [...templateScopes];
  else {
    picked = disc.challengeScope ? disc.challengeScope.split(/\s+/).filter(Boolean) : [...disc.scopesSupported];
    if (perm === 'readonly') {
      const safe = picked.filter((s) => !WRITE_SCOPE.test(s));
      if (safe.length) picked = safe;
    }
    if (disc.scopesSupported.includes('offline_access') && !picked.includes('offline_access')) picked.push('offline_access');
  }
  return picked.length ? picked.join(' ') : undefined;
}

async function register(f: typeof fetch, disc: OAuthDiscovery, redirectUri: string): Promise<{ clientId: string; clientSecret?: string }> {
  let lastErr = '';
  for (const method of ['none', 'client_secret_post']) {
    let r: Response;
    try {
      r = await f(disc.registrationEndpoint!, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          client_name: 'Founder Agentic OS',
          redirect_uris: [redirectUri],
          grant_types: ['authorization_code', 'refresh_token'],
          response_types: ['code'],
          token_endpoint_auth_method: method,
        }),
        signal: AbortSignal.timeout(TIMEOUT),
      });
    } catch (e) {
      throw new Error(`Không đăng ký được ứng dụng với máy chủ: ${(e as Error).message}`);
    }
    const j: any = await r.json().catch(() => ({}));
    if (r.ok && j.client_id) return { clientId: String(j.client_id), clientSecret: j.client_secret ? String(j.client_secret) : undefined };
    lastErr = j.error_description || j.error || `lỗi ${r.status}`;
  }
  throw new Error(`Máy chủ từ chối đăng ký ứng dụng: ${lastErr}`);
}

export async function beginSignIn(input: BeginSignInInput, deps: NetDeps = {}): Promise<{ authorizeUrl: string; pending: PendingAuth }> {
  const f = deps.fetch ?? fetch;
  const disc = await discoverOAuth(input.url, deps);
  let clientId: string;
  let clientSecret: string | undefined;
  const ex = input.existing;
  if (ex && ex.redirectUri === input.redirectUri && ex.issuer === disc.issuer && ex.clientId) {
    clientId = ex.clientId;
    clientSecret = ex.clientSecret;
  } else if (input.clientId) {
    clientId = input.clientId;
    clientSecret = input.clientSecret;
  } else if (disc.registrationEndpoint) {
    ({ clientId, clientSecret } = await register(f, disc, input.redirectUri));
  } else {
    throw new Error('Máy chủ này không cho tự đăng ký ứng dụng. Cần Client ID của app bạn tự tạo.');
  }
  const scope = pickScopes(disc, input.perm, input.scopes);
  const verifier = b64url(randomBytes(32));
  const state = b64url(randomBytes(16));
  const u = new URL(disc.authorizationEndpoint);
  const q = u.searchParams;
  q.set('response_type', 'code');
  q.set('client_id', clientId);
  q.set('redirect_uri', input.redirectUri);
  q.set('code_challenge', b64url(createHash('sha256').update(verifier).digest()));
  q.set('code_challenge_method', 'S256');
  q.set('state', state);
  q.set('resource', disc.resource);
  if (scope) q.set('scope', scope);
  const blob: OAuthBlob = {
    resource: disc.resource,
    issuer: disc.issuer,
    authorizationEndpoint: disc.authorizationEndpoint,
    tokenEndpoint: disc.tokenEndpoint,
    registrationEndpoint: disc.registrationEndpoint,
    clientId,
    clientSecret,
    redirectUri: input.redirectUri,
    scope,
  };
  return { authorizeUrl: u.toString(), pending: { state, codeVerifier: verifier, blob } };
}

async function tokenRequest(f: typeof fetch, blob: OAuthBlob, form: Record<string, string>, now: number): Promise<OAuthBlob> {
  const body = new URLSearchParams({ ...form, client_id: blob.clientId, resource: blob.resource });
  if (blob.clientSecret) body.set('client_secret', blob.clientSecret);
  let r: Response;
  try {
    r = await f(blob.tokenEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: body.toString(),
      signal: AbortSignal.timeout(TIMEOUT),
    });
  } catch (e) {
    throw new Error(`Không gọi được máy chủ cấp token: ${(e as Error).message}`);
  }
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    throw new Error(`Đăng nhập thất bại: ${j.error_description || j.error || `máy chủ trả lỗi ${r.status}`}`);
  }
  return {
    ...blob,
    accessToken: String(j.access_token),
    refreshToken: j.refresh_token ? String(j.refresh_token) : blob.refreshToken,
    tokenType: j.token_type ? String(j.token_type) : blob.tokenType,
    scope: typeof j.scope === 'string' && j.scope ? j.scope : blob.scope,
    expiresAt: typeof j.expires_in === 'number' ? now + j.expires_in * 1000 : undefined,
  };
}

export async function finishSignIn(pending: PendingAuth, code: string, deps: NetDeps = {}): Promise<OAuthBlob> {
  return tokenRequest(
    deps.fetch ?? fetch,
    pending.blob,
    { grant_type: 'authorization_code', code, redirect_uri: pending.blob.redirectUri, code_verifier: pending.codeVerifier },
    (deps.now ?? Date.now)(),
  );
}

export async function refreshToken(blob: OAuthBlob, deps: NetDeps = {}): Promise<OAuthBlob> {
  if (!blob.refreshToken) throw new Error('Phiên đăng nhập đã hết hạn, cần đăng nhập lại.');
  return tokenRequest(deps.fetch ?? fetch, blob, { grant_type: 'refresh_token', refresh_token: blob.refreshToken }, (deps.now ?? Date.now)());
}

export function needsRefresh(blob: OAuthBlob, now: number): boolean {
  if (!blob.accessToken) return true;
  return blob.expiresAt !== undefined && blob.expiresAt - now < 60_000;
}
