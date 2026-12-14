// Đăng nhập Google cho nhân viên spa khi spa chạy Postgres (đường nối createSpaLogin(..., { spa })).
// Better Auth ghi ba_* vào Postgres (PGlite), hook liên kết nhân viên đi qua pgTeamStore. Chưa bật ở auth/index.ts.
// Luồng OAuth thật của Better Auth; chỉ endpoint token của Google là giả.
import { PGlite } from '@electric-sql/pglite';
import { Kysely, PGliteDialect, sql, type Dialect } from 'kysely';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb } from '../db.js';
import { migrateSpaPg, type SpaPg } from '../modules/spa/db/pg.js';
import { createRealPgSpaDb, SPA_TEST_PG_URL } from '../modules/spa/db/testkit.js';
import type { SpaPgDatabase } from '../modules/spa/db/schema.js';
import { pgTeamStore } from '../modules/spa/team/store.js';
import { createSpaLogin, spaBaPostgresDialect, type SpaLogin } from './better-auth.js';

const WEB = 'http://localhost:5273';
const ENV = {
  GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'test-secret',
  BETTER_AUTH_SECRET: 'x'.repeat(48),
  BETTER_AUTH_URL: WEB,
};

let pglite: PGlite;
let pg: SpaPg;
let sqlite: Awaited<ReturnType<typeof openDb>>;
let login: SpaLogin;
let googleUser: { sub: string; email: string; email_verified: boolean; name: string };

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const fakeIdToken = () =>
  `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: 'https://accounts.google.com', aud: ENV.GOOGLE_CLIENT_ID, ...googleUser, iat: 1, exp: 4_000_000_000 })}.sig`;

function jar(prev: string, res: Response): string {
  const map = new Map(prev ? prev.split('; ').map((kv) => [kv.slice(0, kv.indexOf('=')), kv.slice(kv.indexOf('=') + 1)] as [string, string]) : []);
  for (const sc of res.headers.getSetCookie()) {
    const kv = sc.split(';')[0]!;
    const value = kv.slice(kv.indexOf('=') + 1);
    if (!value || /max-age=0/i.test(sc)) map.delete(kv.slice(0, kv.indexOf('=')));
    else map.set(kv.slice(0, kv.indexOf('=')), value);
  }
  return [...map].map(([k, v]) => `${k}=${v}`).join('; ');
}

async function loginWithGoogle(): Promise<{ cookie: string; location: string }> {
  const start = await login.handler(
    new Request(`${WEB}/api/auth/ba/sign-in/social`, {
      method: 'POST',
      headers: { origin: WEB, 'content-type': 'application/json' },
      body: JSON.stringify({ provider: 'google', callbackURL: '/spa', errorCallbackURL: '/login' }),
    }),
  );
  expect(start.status).toBe(200);
  const google = new URL(((await start.json()) as { url: string }).url);
  let cookie = jar('', start);
  const cb = await login.handler(
    new Request(`${WEB}/api/auth/ba/callback/google?code=abc&state=${google.searchParams.get('state')}`, { headers: { cookie } }),
  );
  expect(cb.status).toBe(302);
  cookie = jar(cookie, cb);
  return { cookie, location: cb.headers.get('location') ?? '' };
}

beforeEach(async () => {
  // Parser MẶC ĐỊNH (timestamptz → Date) cho Better Auth; các cột hook spa đọc chỉ là text/boolean.
  pglite = new PGlite();
  pg = new Kysely<SpaPgDatabase>({ dialect: new PGliteDialect({ pglite }) });
  await migrateSpaPg(pg);
  await pg
    .insertInto('spa_staff')
    .values([
      { id: 'st_tech', code: 'NV901', full_name: 'Lan KTV', phone: '0900000001', email: 'lan.ktv@gmail.com', joined_at: '2026-01-01' },
      { id: 'st_acc', code: 'NV902', full_name: 'Minh', phone: '0900000002', email: 'minh.kt@gmail.com', joined_at: '2026-01-01' },
    ])
    .execute();
  sqlite = openDb(':memory:');
  login = createSpaLogin(sqlite, {
    env: ENV,
    publicOrigin: null,
    spa: { team: pgTeamStore(pg), baDialect: new PGliteDialect({ pglite }) },
  });
  const realFetch = globalThis.fetch;
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith('https://oauth2.googleapis.com/token')) {
      return Response.json({ access_token: 'at', id_token: fakeIdToken(), token_type: 'Bearer', expires_in: 3600, scope: 'openid email profile' });
    }
    if (url.startsWith('https://')) throw new Error(`fetch không mong đợi: ${url}`);
    return realFetch(input, init);
  });
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await pg.destroy();
  await sqlite.close();
});

