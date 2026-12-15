// Ghép đăng nhập GB-SSO vào app: createAuth() trả về middleware + router; app.ts đăng ký trước mọi route khác.
import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie } from 'hono/cookie';
import type Database from 'better-sqlite3';
import { detectGenbotUi } from '../genbot/ui.js';
import { readAuthConfig, type AuthConfig } from './config.js';
import { genbotClient, type GenbotClient } from './genbot-client.js';
import { isLocalDirect, isLoopbackHttpOrigin } from './local.js';
import { getPasscode, PasscodeLimiter, readPasscodeConfig } from './passcode.js';
import { isAdminOnly } from './policy.js';
import { deleteSessionById, findSession, updateIdentity, type SessionRow } from './store.js';
import type { AuthDeps, AuthVars, Principal } from './types.js';

export const SESSION_COOKIE = 'aios_session';
export const STATE_COOKIE = 'aios_sso_state';

type Env = { Variables: AuthVars };
export type AuthInstance = ReturnType<typeof createAuth>;

export type Resolved =
  | { ok: true; principal: Principal; session: SessionRow | null }
  | { ok: false; code: 'unauthenticated' | 'genbot_unreachable'; clearCookie: boolean };

/** Cần kiểm lại phiên với GenBot khi lần xác nhận gần nhất đã quá ngần này. */
export const RECHECK_MS = 5 * 60_000;

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
const MCP = /^\/api\/mcp(\/|$)/;
/** [BW] Webhook Zalo OA: máy chủ Zalo gọi vào, không có phiên đăng nhập; route tự kiểm chữ ký X-ZEvent-Signature. */
const PUBLIC_WEBHOOK = (method: string, path: string) => (method === 'POST' && path === '/api/zalo-oa/webhook') ||
  (['GET','POST'].includes(method) && /^\/api\/hooks\/pancake\/[^/]+$/.test(path)) ||
  path.startsWith('/api/hooks/agent/');

