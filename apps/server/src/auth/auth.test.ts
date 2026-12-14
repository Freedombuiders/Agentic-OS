import crypto from 'node:crypto';
import os from 'node:os';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { openDb } from '../db.js';
import { sanitizeNext } from './routes.js';
import { isAdminOnly } from './policy.js';
import type { AuthDeps } from './types.js';
import { corePgOf } from '../pg/core.js';

type Call = { url: string; init?: RequestInit };
interface Kit {
  app: Awaited<ReturnType<typeof createApp>>;
  db: Awaited<ReturnType<typeof openDb>>;
  calls: Call[];
  clock: { t: number };
  /** Trả lời của GenBot giả, đổi được giữa các bước. */
  genbot: { token: () => Response; session: () => Response };
}

const PUBLIC = 'https://os.congty.vn';
const GENBOT_PUBLIC = 'https://bot.congty.vn';
const UI = 'http://127.0.0.1:8799';
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
const MEMBER = { kind: 'person', email: 'an@congty.vn', name: 'An', role: 'member' };
const ADMIN = { kind: 'person', email: 'sep@congty.vn', name: 'Sếp', role: 'admin' };

// Yêu cầu như Cloudflare Tunnel gửi: kết nối từ 127.0.0.1 nhưng Host công khai + header proxy.
const TUNNEL = { host: 'os.congty.vn', 'cf-ray': 'abc', 'cf-connecting-ip': '203.0.113.9' };
const LOCAL = { host: '127.0.0.1:4480' };

async function makeKit(env: Record<string, string> = { AIOS_PUBLIC_URL: PUBLIC, AIOS_GENBOT_PUBLIC_URL: GENBOT_PUBLIC }, extra: Partial<AuthDeps> = {}): Promise<Kit> {
  const db = openDb(':memory:');
  const calls: Call[] = [];
  const clock = { t: 1_800_000_000_000 };
  const genbot = { token: () => json({ handle: 'h-1', identity: MEMBER }), session: () => json({ active: true, identity: MEMBER }) };
  const fetchMock = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    calls.push({ url: u, init });
    if (u.endsWith('/api/genbot/sso/token')) return genbot.token();
    if (u.endsWith('/api/genbot/sso/session')) return genbot.session();
    if (u.endsWith('/api/genbot/sso/logout')) return json({ ok: true });
    throw new Error(`fetch không mong đợi: ${u}`);
  }) as typeof fetch;
  const app = await createApp({
      ctx: { db, dataDir: os.tmpdir(), log: () => {} },
      auth: { env, fetch: fetchMock, now: () => clock.t, peerAddress: () => '127.0.0.1', detectUi: async () => UI, ...extra },
    });
  return { app, db, calls, clock, genbot };
}

let kit: Kit;
beforeEach(async () => {
  kit = await makeKit();
});
afterEach(async () => await kit.db.close());

const req = (path: string, init: RequestInit & { headers?: Record<string, string> } = {}) => kit.app.request(path, init);
const cookieOf = (res: Response, name: string): string | null => {
  for (const c of res.headers.getSetCookie()) if (c.startsWith(`${name}=`)) return c.split(';')[0]!.slice(name.length + 1) || null;
  return null;
};

/** Đăng nhập đủ vòng qua tunnel, trả về cookie phiên. */
async function loginViaTunnel(next = '/crm'): Promise<string> {
  const login = await req(`/api/auth/login?next=${encodeURIComponent(next)}`, { headers: TUNNEL });
  const url = new URL(login.headers.get('location')!);
  const state = url.searchParams.get('state')!;
  const cb = await req(`/api/auth/callback?code=abc&state=${state}`, { headers: { ...TUNNEL, cookie: `aios_sso_state=${state}` } });
  expect(cb.status).toBe(302);
  expect(cb.headers.get('location')).toBe(next);
  return `aios_session=${cookieOf(cb, 'aios_session')}`;
}

