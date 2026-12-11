// /api/auth/*: đăng nhập bằng GenBot (OAuth code + PKCE S256 rút gọn, xem GB-SSO-SPEC) hoặc bằng mã (passcode.ts).
import crypto from 'node:crypto';
import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { sameHostAs } from '../genbot/ui.js';
import { isLocalDirect } from './local.js';
import { countEnabled, findEnabledByHash, getPasscode, normalizeCode, touchPasscode, CODE_MAX } from './passcode.js';
import { passcodeIdOf } from '../modules/spa/team/repo.js';
import { corePgOf } from '../pg/core.js';
import { createPending, createSession, deleteSessionById, findSession, PENDING_TTL_MS, randomToken, takePending } from './store.js';
import { SESSION_COOKIE, STATE_COOKIE, type AuthInstance } from './index.js';
import { SESSION_TTL_MS } from './store.js';

/** `next` chỉ được là đường dẫn tương đối của chính AIOS; khác đi thì về "/". */
export function sanitizeNext(raw: string | undefined | null): string {
  if (!raw || raw.length > 2000) return '/';
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/';
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return '/';
  return raw;
}

/** IP người gửi (qua Cloudflare) để đếm lần nhập sai; gọi thẳng trên máy thì là 'local'. */
function clientIp(c: Context): string | null {
  return c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
}

export const pkceChallenge = (verifier: string): string => crypto.createHash('sha256').update(verifier).digest('base64url');