export function createAuth(db: Database.Database, deps: AuthDeps = {}) {
  const env = deps.env ?? process.env;
  const config: AuthConfig = readAuthConfig(env);
  const now = deps.now ?? Date.now;
  const detectUi = deps.detectUi ?? (() => detectGenbotUi(env));
  const client: GenbotClient = genbotClient({ fetch: deps.fetch ?? fetch, detectUi });
  const full: AuthDeps = { ...deps, env };
  const passcode = readPasscodeConfig(env);
  const limiter = new PasscodeLimiter();

  /** Cookie phiên có kèm Secure khi yêu cầu đến qua địa chỉ công khai https (không phải máy này). */
  const secureCookie = (c: Context): boolean => !isLocalDirect(c, full) && config.publicOrigin?.startsWith('https:') === true;

  // Hỏi GenBot một lần cho mỗi phiên dù nhiều request đến cùng lúc.
  const inflight = new Map<number, Promise<Awaited<ReturnType<GenbotClient['checkSession']>>>>();
  const recheck = (row: SessionRow) => {
    let p = inflight.get(row.id);
    if (!p) {
      p = client.checkSession(row.sso_handle).finally(() => inflight.delete(row.id));
      inflight.set(row.id, p);
    }
    return p;
  };

  const ownerPrincipal = (): Principal => ({ kind: 'owner', role: 'admin', email: null, name: null, local: true });

  async function resolve(c: Context): Promise<Resolved> {
    if (config.localTrust && isLocalDirect(c, full)) return { ok: true, principal: ownerPrincipal(), session: null };
    const token = getCookie(c, SESSION_COOKIE);
    const t = now();
    const row = token ? findSession(db, token, t) : null;
    if (!row) return { ok: false, code: 'unauthenticated', clearCookie: !!token };
    if (row.method === 'passcode') {
      // Phiên mã: không hỏi GenBot. Sửa/xoá mã đã đồng bộ phiên ngay; ở đây kiểm lại định kỳ cho chắc.
      if (!passcode.available) {
        deleteSessionById(db, row.id);
        return { ok: false, code: 'unauthenticated', clearCookie: true };
      }
      if (t - row.checked_at > RECHECK_MS) {
        const pc = row.passcode_id === null ? null : getPasscode(db, row.passcode_id);
        if (!pc || pc.enabled !== 1) {
          deleteSessionById(db, row.id);
          return { ok: false, code: 'unauthenticated', clearCookie: true };
        }
        updateIdentity(db, row.id, { kind: 'person', email: null, name: pc.name, role: pc.role }, t);
        Object.assign(row, { kind: 'person', email: null, name: pc.name, role: pc.role, checked_at: t });
      }
    } else if (t - row.checked_at > RECHECK_MS) {
      const r = await recheck(row);
      if (r.state === 'active') {
        updateIdentity(db, row.id, r.identity, t);
        Object.assign(row, { kind: r.identity.kind, email: r.identity.email, name: r.identity.name, role: r.identity.role, checked_at: t });
      } else if (r.state === 'inactive') {
        deleteSessionById(db, row.id);
        return { ok: false, code: 'unauthenticated', clearCookie: true };
      } else if (t - row.checked_at > config.graceMs) {
        return { ok: false, code: 'genbot_unreachable', clearCookie: false };
      }
    }
    const ref = row.method === 'passcode' && row.passcode_id !== null ? `passcode:${row.passcode_id}` : row.email ? `email:${row.email.toLowerCase()}` : undefined;
    return { ok: true, principal: { kind: row.kind, role: row.role, email: row.email, name: row.name, local: false, ...(ref ? { ref } : {}) }, session: row };
  }

  const unauthorized = (c: Context, r: Extract<Resolved, { ok: false }>) => {
    if (r.clearCookie) deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.json(
      {
        error: r.code === 'genbot_unreachable' ? 'Không hỏi được GenBot để xác nhận phiên đăng nhập. Hãy mở GenBot rồi đăng nhập lại.' : 'Cần đăng nhập.',
        code: r.code,
        login: '/login',
      },
      401,
    );
  };

  /** Header bảo mật cho mọi phản hồi của AIOS. Chỉ đặt frame-ancestors: không chặn iframe GenBot hay script của app. */
  const securityHeaders: MiddlewareHandler = async (c, next) => {
    await next();
    c.header('X-Frame-Options', 'DENY');
    // Route có CSP riêng (vd sandbox cho SVG) thì giữ nguyên và chỉ nối thêm frame-ancestors.
    const csp = c.res.headers.get('Content-Security-Policy');
    if (!csp) c.header('Content-Security-Policy', "frame-ancestors 'none'");
    else if (!/frame-ancestors/i.test(csp)) c.header('Content-Security-Policy', `${csp}; frame-ancestors 'none'`);
    c.header('Referrer-Policy', 'same-origin');
    c.header('X-Content-Type-Options', 'nosniff');
  };

  /** Gắn localDirect cho mọi yêu cầu /api/*. */
  const classify: MiddlewareHandler<Env> = async (c, next) => {
    c.set('localDirect', isLocalDirect(c, full));
    await next();
  };

  /** Chống CSRF: yêu cầu ghi dưới /api/* (trừ /api/mcp, có luật riêng) phải đến từ chính trang AIOS. */
  const originCheck: MiddlewareHandler<Env> = async (c, next) => {
    const path = c.req.path;
    if (!path.startsWith('/api/') || SAFE.has(c.req.method) || MCP.test(path) || PUBLIC_WEBHOOK(c.req.method, path)) return next();
    const origin = c.req.header('origin');
    const local = c.get('localDirect') ?? isLocalDirect(c, full);
    let ok: boolean;
    if (origin === undefined) ok = local; // curl/script trên máy này
    else ok = origin === config.publicOrigin || (local && isLoopbackHttpOrigin(origin));
    if (!ok) return c.json({ error: 'Yêu cầu bị chặn: nguồn gửi (Origin) không hợp lệ.', code: 'bad_origin' }, 403);
    return next();
  };

  /** Xác định người gọi cho /api/* (bỏ /api/health, /api/auth/*, /api/mcp) rồi áp luật vai trò. */
  const guard: MiddlewareHandler<Env> = async (c, next) => {
    const path = c.req.path;
    if (path === '/api/hooks/runner/agents') {
      if (!c.get('localDirect')) return c.json({ error: 'Runner chỉ hoạt động trên máy chủ.' }, 403);
      return next(); // agentRunnerRoutes checks the runner secret
    }
    if (!path.startsWith('/api/') || path === '/api/health' || path.startsWith('/api/auth/') || MCP.test(path) || PUBLIC_WEBHOOK(c.req.method, path)) return next();
    const r = await resolve(c);
    if (!r.ok) return unauthorized(c, r);
    c.set('principal', r.principal);
    if (r.principal.role !== 'admin' && isAdminOnly(c.req.method, path)) {
      return c.json({ error: 'Việc này chỉ quản trị viên làm được.', code: 'admin_only' }, 403);
    }
    return next();
  };

  return { config, client, passcode, limiter, resolve, unauthorized, secureCookie, securityHeaders, classify, originCheck, guard, db, now, detectUi, deps: full };
}