describe('localDirect', () => {
  const me = (headers: Record<string, string>) => req('/api/auth/me', { headers });
  it('máy này, không proxy → chủ', async () => {
    const r = await me(LOCAL);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ user: { kind: 'owner', role: 'admin', email: null, name: null }, local: true });
    expect((await me({ host: 'localhost:5273' })).status).toBe(200);
    expect((await me({ host: '[::1]:4480' })).status).toBe(200);
  });
  it('header proxy hoặc Host công khai → không phải localDirect', async () => {
    for (const h of ['x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-real-ip', 'cf-connecting-ip', 'cf-ray', 'true-client-ip', 'via', 'forwarded']) {
      expect((await me({ ...LOCAL, [h]: '1.2.3.4' })).status, h).toBe(401);
    }
    expect((await me({ host: 'os.congty.vn' })).status).toBe(401);
    expect((await me({ host: 'localhost.evil.com' })).status).toBe(401);
    expect((await me(TUNNEL)).status).toBe(401);
    expect((await me({})).status).toBe(401); // không có Host
  });
  it('bên gọi không phải loopback hoặc không có socket → không phải localDirect', async () => {
    const remote = await makeKit(undefined, { peerAddress: () => '10.0.0.5' });
    expect((await remote.app.request('/api/auth/me', { headers: LOCAL })).status).toBe(401);
    const none = await makeKit(undefined, { peerAddress: () => undefined });
    expect((await none.app.request('/api/auth/me', { headers: LOCAL })).status).toBe(401);
    const mapped = await makeKit(undefined, { peerAddress: () => '::ffff:127.0.0.1' });
    expect((await mapped.app.request('/api/auth/me', { headers: LOCAL })).status).toBe(200);
  });
  it('AIOS_LOCAL_TRUST=0 tắt tin nội bộ', async () => {
    const k = await makeKit({ AIOS_LOCAL_TRUST: '0' });
    expect((await k.app.request('/api/auth/me', { headers: LOCAL })).status).toBe(401);
  });
});

describe('Origin (CSRF)', () => {
  const post = (headers: Record<string, string>) => req('/api/auth/logout', { method: 'POST', headers });
  it('máy này: không Origin ok, Origin loopback ok, Origin lạ bị chặn', async () => {
    expect((await post(LOCAL)).status).toBe(200);
    expect((await post({ ...LOCAL, origin: 'http://127.0.0.1:5273' })).status).toBe(200);
    expect((await post({ ...LOCAL, origin: 'https://evil.example' })).status).toBe(403);
    expect((await post({ ...LOCAL, origin: 'null' })).status).toBe(403);
  });
  it('qua tunnel: phải có Origin đúng AIOS_PUBLIC_URL', async () => {
    expect((await post(TUNNEL)).status).toBe(403);
    expect((await post({ ...TUNNEL, origin: 'https://evil.example' })).status).toBe(403);
    expect((await post({ ...TUNNEL, origin: 'http://127.0.0.1:5273' })).status).toBe(403);
    expect((await post({ ...TUNNEL, origin: PUBLIC })).status).toBe(200);
  });
  it('/api/mcp có luật riêng, không bị chặn bởi kiểm Origin', async () => {
    const r = await req('/api/mcp', { method: 'POST', headers: { ...TUNNEL, 'content-type': 'application/json' }, body: '{}' });
    expect(r.status).toBe(401); // thiếu Bearer của MCP, không phải 403 bad_origin
    expect(((await r.json()) as { jsonrpc?: string }).jsonrpc).toBe('2.0');
  });
});

describe('security headers', () => {
  it('đặt trên mọi phản hồi', async () => {
    const r = await req('/api/health', { headers: LOCAL });
    expect(r.headers.get('x-frame-options')).toBe('DENY');
    expect(r.headers.get('content-security-policy')).toBe("frame-ancestors 'none'");
    expect(r.headers.get('referrer-policy')).toBe('same-origin');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  });
});

describe('sanitizeNext', () => {
  it('chỉ nhận đường dẫn tương đối', () => {
    expect(sanitizeNext('/crm?tab=x')).toBe('/crm?tab=x');
    for (const bad of ['//evil.com', '/\\evil.com', 'https://evil.com', 'evil', '', undefined, '/a\r\nb', '/a\\b']) expect(sanitizeNext(bad)).toBe('/');
  });
});

