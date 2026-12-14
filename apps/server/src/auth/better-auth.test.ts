// Đăng nhập Google cho nhân viên spa (better-auth.ts). Chạy trọn luồng OAuth thật của Better Auth;
// chỉ endpoint token của Google là giả (fetch bị thay), id_token tự dựng nên không gọi Google thật.
import os from 'node:os';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { openDb } from '../db.js';

const WEB = 'http://localhost:5273';
const ENV = {
  GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'test-secret',
  BETTER_AUTH_SECRET: 'x'.repeat(48),
  BETTER_AUTH_URL: WEB,
  // Tắt "trình duyệt trên máy này là chủ" để thấy rõ 401 khi chưa đăng nhập.
  AIOS_LOCAL_TRUST: '0',
};

let db: Awaited<ReturnType<typeof openDb>>;
let app: Awaited<ReturnType<typeof createApp>>;
/** Người Google giả sẽ "đăng nhập" ở lượt callback tới. */
let googleUser: { sub: string; email: string; email_verified: boolean; name: string };

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const fakeIdToken = () =>
  `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: 'https://accounts.google.com', aud: ENV.GOOGLE_CLIENT_ID, ...googleUser, iat: 1, exp: 4_000_000_000 })}.sig`;

beforeEach(async () => {
  db = openDb(':memory:');
  app = await createApp({ ctx: { db, dataDir: os.tmpdir(), log: () => {} }, auth: { env: ENV, peerAddress: () => '127.0.0.1' } });
  const realFetch = globalThis.fetch;
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith('https://oauth2.googleapis.com/token')) {
      return Response.json({ access_token: 'at', id_token: fakeIdToken(), token_type: 'Bearer', expires_in: 3600, scope: 'openid email profile' });
    }
    if (url.startsWith('https://')) throw new Error(`fetch không mong đợi: ${url}`);
    return realFetch(input, init);
  });
  await db.prepare(
        `INSERT INTO spa_staff (id, code, full_name, phone, email, joined_at) VALUES
       ('st_tech', 'NV901', 'Lan KTV', '0900000001', 'lan.ktv@gmail.com', CURRENT_DATE),
       ('st_acc',  'NV902', 'Minh Kế toán', '0900000002', 'minh.kt@gmail.com', CURRENT_DATE)`,
      ).run();
  await db.prepare("INSERT INTO spa_staff_role (staff_id, role_id) VALUES ('st_tech', 'role_tech'), ('st_acc', 'role_accountant')").run();
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await db.close();
});

/** Gom Set-Cookie thành header Cookie (bỏ cookie đã xoá). */
function jar(prev: string, res: Response): string {
  const map = new Map(prev ? prev.split('; ').map((kv) => [kv.slice(0, kv.indexOf('=')), kv.slice(kv.indexOf('=') + 1)] as [string, string]) : []);
  for (const sc of res.headers.getSetCookie()) {
    const kv = sc.split(';')[0]!;
    const name = kv.slice(0, kv.indexOf('='));
    const value = kv.slice(kv.indexOf('=') + 1);
    if (!value || /max-age=0/i.test(sc)) map.delete(name);
    else map.set(name, value);
  }
  return [...map].map(([k, v]) => `${k}=${v}`).join('; ');
}

const get = (path: string, cookie = '') => app.request(`${WEB}${path}`, { headers: { host: 'localhost:5273', ...(cookie ? { cookie } : {}) } });

/** Bấm "Đăng nhập bằng Google" rồi Google trả về. Trả cookie sau cùng và chỗ bị chuyển tới. */
async function loginWithGoogle(): Promise<{ cookie: string; location: string }> {
  const start = await app.request(`${WEB}/api/auth/ba/sign-in/social`, {
    method: 'POST',
    headers: { host: 'localhost:5273', origin: WEB, 'content-type': 'application/json' },
    body: JSON.stringify({ provider: 'google', callbackURL: '/spa', errorCallbackURL: '/login' }),
  });
  expect(start.status).toBe(200);
  const { url } = (await start.json()) as { url: string };
  const google = new URL(url);
  expect(google.origin).toBe('https://accounts.google.com');
  expect(google.searchParams.get('redirect_uri')).toBe(`${WEB}/api/auth/ba/callback/google`);
  let cookie = jar('', start);
  const cb = await get(`/api/auth/ba/callback/google?code=abc&state=${google.searchParams.get('state')}`, cookie);
  expect(cb.status).toBe(302);
  cookie = jar(cookie, cb);
  return { cookie, location: cb.headers.get('location') ?? '' };
}

