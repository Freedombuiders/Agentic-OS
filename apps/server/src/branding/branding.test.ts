import os from 'node:os';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_APP_NAME } from '@aios/shared';
import { createApp } from '../app.js';
import { openDb } from '../db.js';
import { getBranding, setAppName } from './service.js';

const PUBLIC = 'https://os.congty.vn';
const LOCAL = { host: '127.0.0.1:4480' };
// Như Cloudflare Tunnel gửi: người ngoài chưa đăng nhập.
const TUNNEL = { host: 'os.congty.vn', 'cf-ray': 'abc', 'cf-connecting-ip': '203.0.113.9', origin: PUBLIC };

let db: Awaited<ReturnType<typeof openDb>>;
let app: Awaited<ReturnType<typeof createApp>>;
beforeEach(async () => {
  db = openDb(':memory:');
  app = await createApp({
      ctx: { db, dataDir: os.tmpdir(), log: () => {} },
      auth: { env: { AIOS_PUBLIC_URL: PUBLIC }, peerAddress: () => '127.0.0.1', fetch: (async () => new Response('{}', { status: 500 })) as typeof fetch },
    });
});
afterEach(async () => await db.close());

const put = (body: unknown, headers: Record<string, string> = LOCAL) =>
  app.request('/api/branding', { method: 'PUT', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
const get = async (headers: Record<string, string> = LOCAL) => (await app.request('/api/branding', { headers })).json();

describe('branding service', () => {
  it('chưa đặt thì trả tên mặc định', () => {
    expect(getBranding(db)).toEqual({ appName: DEFAULT_APP_NAME, isDefault: true });
  });
  it('lưu, gộp khoảng trắng, xoá thì về mặc định', () => {
    expect(setAppName(db, '  Lenxy   SPA OS ')).toEqual({ appName: 'Lenxy SPA OS', isDefault: false });
    expect(getBranding(db).appName).toBe('Lenxy SPA OS');
    expect(setAppName(db, '   ')).toEqual({ appName: DEFAULT_APP_NAME, isDefault: true });
    setAppName(db, 'X');
    expect(setAppName(db, null).isDefault).toBe(true);
  });
});

describe('/api/branding', () => {
  it('GET trả mặc định, PUT lưu rồi GET đọc lại tên mới', async () => {
    expect(await get()).toEqual({ appName: DEFAULT_APP_NAME, isDefault: true });
    const r = await put({ appName: 'Lenxy SPA OS' });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ appName: 'Lenxy SPA OS', isDefault: false });
    expect(await get()).toEqual({ appName: 'Lenxy SPA OS', isDefault: false });
    expect((await put({ appName: '' })).status).toBe(200);
    expect(await get()).toEqual({ appName: DEFAULT_APP_NAME, isDefault: true });
  });

  it('từ chối tên quá dài hoặc sai kiểu', async () => {
    expect((await put({ appName: 'x'.repeat(61) })).status).toBe(400);
    expect((await put({ appName: 5 })).status).toBe(400);
    expect((await put({})).status).toBe(400);
  });

  it('GET đọc được khi chưa đăng nhập (trang đăng nhập), PUT thì không', async () => {
    setAppName(db, 'Lenxy SPA OS');
    const r = await app.request('/api/branding', { headers: TUNNEL });
    expect(r.status).toBe(200);
    expect(((await r.json()) as { appName: string }).appName).toBe('Lenxy SPA OS');
    expect((await put({ appName: 'Hack' }, TUNNEL)).status).toBe(401);
    expect(getBranding(db).appName).toBe('Lenxy SPA OS');
  });
});