describe('/api/auth/login', () => {
  it('máy này + tin nội bộ → về thẳng next (đã lọc)', async () => {
    const r = await req('/api/auth/login?next=/care', { headers: LOCAL });
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/care');
    expect((await req('/api/auth/login?next=//evil.com', { headers: LOCAL })).headers.get('location')).toBe('/');
  });
  it('qua tunnel: dựng URL từ AIOS_PUBLIC_URL, PKCE S256, cookie state', async () => {
    const r = await req('/api/auth/login?next=/crm', { headers: { ...TUNNEL, host: 'host-gia.evil.com' } });
    expect(r.status).toBe(302);
    const u = new URL(r.headers.get('location')!);
    expect(u.origin).toBe(GENBOT_PUBLIC);
    expect(u.pathname).toBe('/sso/authorize');
    expect(u.searchParams.get('redirect_uri')).toBe(`${PUBLIC}/api/auth/callback`);
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    const state = u.searchParams.get('state')!;
    expect(cookieOf(r, 'aios_sso_state')).toBe(state);
    const setCookie = r.headers.getSetCookie().find((c) => c.startsWith('aios_sso_state='))!;
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect(setCookie).toMatch(/Path=\/api\/auth/);
    expect(setCookie).toMatch(/Secure/i);
    const row = (await (await corePgOf(kit.db)).selectFrom('auth_pending').selectAll().where('state', '=', state).executeTakeFirst())!;
    expect(row.verifier.length).toBeGreaterThanOrEqual(43);
    expect(row.verifier.length).toBeLessThanOrEqual(128);
    expect(u.searchParams.get('code_challenge')).toBe(crypto.createHash('sha256').update(row.verifier).digest('base64url'));
    expect(row.next).toBe('/crm');
  });
  it('thiếu AIOS_PUBLIC_URL / AIOS_GENBOT_PUBLIC_URL → 503', async () => {
    const a = await makeKit({});
    expect((await a.app.request('/api/auth/login', { headers: TUNNEL })).status).toBe(503);
    const b = await makeKit({ AIOS_PUBLIC_URL: PUBLIC });
    const r = await b.app.request('/api/auth/login', { headers: TUNNEL });
    expect(r.status).toBe(503);
    expect(((await r.json()) as { error: string }).error).toContain('AIOS_GENBOT_PUBLIC_URL');
  });
  it('máy này nhưng tắt tin nội bộ → sang GenBot trên máy, origin loopback', async () => {
    const k = await makeKit({ AIOS_LOCAL_TRUST: '0' });
    const r = await k.app.request('/api/auth/login?next=/x', { headers: { host: 'localhost:5273' } });
    const u = new URL(r.headers.get('location')!);
    expect(u.origin).toBe('http://localhost:8799');
    expect(u.searchParams.get('redirect_uri')).toBe('http://localhost:5273/api/auth/callback');
  });
});

describe('/api/auth/callback', () => {
  async function start() {
    const login = await req('/api/auth/login?next=/crm', { headers: TUNNEL });
    return new URL(login.headers.get('location')!).searchParams.get('state')!;
  }
  const cb = (qs: string, cookie?: string) => req(`/api/auth/callback?${qs}`, { headers: { ...TUNNEL, ...(cookie ? { cookie } : {}) } });

  it('state không khớp cookie / thiếu cookie → state_invalid, vẫn xoá state', async () => {
    const state = await start();
    expect((await cb(`code=c&state=${state}`)).headers.get('location')).toBe('/login?error=state_invalid');
    // state đã bị đọc nên cookie đúng cũng không dùng lại được
    expect((await cb(`code=c&state=${state}`, `aios_sso_state=${state}`)).headers.get('location')).toBe('/login?error=state_invalid');
    expect(kit.calls).toHaveLength(0);
  });
  it('thành công: đổi code với GenBot trên máy, tạo phiên, dùng một lần', async () => {
    const state = await start();
    const ok = await cb(`code=abc&state=${state}`, `aios_sso_state=${state}`);
    expect(ok.status).toBe(302);
    expect(ok.headers.get('location')).toBe('/crm');
    const call = kit.calls[0]!;
    expect(call.url).toBe(`${UI}/api/genbot/sso/token`);
    expect(call.init?.method).toBe('POST');
    expect(call.init?.redirect).toBe('manual');
    expect(Object.keys(call.init?.headers ?? {}).map((h) => h.toLowerCase())).not.toContain('origin');
    const body = JSON.parse(String(call.init?.body)) as { code: string; redirect_uri: string; code_verifier: string };
    expect(body).toMatchObject({ code: 'abc', redirect_uri: `${PUBLIC}/api/auth/callback` });
    expect(body.code_verifier.length).toBeGreaterThanOrEqual(43);
    const sc = ok.headers.getSetCookie().find((c) => c.startsWith('aios_session='))!;
    expect(sc).toMatch(/HttpOnly/i);
    expect(sc).toMatch(/SameSite=Lax/i);
    expect(sc).toMatch(/Secure/i);
    expect(sc).toMatch(/Path=\/;/);
    const raw = cookieOf(ok, 'aios_session')!;
    const stored = (await (await corePgOf(kit.db)).selectFrom('auth_sessions').select(['token_hash', 'sso_handle']).executeTakeFirst())!;
    expect(stored.token_hash).toBe(crypto.createHash('sha256').update(raw).digest('hex'));
    expect(stored.token_hash).not.toContain(raw);
    expect(stored.sso_handle).toBe('h-1');
    // phát lại cùng state → từ chối
    expect((await cb(`code=abc&state=${state}`, `aios_sso_state=${state}`)).headers.get('location')).toBe('/login?error=state_invalid');
  });
  it('GenBot lỗi → mã lỗi cố định, không lộ chữ của GenBot', async () => {
    kit.genbot.token = () => json({ code: 'invalid_grant', error: 'lộ <script>' }, 400);
    let state = await start();
    expect((await cb(`code=a&state=${state}`, `aios_sso_state=${state}`)).headers.get('location')).toBe('/login?error=invalid_grant');
    kit.genbot.token = () => json({}, 500);
    state = await start();
    expect((await cb(`code=a&state=${state}`, `aios_sso_state=${state}`)).headers.get('location')).toBe('/login?error=failed');
    const down = await makeKit(undefined, { detectUi: async () => null });
    const login = await down.app.request('/api/auth/login', { headers: TUNNEL });
    const s = new URL(login.headers.get('location')!).searchParams.get('state')!;
    const r = await down.app.request(`/api/auth/callback?code=a&state=${s}`, { headers: { ...TUNNEL, cookie: `aios_sso_state=${s}` } });
    expect(r.headers.get('location')).toBe('/login?error=genbot_down');
  });
});