export function authRoutes(auth: AuthInstance): Hono {
  const r = new Hono();
  const { config, db, now } = auth;
  const fail = (code: 'state_invalid' | 'genbot_down' | 'invalid_grant' | 'failed') => `/login?error=${code}`;

  // Better Auth (đăng nhập Google cho nhân viên spa): /api/auth/ba/sign-in/social, /callback/google, /sign-out…
  r.on(['GET', 'POST'], '/ba/*', (c) => auth.ba.handler(c.req.raw));

  r.get('/login', async (c) => {
    const next = sanitizeNext(c.req.query('next'));
    const local = isLocalDirect(c, auth.deps);
    if (local && config.localTrust) return c.redirect(next, 302);

    // Địa chỉ trang AIOS: yêu cầu qua proxy thì CHỈ dùng AIOS_PUBLIC_URL (không dựng từ Host); loopback thì dùng Host loopback đã kiểm.
    let origin: string;
    if (!local) {
      if (!config.publicOrigin) {
        return c.json({ error: 'Muốn mở AIOS từ xa phải đặt AIOS_PUBLIC_URL (ví dụ https://os.congty.vn) trong .env rồi khởi động lại server.', code: 'public_url_missing' }, 503);
      }
      origin = config.publicOrigin;
    } else {
      origin = `http://${c.req.header('host')}`;
    }

    let genbotBase: string;
    if (!local) {
      if (!config.genbotPublicOrigin) {
        return c.json({ error: 'Chưa đặt AIOS_GENBOT_PUBLIC_URL (ví dụ https://bot.congty.vn) nên không chuyển sang GenBot để đăng nhập được.', code: 'genbot_public_url_missing' }, 503);
      }
      genbotBase = config.genbotPublicOrigin;
    } else {
      const ui = await auth.detectUi();
      if (!ui) return c.json({ error: 'Chưa thấy GenBot chạy trên máy này. Mở app GenBot rồi thử lại.', code: 'genbot_down' }, 503);
      genbotBase = sameHostAs(ui, origin);
    }

    const state = randomToken();
    const verifier = randomToken(48); // 64 ký tự base64url
    const redirectUri = `${origin}/api/auth/callback`;
    await createPending(await corePgOf(db), { state, verifier, next, redirect_uri: redirectUri, genbot_base: genbotBase }, now());
    setCookie(c, STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/api/auth',
      maxAge: PENDING_TTL_MS / 1000,
      secure: auth.secureCookie(c),
    });
    const q = new URLSearchParams({ redirect_uri: redirectUri, state, code_challenge: pkceChallenge(verifier), code_challenge_method: 'S256' });
    return c.redirect(`${genbotBase}/sso/authorize?${q.toString()}`, 302);
  });

  r.get('/callback', async (c) => {
    const code = c.req.query('code') ?? '';
    const state = c.req.query('state') ?? '';
    const cookieState = getCookie(c, STATE_COOKIE) ?? '';
    deleteCookie(c, STATE_COOKIE, { path: '/api/auth' });
    const a = Buffer.from(state);
    const b = Buffer.from(cookieState);
    const same = a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
    // Đọc là xoá: state chỉ dùng được một lần, kể cả khi cookie sai.
    const pg = await corePgOf(db);
    const pending = state ? await takePending(pg, state, now()) : null;
    if (!same || !pending || !code || code.length > 512) return c.redirect(fail('state_invalid'), 302);

    const res = await auth.client.exchange(code, pending.redirect_uri, pending.verifier);
    if (!res.ok) return c.redirect(fail(res.reason), 302);

    const token = await createSession(
      pg,
      {
        kind: res.identity.kind,
        email: res.identity.email,
        name: res.identity.name,
        role: res.identity.role,
        handle: res.handle,
        ip: clientIp(c),
        userAgent: c.req.header('user-agent') ?? null,
      },
      now(),
    );
    setCookie(c, SESSION_COOKIE, token, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: SESSION_TTL_MS / 1000, secure: auth.secureCookie(c) });
    return c.redirect(sanitizeNext(pending.next), 302);
  });

  /** Trang /login hỏi có những cách đăng nhập nào. Công khai, không lộ gì ngoài có/không. */
  r.get('/options', async (c) => {
    const passcode = auth.passcode.available && (await countEnabled(await corePgOf(db))) > 0;
    // Tài khoản + mật khẩu dùng chung bảng mã với passcode (mật khẩu nhân viên cấp ở màn Đội ngũ).
    return c.json({ sso: true, passcode, password: passcode, google: auth.ba.enabled });
  });

  /** Đăng nhập bằng mã. Sai quá nhiều lần (theo IP và theo cả máy) thì 429, không kiểm mã nữa cho tới khi hết chờ. */
  r.post('/passcode', async (c) => {
    const pg = await corePgOf(db);
    if (!auth.passcode.available || (await countEnabled(pg)) === 0) {
      return c.json({ error: 'Đăng nhập bằng mã đang tắt. Hãy đăng nhập bằng GenBot.', code: 'passcode_disabled' }, 403);
    }
    const body = (await c.req.json().catch(() => null)) as { code?: unknown; next?: unknown } | null;
    const code = normalizeCode(body?.code);
    if (!code || code.length > CODE_MAX) return c.json({ error: 'Hãy nhập mã đăng nhập.', code: 'bad_request' }, 400);

    const t = now();
    const client = isLocalDirect(c, auth.deps) ? 'local' : (clientIp(c) ?? 'remote');
    const wait = auth.limiter.wait(client, t);
    if (wait > 0) {
      const retryAfterSec = Math.ceil(wait / 1000);
      c.header('Retry-After', String(retryAfterSec));
      return c.json({ error: `Nhập sai quá nhiều lần. Thử lại sau ${Math.ceil(retryAfterSec / 60)} phút.`, code: 'rate_limited', retryAfterSec }, 429);
    }
    const row = await findEnabledByHash(pg, auth.passcode.hash(code));
    if (!row) {
      auth.limiter.fail(client, t);
      return c.json({ error: 'Mã đăng nhập không đúng.', code: 'invalid_code' }, 401);
    }
    auth.limiter.success(client);
    await touchPasscode(pg, row.id, t);
    const token = await createSession(
      pg,
      { kind: 'person', email: null, name: row.name, role: row.role, handle: '', ip: clientIp(c), userAgent: c.req.header('user-agent') ?? null, method: 'passcode', passcodeId: row.id },
      t,
    );
    setCookie(c, SESSION_COOKIE, token, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: SESSION_TTL_MS / 1000, secure: auth.secureCookie(c) });
    return c.json({ ok: true, next: sanitizeNext(typeof body?.next === 'string' ? body.next : null) });
  });

  /**
   * Đăng nhập tài khoản + mật khẩu cho nhân viên spa. Tài khoản = mã NV, số điện thoại hoặc email trong hồ sơ;
   * mật khẩu = mật khẩu cấp ở màn Đội ngũ (lưu dạng HMAC trong auth_passcodes). Phiên tạo ra giống hệt phiên mã,
   * nên resolveSpaActor nhận ra nhân viên qua passcode_id. Dùng chung bộ đếm sai với đăng nhập bằng mã.
   * Sai tài khoản hay sai mật khẩu đều trả cùng một lỗi để không lộ tài khoản nào có thật.
   */
  r.post('/password', async (c) => {
    const pg = await corePgOf(db);
    if (!auth.passcode.available || (await countEnabled(pg)) === 0) {
      return c.json({ error: 'Đăng nhập bằng mật khẩu đang tắt. Hãy đăng nhập bằng GenBot.', code: 'password_disabled' }, 403);
    }
    const body = (await c.req.json().catch(() => null)) as { username?: unknown; password?: unknown; next?: unknown } | null;
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = normalizeCode(body?.password);
    if (!username || username.length > 200 || !password || password.length > CODE_MAX) {
      return c.json({ error: 'Hãy nhập tài khoản và mật khẩu.', code: 'bad_request' }, 400);
    }

    const t = now();
    const client = isLocalDirect(c, auth.deps) ? 'local' : (clientIp(c) ?? 'remote');
    const wait = auth.limiter.wait(client, t);
    if (wait > 0) {
      const retryAfterSec = Math.ceil(wait / 1000);
      c.header('Retry-After', String(retryAfterSec));
      return c.json({ error: `Nhập sai quá nhiều lần. Thử lại sau ${Math.ceil(retryAfterSec / 60)} phút.`, code: 'rate_limited', retryAfterSec }, 429);
    }
    // Luôn băm mật khẩu (kể cả khi không thấy tài khoản) để thời gian trả lời không lộ tài khoản có thật.
    const hash = Buffer.from(auth.passcode.hash(password), 'hex');
    let userId: string | null = null;
    try {
      userId = await auth.team.staffUserIdByLogin(username);
    } catch {
      return c.json({ error: 'Không tra được tài khoản lúc này. Hãy thử lại.', code: 'failed' }, 503);
    }
    const pcId = passcodeIdOf(userId);
    const row = pcId === null ? null : await getPasscode(pg, pcId);
    const stored = row ? Buffer.from(row.code_hash, 'hex') : null;
    const ok = !!row && row.enabled === 1 && !!stored && stored.length === hash.length && crypto.timingSafeEqual(stored, hash);
    if (!ok || !row) {
      auth.limiter.fail(client, t);
      return c.json({ error: 'Tài khoản hoặc mật khẩu không đúng.', code: 'invalid_credentials' }, 401);
    }
    auth.limiter.success(client);
    await touchPasscode(pg, row.id, t);
    const token = await createSession(
      pg,
      { kind: 'person', email: null, name: row.name, role: row.role, handle: '', ip: clientIp(c), userAgent: c.req.header('user-agent') ?? null, method: 'passcode', passcodeId: row.id },
      t,
    );
    setCookie(c, SESSION_COOKIE, token, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: SESSION_TTL_MS / 1000, secure: auth.secureCookie(c) });
    return c.json({ ok: true, next: sanitizeNext(typeof body?.next === 'string' ? body.next : null) });
  });

  r.get('/me', async (c) => {
    const res = await auth.resolve(c);
    if (!res.ok) return auth.unauthorized(c, res);
    const p = res.principal;
    return c.json({
      user: { kind: p.kind, email: p.email, name: p.name, role: p.role },
      local: p.local,
      method: p.via === 'google' ? 'google' : p.local ? 'local' : (res.session?.method ?? 'sso'),
      ...(p.role === 'admin' ? { genbotPeopleUrl: config.genbotPeopleUrl } : {}),
    });
  });

  r.post('/logout', async (c) => {
    const local = isLocalDirect(c, auth.deps) && config.localTrust;
    const token = getCookie(c, SESSION_COOKIE);
    const pg = token ? await corePgOf(db) : null;
    const row = token && pg ? await findSession(pg, token, now()) : null;
    if (row && pg) {
      await deleteSessionById(pg, row.id);
      if (row.method === 'sso') await auth.client.logout(row.sso_handle);
    }
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    // Phiên Google của nhân viên spa (nếu có) cũng đăng xuất luôn.
    for (const cookie of await auth.ba.signOut(c.req.raw.headers)) c.header('Set-Cookie', cookie, { append: true });
    return c.json({ ok: true, local });
  });

  return r;
}
