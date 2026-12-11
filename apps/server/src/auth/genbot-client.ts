// Máy khách GB-SSO: AIOS (server) nói chuyện với GenBot TRÊN MÁY NÀY qua loopback http. Không bao giờ dùng địa chỉ công khai,
// không gửi Origin (GenBot từ chối yêu cầu giống trình duyệt).
import type { AuthDeps, SsoIdentity } from './types.js';

export type ExchangeResult = { ok: true; handle: string; identity: SsoIdentity } | { ok: false; reason: 'genbot_down' | 'invalid_grant' | 'failed' };
export type CheckResult = { state: 'active'; identity: SsoIdentity } | { state: 'inactive' } | { state: 'unreachable' };

const TIMEOUT_MS = 5000;

function parseIdentity(v: unknown): SsoIdentity | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (o.kind !== 'owner' && o.kind !== 'person') return null;
  if (o.role !== 'admin' && o.role !== 'member') return null;
  const str = (x: unknown): string | null => (typeof x === 'string' && x.trim() ? x.trim().slice(0, 200) : null);
  return { kind: o.kind, role: o.role, email: str(o.email), name: str(o.name) };
}

export function genbotClient(deps: Required<Pick<AuthDeps, 'fetch' | 'detectUi'>>) {
  async function exchange(code: string, redirectUri: string, verifier: string): Promise<ExchangeResult> {
    const ui = await deps.detectUi();
    if (!ui) return { ok: false, reason: 'genbot_down' };
    try {
      const res = await deps.fetch(`${ui}/api/genbot/sso/token`, {
        method: 'POST',
        redirect: 'manual',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code, redirect_uri: redirectUri, code_verifier: verifier }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.status === 400) return { ok: false, reason: 'invalid_grant' };
      if (!res.ok) return { ok: false, reason: 'failed' };
      const body = (await res.json()) as { handle?: unknown; identity?: unknown };
      const identity = parseIdentity(body.identity);
      if (typeof body.handle !== 'string' || !body.handle || !identity) return { ok: false, reason: 'failed' };
      return { ok: true, handle: body.handle, identity };
    } catch {
      return { ok: false, reason: 'genbot_down' };
    }
  }

  async function checkSession(handle: string): Promise<CheckResult> {
    const ui = await deps.detectUi();
    if (!ui) return { state: 'unreachable' };
    try {
      const res = await deps.fetch(`${ui}/api/genbot/sso/session`, {
        redirect: 'manual',
        headers: { authorization: `Bearer ${handle}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) return { state: 'unreachable' };
      const body = (await res.json()) as { active?: unknown; identity?: unknown };
      if (body.active === true) {
        const identity = parseIdentity(body.identity);
        return identity ? { state: 'active', identity } : { state: 'unreachable' };
      }
      return body.active === false ? { state: 'inactive' } : { state: 'unreachable' };
    } catch {
      return { state: 'unreachable' };
    }
  }

  /** Báo GenBot xoá handle; lỗi thì bỏ qua (handle tự hết hạn phía GenBot). */
  async function logout(handle: string): Promise<void> {
    try {
      const ui = await deps.detectUi();
      if (!ui) return;
      await deps.fetch(`${ui}/api/genbot/sso/logout`, {
        method: 'POST',
        redirect: 'manual',
        headers: { authorization: `Bearer ${handle}` },
        signal: AbortSignal.timeout(3000),
      });
    } catch {
      /* best-effort */
    }
  }

  return { exchange, checkSession, logout };
}
export type GenbotClient = Awaited<ReturnType<typeof genbotClient>>;