describe('phiên và kiểm lại với GenBot', () => {
  it('chưa đăng nhập → 401 unauthenticated; có cookie → /me', async () => {
    const r = await req('/api/auth/me', { headers: TUNNEL });
    expect(r.status).toBe(401);
    expect(await r.json()).toMatchObject({ code: 'unauthenticated', login: '/login' });
    expect((await req('/api/crm/contacts', { headers: TUNNEL })).status).toBe(401);
    const cookie = await loginViaTunnel();
    const me = await req('/api/auth/me', { headers: { ...TUNNEL, cookie } });
    expect(await me.json()).toEqual({ user: { kind: 'person', email: 'an@congty.vn', name: 'An', role: 'member' }, local: false, method: 'sso' });
  });
  it('dưới 5 phút không hỏi lại; quá 5 phút hỏi và cập nhật vai trò', async () => {
    const cookie = await loginViaTunnel();
    const before = kit.calls.length;
    kit.clock.t += 4 * 60_000;
    await req('/api/auth/me', { headers: { ...TUNNEL, cookie } });
    expect(kit.calls.length).toBe(before);
    kit.genbot.session = () => json({ active: true, identity: ADMIN });
    kit.clock.t += 2 * 60_000;
    const me = (await (await req('/api/auth/me', { headers: { ...TUNNEL, cookie } })).json()) as { user: { role: string; email: string }; genbotPeopleUrl?: string };
    expect(kit.calls.length).toBe(before + 1);
    expect(kit.calls.at(-1)!.init?.headers).toMatchObject({ authorization: 'Bearer h-1' });
    expect(me.user).toMatchObject({ role: 'admin', email: 'sep@congty.vn' });
    expect(me.genbotPeopleUrl).toContain('genbot.io');
  });
  it('nhiều request cùng lúc chỉ hỏi GenBot một lần', async () => {
    const cookie = await loginViaTunnel();
    const before = kit.calls.length;
    kit.clock.t += 6 * 60_000;
    await Promise.all([1, 2, 3, 4].map(() => req('/api/auth/me', { headers: { ...TUNNEL, cookie } })));
    expect(kit.calls.length).toBe(before + 1);
  });
  it('GenBot báo inactive → xoá phiên, 401', async () => {
    const cookie = await loginViaTunnel();
    kit.genbot.session = () => json({ active: false });
    kit.clock.t += 6 * 60_000;
    const r = await req('/api/auth/me', { headers: { ...TUNNEL, cookie } });
    expect(r.status).toBe(401);
    expect(await (await corePgOf(kit.db)).selectFrom('auth_sessions').selectAll().execute()).toHaveLength(0);
  });
  it('GenBot không trả lời: giữ phiên trong 12 giờ từ lần kiểm gần nhất, sau đó 401 genbot_unreachable', async () => {
    const cookie = await loginViaTunnel();
    kit.genbot.session = () => {
      throw new Error('down');
    };
    kit.clock.t += 6 * 60_000;
    expect((await req('/api/auth/me', { headers: { ...TUNNEL, cookie } })).status).toBe(200);
    kit.clock.t += 11 * 3_600_000;
    expect((await req('/api/auth/me', { headers: { ...TUNNEL, cookie } })).status).toBe(200);
    kit.clock.t += 2 * 3_600_000;
    const r = await req('/api/auth/me', { headers: { ...TUNNEL, cookie } });
    expect(r.status).toBe(401);
    expect(await r.json()).toMatchObject({ code: 'genbot_unreachable' });
  });
  it('AIOS_AUTH_GRACE_HOURS đổi được thời gian giữ', async () => {
    await kit.db.close();
    kit = await makeKit({ AIOS_PUBLIC_URL: PUBLIC, AIOS_GENBOT_PUBLIC_URL: GENBOT_PUBLIC, AIOS_AUTH_GRACE_HOURS: '1' });
    const cookie = await loginViaTunnel();
    kit.genbot.session = () => {
      throw new Error('down');
    };
    kit.clock.t += 2 * 3_600_000;
    expect(((await req('/api/auth/me', { headers: { ...TUNNEL, cookie } })).status)).toBe(401);
  });
  it('phiên hết hạn sau 30 ngày không dùng; dùng thì gia hạn trượt', async () => {
    const cookie = await loginViaTunnel();
    kit.clock.t += 20 * 86_400_000;
    kit.genbot.session = () => json({ active: true, identity: MEMBER });
    expect((await req('/api/auth/me', { headers: { ...TUNNEL, cookie } })).status).toBe(200);
    kit.clock.t += 20 * 86_400_000;
    expect((await req('/api/auth/me', { headers: { ...TUNNEL, cookie } })).status).toBe(200);
    kit.clock.t += 31 * 86_400_000;
    expect((await req('/api/auth/me', { headers: { ...TUNNEL, cookie } })).status).toBe(401);
  });
});