describe('đăng nhập Google cho nhân viên spa', () => {
  it('chưa đăng nhập: /api/spa trả 401', async () => {
    const res = await get('/api/spa/customers');
    expect(res.status).toBe(401);
  });

  it('/api/auth/options báo có Google', async () => {
    const res = await get('/api/auth/options');
    expect(((await res.json()) as { google: boolean }).google).toBe(true);
  });

  it('email không có trong spa_staff bị từ chối, không tạo tài khoản', async () => {
    googleUser = { sub: 'g-stranger', email: 'la@gmail.com', email_verified: true, name: 'Người lạ' };
    const { cookie, location } = await loginWithGoogle();
    expect(location).toMatch(/^\/login\?error=not_staff/);
    expect(((await db.prepare('SELECT COUNT(*) AS n FROM ba_user').get()) as { n: number }).n).toBe(0);
    expect((await get('/api/spa/customers', cookie)).status).toBe(401);
  });

  it('email Google chưa xác minh bị từ chối', async () => {
    googleUser = { sub: 'g-lan', email: 'lan.ktv@gmail.com', email_verified: false, name: 'Lan' };
    const { location } = await loginWithGoogle();
    expect(location).toMatch(/^\/login\?error=email_unverified/);
  });

  it('KTV đăng nhập: liên kết + audit, chỉ có quyền của nhóm KTV, không vào được phần khác của AIOS', async () => {
    googleUser = { sub: 'g-lan', email: 'Lan.KTV@gmail.com', email_verified: true, name: 'Lan' };
    const { cookie, location } = await loginWithGoogle();
    expect(location).toBe('/spa');

    const link = await db.prepare('SELECT staff_id, email FROM spa_staff_login').all();
    expect(link).toEqual([{ staff_id: 'st_tech', email: 'lan.ktv@gmail.com' }]);
    expect(await db.prepare("SELECT actor_id FROM spa_audit_log WHERE action = 'login_link'").all()).toEqual([{ actor_id: 'st_tech' }]);

    const me = (await (await get('/api/auth/me', cookie)).json()) as { method: string; user: { email: string; role: string } };
    expect(me).toMatchObject({ method: 'google', user: { email: 'lan.ktv@gmail.com', role: 'member' } });

    expect((await get('/api/spa/customers', cookie)).status).toBe(200); // customer.list: KTV có
    expect((await get('/api/spa/roles', cookie)).status).toBe(403); // role.view: KTV không có
    const del = await app.request(`${WEB}/api/spa/staff/st_acc/google`, { method: 'DELETE', headers: { host: 'localhost:5273', origin: WEB, cookie } });
    expect(del.status).toBe(403); // staff.edit: KTV không có

    const crm = await get('/api/crm/contacts', cookie);
    expect(crm.status).toBe(403);
    expect(((await crm.json()) as { code: string }).code).toBe('spa_only');

    // Màn Đội ngũ thấy đã liên kết.
    const staff = (await (await get('/api/spa/staff', cookie)).json()) as { items: { id: string; google_email: string | null }[] };
    expect(staff.items.find((s) => s.id === 'st_tech')?.google_email).toBe('lan.ktv@gmail.com');
    expect(staff.items.find((s) => s.id === 'st_acc')?.google_email).toBeNull();
  });

  it('nhân viên bị khoá sau khi đăng nhập: request kế tiếp 401, đăng nhập lại bị từ chối', async () => {
    googleUser = { sub: 'g-lan', email: 'lan.ktv@gmail.com', email_verified: true, name: 'Lan' };
    const { cookie } = await loginWithGoogle();
    expect((await get('/api/spa/customers', cookie)).status).toBe(200);
    await db.prepare("UPDATE spa_staff SET status = 'blocked' WHERE id = 'st_tech'").run();
    expect((await get('/api/spa/customers', cookie)).status).toBe(401);
    const again = await loginWithGoogle();
    expect(again.location).toMatch(/^\/login\?error=staff_blocked/);
  });

  it('đổi email trong hồ sơ không làm phiên nhảy sang người khác', async () => {
    googleUser = { sub: 'g-lan', email: 'lan.ktv@gmail.com', email_verified: true, name: 'Lan' };
    await loginWithGoogle();
    // Kế toán bị đặt nhầm email của Lan: Lan vẫn là KTV vì đã có liên kết.
    await db.prepare("UPDATE spa_staff SET email = 'x@gmail.com' WHERE id = 'st_tech'").run();
    await db.prepare("UPDATE spa_staff SET email = 'lan.ktv@gmail.com' WHERE id = 'st_acc'").run();
    const { cookie } = await loginWithGoogle();
    expect((await get('/api/spa/roles', cookie)).status).toBe(403);
  });

  it('đăng xuất xoá phiên Google', async () => {
    googleUser = { sub: 'g-lan', email: 'lan.ktv@gmail.com', email_verified: true, name: 'Lan' };
    let { cookie } = await loginWithGoogle();
    const out = await app.request(`${WEB}/api/auth/logout`, { method: 'POST', headers: { host: 'localhost:5273', origin: WEB, cookie } });
    expect(out.status).toBe(200);
    expect(((await db.prepare('SELECT COUNT(*) AS n FROM ba_session').get()) as { n: number }).n).toBe(0);
    cookie = jar(cookie, out);
    expect((await get('/api/spa/customers', cookie)).status).toBe(401);
  });

  it('quản trị huỷ liên kết: phiên của nhân viên mất ngay, có audit', async () => {
    googleUser = { sub: 'g-lan', email: 'lan.ktv@gmail.com', email_verified: true, name: 'Lan' };
    const lan = await loginWithGoogle();
    await db.prepare("INSERT INTO spa_staff_role (staff_id, role_id) VALUES ('st_acc', 'role_admin')").run();
    googleUser = { sub: 'g-minh', email: 'minh.kt@gmail.com', email_verified: true, name: 'Minh' };
    const minh = await loginWithGoogle();
    const del = await app.request(`${WEB}/api/spa/staff/st_tech/google`, { method: 'DELETE', headers: { host: 'localhost:5273', origin: WEB, cookie: minh.cookie } });
    expect(del.status).toBe(200);
    expect((await get('/api/spa/customers', lan.cookie)).status).toBe(401);
    expect(await db.prepare("SELECT actor_id FROM spa_audit_log WHERE action = 'login_unlink'").all()).toEqual([{ actor_id: 'st_acc' }]);
  });
});

describe('khi thiếu cấu hình Google', () => {
  it('route Better Auth trả 404 và options báo google: false', async () => {
    const db2 = openDb(':memory:');
    const app2 = await createApp({ ctx: { db: db2, dataDir: os.tmpdir(), log: () => {} }, auth: { env: { AIOS_LOCAL_TRUST: '0' }, peerAddress: () => '127.0.0.1' } });
    const opt = await app2.request('http://localhost:5273/api/auth/options', { headers: { host: 'localhost:5273' } });
    expect(((await opt.json()) as { google: boolean }).google).toBe(false);
    const r = await app2.request('http://localhost:5273/api/auth/ba/sign-in/social', {
      method: 'POST',
      headers: { host: 'localhost:5273', origin: WEB, 'content-type': 'application/json' },
      body: JSON.stringify({ provider: 'google', callbackURL: '/spa' }),
    });
    expect(r.status).toBe(404);
    await db2.close();
  });
});