describe('Better Auth trên Postgres (spa chạy Postgres)', () => {
  it('nhân viên đăng nhập: ba_user/phiên/liên kết/audit nằm ở Postgres, SQLite không có gì', async () => {
    googleUser = { sub: 'g-lan', email: 'Lan.KTV@gmail.com', email_verified: true, name: 'Lan' };
    const { cookie, location } = await loginWithGoogle();
    expect(location).toBe('/spa');
    const staff = await login.sessionStaff(new Headers({ cookie }));
    expect(staff).toMatchObject({ staffId: 'st_tech', email: 'lan.ktv@gmail.com' });
    expect(await pg.selectFrom('spa_staff_login').select(['staff_id', 'email']).execute()).toEqual([{ staff_id: 'st_tech', email: 'lan.ktv@gmail.com' }]);
    expect(await pg.selectFrom('spa_audit_log').select('action').where('action', '=', 'login_link').execute()).toHaveLength(1);
    expect(await pg.selectFrom('ba_session').select('id').execute()).toHaveLength(1);
    expect(await sqlite.prepare('SELECT COUNT(*) AS n FROM ba_user').get()).toEqual({ n: 0 });

    // Khoá nhân viên ở Postgres → phiên không còn dùng được; đăng nhập lại bị chặn.
    await pg.updateTable('spa_staff').set({ status: 'blocked' }).where('id', '=', 'st_tech').execute();
    expect(await login.sessionStaff(new Headers({ cookie }))).toBeNull();
    expect((await loginWithGoogle()).location).toMatch(/^\/login\?error=staff_blocked/);
  });

  it('người lạ bị từ chối, không tạo ba_user', async () => {
    googleUser = { sub: 'g-x', email: 'la@gmail.com', email_verified: true, name: 'Lạ' };
    const { location } = await loginWithGoogle();
    expect(location).toMatch(/^\/login\?error=not_staff/);
    expect(await pg.selectFrom('ba_user').select('id').execute()).toHaveLength(0);
  });

  it('huỷ liên kết qua store xoá tài khoản + phiên ở Postgres', async () => {
    googleUser = { sub: 'g-lan', email: 'lan.ktv@gmail.com', email_verified: true, name: 'Lan' };
    const { cookie } = await loginWithGoogle();
    expect(await pgTeamStore(pg).unlinkGoogle('st_tech', 'st_acc')).toBe(true);
    expect(await login.sessionStaff(new Headers({ cookie }))).toBeNull();
    expect(await pg.selectFrom('ba_user').select('id').execute()).toHaveLength(0);
  });
});

describe.skipIf(!SPA_TEST_PG_URL)('Better Auth trên Postgres thật (pool riêng, nhiều kết nối)', () => {
  it('hook liên kết chạy trên kết nối khác vẫn thấy ba_user vừa tạo; đăng nhập trọn vẹn', async () => {
    const real = await createRealPgSpaDb(4);
    const dialect: Dialect = spaBaPostgresDialect(real.url);
    const ba = new Kysely<unknown>({ dialect });
    try {
      await real.db.insertInto('spa_staff').values({ id: 'st_tech', code: 'NV901', full_name: 'Lan', phone: '0900000001', email: 'lan.ktv@gmail.com', joined_at: '2026-01-01' }).execute();
      login = createSpaLogin(sqlite, { env: ENV, publicOrigin: null, spa: { team: pgTeamStore(real.db), baDialect: dialect } });
      googleUser = { sub: 'g-lan', email: 'lan.ktv@gmail.com', email_verified: true, name: 'Lan' };
      const { cookie, location } = await loginWithGoogle();
      expect(location).toBe('/spa');
      expect(await login.sessionStaff(new Headers({ cookie }))).toMatchObject({ staffId: 'st_tech' });
    } finally {
      await ba.destroy();
      await real.dispose();
    }
  });
});