describe('vai trò', () => {
  it('member bị 403 admin_only ở API tiền/khoá/kết nối, admin thì qua', async () => {
    const cookie = await loginViaTunnel();
    for (const [m, p] of [['GET', '/api/connections'], ['GET', '/api/ke-toan/summary'], ['GET', '/api/accounting/summary'], ['POST', '/api/composio/connect'], ['GET', '/api/subscriptions'], ['GET', '/api/mcp-link'], ['POST', '/api/genbot/bots/x/link']] as const) {
      const r = await req(p, { method: m, headers: { ...TUNNEL, cookie, origin: PUBLIC } });
      expect(r.status, `${m} ${p}`).toBe(403);
      expect(await r.json()).toMatchObject({ code: 'admin_only' });
    }
    // việc hằng ngày không bị chặn bởi vai trò
    expect((await req('/api/genbot/frame', { headers: { ...TUNNEL, cookie } })).status).toBe(200);
    expect((await req('/api/genbot/bots', { headers: { ...TUNNEL, cookie } })).status).not.toBe(403);
    // chủ trên máy này là admin
    expect((await req('/api/connections', { headers: LOCAL })).status).not.toBe(403);
  });
  it('admin (theo GenBot) không bị chặn', async () => {
    kit.genbot.token = () => json({ handle: 'h-2', identity: ADMIN });
    const cookie = await loginViaTunnel();
    expect((await req('/api/connections', { headers: { ...TUNNEL, cookie } })).status).not.toBe(403);
  });
  it('policy: GET bình thường của genbot mở, POST link bị chặn', () => {
    expect(isAdminOnly('GET', '/api/genbot/bots')).toBeNull();
    expect(isAdminOnly('POST', '/api/genbot/bots/abc/link')).not.toBeNull();
    expect(isAdminOnly('POST', '/api/genbot/routines/abc/run')).toBeNull();
    expect(isAdminOnly('DELETE', '/api/brain/folders/1')).not.toBeNull();
    expect(isAdminOnly('GET', '/api/brain/folders')).toBeNull();
  });
});

