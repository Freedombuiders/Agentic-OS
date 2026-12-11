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
import { createSpaLogin } from './better-auth.js';
import { legacyTeamStore } from '../modules/spa/team/store.js';
import { deleteSessionById, findSession, updateIdentity, type SessionRow } from './store.js';
import { corePgOf } from '../pg/core.js';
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
/** Phần duy nhất nhân viên đăng nhập Google được gọi. */
const SPA = /^\/api\/spa(\/|$)/;
/** Webhook của dịch vụ ngoài (Pancake…): không có phiên, không có Origin; route tự kiểm mã bí mật trong đường dẫn. */
const HOOKS = /^\/api\/hooks\//;

export function createAuth(db: Database.Database, deps: AuthDeps = {}) {
  const env = deps.env ?? process.env;
  const config: AuthConfig = readAuthConfig(env);
  const now = deps.now ?? Date.now;
  const detectUi = deps.detectUi ?? (() => detectGenbotUi(env));
  const client: GenbotClient = genbotClient({ fetch: deps.fetch ?? fetch, detectUi });
  const full: AuthDeps = { ...deps, env };
  const passcode = readPasscodeConfig(env);
  const limiter = new PasscodeLimiter();
  // Đăng nhập Google cho nhân viên spa (better-auth.ts). Thiếu biến .env thì tắt, không ảnh hưởng phần còn lại.
  const ba = deps.spaLogin ?? createSpaLogin(db, { env, publicOrigin: config.publicOrigin, spa: deps.spaLoginPg });
  // Store đội ngũ spa (SQLite cũ hoặc Postgres) để đăng nhập tài khoản + mật khẩu tra nhân viên.
  const team = deps.spaLoginPg?.team ?? legacyTeamStore(db);

  /** Cookie phiên có kèm Secure khi yêu cầu đến qua địa chỉ công khai https (không phải máy này). */
  const secureCookie = (c: Context): boolean => !isLocalDirect(c, full) && config.publicOrigin?.startsWith('https:') === true;

  // Hỏi GenBot một lần cho mỗi phiên dù nhiều request đến cùng lúc. Đọc phiên giờ là async (Postgres), nên request
  // đến sau có thể đã đọc checked_at CŨ trước khi lần hỏi đầu ghi xong; vì vậy giữ kết quả thêm một lúc ngắn để dùng lại.
  type Check = Awaited<ReturnType<GenbotClient['checkSession']>>;
  const REUSE_MS = 30_000;
  const inflight = new Map<number, { p: Promise<Check>; at: number }>();
  const recheck = (row: SessionRow) => {
    const t = now();
    const hit = inflight.get(row.id);
    if (hit && t - hit.at < REUSE_MS) return hit.p;
    for (const [k, v] of inflight) if (t - v.at >= REUSE_MS) inflight.delete(k);
    const p = client.checkSession(row.sso_handle);
    // Lỗi mạng thì không giữ: lần sau hỏi lại ngay.
    p.catch(() => inflight.delete(row.id));
    inflight.set(row.id, { p, at: t });
    return p;
  };

  const ownerPrincipal = (): Principal => ({ kind: 'owner', role: 'admin', email: null, name: null, local: true });

  async function resolve(c: Context): Promise<Resolved> {
    // Phiên Google của nhân viên spa xét TRƯỚC chủ máy: trên localhost, đăng nhập Google rồi thì là nhân viên đó
    // cho tới khi đăng xuất (giống phiên passcode ở resolveSpaActor).
    const g = await ba.sessionStaff(c.req.raw.headers);
    if (g) {
      return { ok: true, principal: { kind: 'person', role: 'member', email: g.email, name: g.name, local: false, via: 'google', spaStaffId: g.staffId }, session: null };
    }
    if (config.localTrust && isLocalDirect(c, full)) return { ok: true, principal: ownerPrincipal(), session: null };
    const token = getCookie(c, SESSION_COOKIE);
    if (!token) return { ok: false, code: 'unauthenticated', clearCookie: false };
    const pg = await corePgOf(db);
    const t = now();
    const row = await findSession(pg, token, t);
    if (!row) return { ok: false, code: 'unauthenticated', clearCookie: true };
    if (row.method === 'passcode') {
      // Phiên mã: không hỏi GenBot. Sửa/xoá mã đã đồng bộ phiên ngay; ở đây kiểm lại định kỳ cho chắc.
      if (!passcode.available) {
        await deleteSessionById(pg, row.id);
        return { ok: false, code: 'unauthenticated', clearCookie: true };
      }
      if (t - row.checked_at > RECHECK_MS) {
        const pc = row.passcode_id === null ? null : await getPasscode(pg, row.passcode_id);
        if (!pc || pc.enabled !== 1) {
          await deleteSessionById(pg, row.id);
          return { ok: false, code: 'unauthenticated', clearCookie: true };
        }
        await updateIdentity(pg, row.id, { kind: 'person', email: null, name: pc.name, role: pc.role }, t);
        Object.assign(row, { kind: 'person', email: null, name: pc.name, role: pc.role, checked_at: t });
      }
    } else if (t - row.checked_at > RECHECK_MS) {
      const r = await recheck(row);
      if (r.state === 'active') {
        await updateIdentity(pg, row.id, r.identity, t);
        Object.assign(row, { kind: r.identity.kind, email: r.identity.email, name: r.identity.name, role: r.identity.role, checked_at: t });
      } else if (r.state === 'inactive') {
        await deleteSessionById(pg, row.id);
        return { ok: false, code: 'unauthenticated', clearCookie: true };
      } else if (t - row.checked_at > config.graceMs) {
        return { ok: false, code: 'genbot_unreachable', clearCookie: false };
      }
    }
    return { ok: true, principal: { kind: row.kind, role: row.role, email: row.email, name: row.name, local: false }, session: row };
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
    if (!path.startsWith('/api/') || SAFE.has(c.req.method) || MCP.test(path) || HOOKS.test(path)) return next();
    const origin = c.req.header('origin');
    const local = c.get('localDirect') ?? isLocalDirect(c, full);
    let ok: boolean;
    if (origin === undefined) ok = local; // curl/script trên máy này
    else ok = origin === config.publicOrigin || (local && isLoopbackHttpOrigin(origin));
    if (!ok) return c.json({ error: 'Yêu cầu bị chặn: nguồn gửi (Origin) không hợp lệ.', code: 'bad_origin' }, 403);
    return next();
  };

  /** Xác định người gọi cho /api/* (bỏ /api/health, /api/auth/*, /api/mcp, GET /api/branding) rồi áp luật vai trò. */
  const guard: MiddlewareHandler<Env> = async (c, next) => {
    const path = c.req.path;
    if (!path.startsWith('/api/') || path === '/api/health' || path.startsWith('/api/auth/') || MCP.test(path) || HOOKS.test(path)) return next();
    // Tên app hiện ở trang đăng nhập nên đọc không cần đăng nhập; đổi tên (PUT) vẫn qua cổng và chỉ quản trị.
    if (path === '/api/branding' && SAFE.has(c.req.method)) return next();
    const r = await resolve(c);
    if (!r.ok) return unauthorized(c, r);
    c.set('principal', r.principal);
    if (r.principal.via === 'google' && !SPA.test(path)) {
      return c.json({ error: 'Tài khoản nhân viên spa chỉ dùng được Lenxy SMP.', code: 'spa_only' }, 403);
    }
    if (r.principal.role !== 'admin' && isAdminOnly(c.req.method, path)) {
      return c.json({ error: 'Việc này chỉ quản trị viên làm được.', code: 'admin_only' }, 403);
    }
    return next();
  };

  return { config, client, passcode, limiter, ba, team, resolve, unauthorized, secureCookie, securityHeaders, classify, originCheck, guard, db, now, detectUi, deps: full };
}