describe('logout', () => {
  it('xoá phiên, báo GenBot (Bearer handle), xoá cookie, rồi 401', async () => {
    const cookie = await loginViaTunnel();
    const r = await req('/api/auth/logout', { method: 'POST', headers: { ...TUNNEL, cookie, origin: PUBLIC } });
    expect(await r.json()).toEqual({ ok: true, local: false });
    const last = kit.calls.at(-1)!;
    expect(last.url).toBe(`${UI}/api/genbot/sso/logout`);
    expect(last.init?.headers).toMatchObject({ authorization: 'Bearer h-1' });
    expect(r.headers.getSetCookie().join(';')).toMatch(/aios_session=;/);
    expect((await req('/api/auth/me', { headers: { ...TUNNEL, cookie } })).status).toBe(401);
  });
  it('chủ trên máy này: local:true', async () => {
    const r = await req('/api/auth/logout', { method: 'POST', headers: LOCAL });
    expect(await r.json()).toEqual({ ok: true, local: true });
  });
});

describe('/api/genbot/frame', () => {
  it('qua tunnel + có AIOS_GENBOT_PUBLIC_URL → địa chỉ công khai', async () => {
    const cookie = await loginViaTunnel();
    const r = await req('/api/genbot/frame', { headers: { ...TUNNEL, cookie } });
    expect(await r.json()).toEqual({ running: true, frameUrl: `${GENBOT_PUBLIC}/` });
  });
  it('qua tunnel + chưa đặt → running:false kèm lý do', async () => {
    const k = await makeKit({ AIOS_PUBLIC_URL: PUBLIC, AIOS_GENBOT_PUBLIC_URL: '' });
    const login = await k.app.request('/api/auth/login', { headers: TUNNEL });
    expect(login.status).toBe(503); // không đăng nhập được thì cũng chưa có phiên; kiểm riêng nhánh frame bằng phiên chèn tay
    const t = k.clock.t;
    await (await corePgOf(k.db))
      .insertInto('auth_sessions')
      .values({ token_hash: crypto.createHash('sha256').update('tok').digest('hex'), kind: 'person', email: 'a@b.c', name: null, role: 'member', sso_handle: 'h', created_at: t, last_seen_at: t, expires_at: t + 1e9, checked_at: t, ip: null, user_agent: null, passcode_id: null })
      .execute();
    const r = await k.app.request('/api/genbot/frame', { headers: { ...TUNNEL, cookie: 'aios_session=tok' } });
    const body = (await r.json()) as { running: boolean; reason?: string };
    expect(body.running).toBe(false);
    expect(body.reason).toContain('AIOS_GENBOT_PUBLIC_URL');
  });
  it('trên máy này không dùng địa chỉ công khai', async () => {
    const r = await req('/api/genbot/frame', { headers: LOCAL });
    expect(((await r.json()) as { frameUrl: string | null }).frameUrl).not.toBe(`${GENBOT_PUBLIC}/`);
  });
});

describe('đăng nhập bằng mã (passcode)', () => {
  const ENV = { AIOS_PUBLIC_URL: PUBLIC, AIOS_GENBOT_PUBLIC_URL: GENBOT_PUBLIC, AIOS_ENCRYPTION_KEY: 'k'.repeat(64) };
  const ORIGIN = { ...TUNNEL, origin: PUBLIC, 'content-type': 'application/json' };
  const fromIp = (ip: string) => ({ ...ORIGIN, 'cf-connecting-ip': ip });
  const post = (path: string, body: unknown, headers: Record<string, string> = ORIGIN) => req(path, { method: 'POST', headers, body: JSON.stringify(body) });
  const admin = (path: string, method: string, body?: unknown) =>
    req(path, { method, headers: { ...LOCAL, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const login = (code: string, headers?: Record<string, string>) => post('/api/auth/passcode', { code, next: '/crm' }, headers);

  beforeEach(async () => {
    await kit.db.close();
    kit = await makeKit(ENV);
  });

  it('options: chưa có mã → passcode false; có mã → true; thiếu khoá hoặc tắt bằng env → không dùng được', async () => {
    expect(await (await req('/api/auth/options', { headers: TUNNEL })).json()).toEqual({ sso: true, passcode: false, password: false, google: false });
    expect((await admin('/api/passcodes', 'POST', { name: 'Lan', role: 'member', code: '123456' })).status).toBe(201);
    expect(await (await req('/api/auth/options', { headers: TUNNEL })).json()).toEqual({ sso: true, passcode: true, password: true, google: false });
    expect((await login('123456')).status).toBe(200);

    await kit.db.close();
    kit = await makeKit({ ...ENV, AIOS_PASSCODE_LOGIN: '0' });
    const list = await (await admin('/api/passcodes', 'GET')).json();
    expect(list).toMatchObject({ available: false });
    expect((await admin('/api/passcodes', 'POST', { name: 'Lan', role: 'member', code: '123456' })).status).toBe(400);

    await kit.db.close();
    kit = await makeKit({ AIOS_PUBLIC_URL: PUBLIC });
    expect((await (await admin('/api/passcodes', 'GET')).json()).available).toBe(false);
  });

  it('đúng mã → phiên thành viên, /me method passcode; sai mã → 401; mã chỉ lưu dạng HMAC', async () => {
    await admin('/api/passcodes', 'POST', { name: 'Lan', role: 'member', code: ' 123456 ' });
    const stored = (await (await corePgOf(kit.db)).selectFrom('auth_passcodes').select('code_hash').executeTakeFirst())!;
    expect(stored.code_hash).not.toContain('123456');
    expect(stored.code_hash).toMatch(/^[0-9a-f]{64}$/);

    const bad = await login('654321');
    expect(bad.status).toBe(401);
    expect(await bad.json()).toMatchObject({ code: 'invalid_code' });

    const ok = await login('123456');
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true, next: '/crm' });
    const cookie = `aios_session=${cookieOf(ok, 'aios_session')}`;
    const me = await (await req('/api/auth/me', { headers: { ...TUNNEL, cookie } })).json();
    expect(me).toMatchObject({ user: { kind: 'person', name: 'Lan', role: 'member', email: null }, local: false, method: 'passcode' });
    // Thành viên không vào được trang quản lý mã.
    expect((await req('/api/passcodes', { headers: { ...TUNNEL, cookie } })).status).toBe(403);
    // Không bao giờ hỏi GenBot cho phiên mã, kể cả quá 5 phút.
    kit.clock.t += 10 * 60_000;
    expect((await req('/api/auth/me', { headers: { ...TUNNEL, cookie } })).status).toBe(200);
    expect(kit.calls.length).toBe(0);
  });

  it('tài khoản + mật khẩu: mã NV/SĐT/email của nhân viên đã cấp mật khẩu → phiên; sai thì cùng một lỗi', async () => {
    const pc = ((await (await admin('/api/passcodes', 'POST', { name: 'Lan', role: 'member', code: 'matkhau-lan' })).json()) as { item: { id: number } }).item;
    await kit.db
            .prepare(`INSERT INTO spa_staff (id, code, user_id, full_name, phone, email, joined_at) VALUES ('st_lan', 'NV-00007', ?, 'Lan', '0901234567', 'lan@x.vn', '2026-01-01')`)
            .run(`passcode:${pc.id}`);
    const pw = (username: string, password: string) => post('/api/auth/password', { username, password, next: '/spa' });

    for (const [u, p] of [['NV-00007', 'sai-mat-khau'], ['khong-co', 'matkhau-lan']] as const) {
      const r = await pw(u, p);
      expect(r.status).toBe(401);
      expect(await r.json()).toMatchObject({ code: 'invalid_credentials' });
    }
    expect((await pw('', 'matkhau-lan')).status).toBe(400);

    for (const u of ['nv-00007', '0901.234.567', 'LAN@x.vn']) {
      const ok = await pw(u, 'matkhau-lan');
      expect(ok.status).toBe(200);
      expect(await ok.json()).toEqual({ ok: true, next: '/spa' });
      const cookie = `aios_session=${cookieOf(ok, 'aios_session')}`;
      expect(await (await req('/api/auth/me', { headers: { ...TUNNEL, cookie } })).json()).toMatchObject({ user: { name: 'Lan' }, method: 'passcode' });
    }

    // Nhân viên bị khoá thì không vào được nữa.
    await kit.db.prepare("UPDATE spa_staff SET status = 'blocked' WHERE id = 'st_lan'").run();
    expect((await pw('NV-00007', 'matkhau-lan')).status).toBe(401);
  });

  it('next lạ bị lọc về /; thiếu Origin qua tunnel bị chặn (CSRF)', async () => {
    await admin('/api/passcodes', 'POST', { name: 'Lan', role: 'member', code: '123456' });
    const r = await post('/api/auth/passcode', { code: '123456', next: '//evil.com' });
    expect((await r.json()).next).toBe('/');
    const noOrigin = await req('/api/auth/passcode', { method: 'POST', headers: { ...TUNNEL, 'content-type': 'application/json' }, body: JSON.stringify({ code: '123456' }) });
    expect(noOrigin.status).toBe(403);
  });

  it('sai 5 lần từ một IP → 429 kể cả khi sau đó nhập đúng; IP khác vẫn thử được; hết 15 phút thì mở lại', async () => {
    await admin('/api/passcodes', 'POST', { name: 'Lan', role: 'member', code: '123456' });
    for (let i = 0; i < 5; i++) expect((await login(`00000${i}`, fromIp('198.51.100.1'))).status).toBe(401);
    const blocked = await login('123456', fromIp('198.51.100.1'));
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toMatchObject({ code: 'rate_limited' });
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await login('123456', fromIp('198.51.100.2'))).status).toBe(200);
    kit.clock.t += 15 * 60_000 + 1;
    expect((await login('123456', fromIp('198.51.100.1'))).status).toBe(200);
  });

  it('sai 20 lần cộng dồn từ nhiều IP → khoá đăng nhập bằng mã cho mọi IP', async () => {
    await admin('/api/passcodes', 'POST', { name: 'Lan', role: 'member', code: '123456' });
    for (let i = 0; i < 20; i++) await login('999999', fromIp(`203.0.113.${i}`));
    expect((await login('123456', fromIp('192.0.2.77'))).status).toBe(429);
  });

  it('quản trị: trùng mã, mã ngắn; đổi vai trò cập nhật phiên; tắt/đổi mã/xoá → đăng xuất người đó', async () => {
    expect(await (await admin('/api/passcodes', 'POST', { name: 'X', role: 'member', code: '12345' })).json()).toMatchObject({ code: 'weak' });
    const created = await (await admin('/api/passcodes', 'POST', { name: 'Lan', role: 'member', code: '123456' })).json();
    expect(created.item).toMatchObject({ name: 'Lan', role: 'member', enabled: true, sessions: 0, lastUsedAt: null });
    expect(created.item).not.toHaveProperty('code');
    expect(await (await admin('/api/passcodes', 'POST', { name: 'Minh', role: 'member', code: '123456' })).json()).toMatchObject({ code: 'duplicate' });

    const id = created.item.id as number;
    const sess = async () => `aios_session=${cookieOf(await login('123456'), 'aios_session')}`;
    const meOf = (cookie: string) => req('/api/auth/me', { headers: { ...TUNNEL, cookie } });

    let cookie = await sess();
    const listed = await (await admin('/api/passcodes', 'GET')).json();
    expect(listed.items[0]).toMatchObject({ id, sessions: 1 });
    await admin(`/api/passcodes/${id}`, 'PATCH', { role: 'admin', name: 'Chị Lan' });
    expect(await (await meOf(cookie)).json()).toMatchObject({ user: { role: 'admin', name: 'Chị Lan' } });

    await admin(`/api/passcodes/${id}`, 'PATCH', { enabled: false });
    expect((await meOf(cookie)).status).toBe(401);
    expect((await login('123456')).status).toBe(403); // không còn mã nào bật
    await admin(`/api/passcodes/${id}`, 'PATCH', { enabled: true });

    cookie = await sess();
    await admin(`/api/passcodes/${id}`, 'PATCH', { code: '777777' });
    expect((await meOf(cookie)).status).toBe(401);
    expect((await login('123456')).status).toBe(401);

    cookie = `aios_session=${cookieOf(await login('777777'), 'aios_session')}`;
    expect((await admin(`/api/passcodes/${id}`, 'DELETE')).status).toBe(200);
    expect((await meOf(cookie)).status).toBe(401);
    expect((await admin(`/api/passcodes/${id}`, 'DELETE')).status).toBe(404);
  });

  it('đăng xuất phiên mã không gọi GenBot', async () => {
    await admin('/api/passcodes', 'POST', { name: 'Lan', role: 'member', code: '123456' });
    const cookie = `aios_session=${cookieOf(await login('123456'), 'aios_session')}`;
    const out = await req('/api/auth/logout', { method: 'POST', headers: { ...ORIGIN, cookie } });
    expect(out.status).toBe(200);
    expect(kit.calls.length).toBe(0);
    expect((await req('/api/auth/me', { headers: { ...TUNNEL, cookie } })).status).toBe(401);
  });
});
