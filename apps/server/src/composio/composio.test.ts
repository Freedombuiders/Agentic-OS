import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { openDb } from '../db.js';
import { createCipher } from '../crypto.js';
import type { ServerContext } from '../context.js';
import { createComposio, ComposioError } from './client.js';
import { ComposioService } from './service.js';
import { composioRoutes } from './routes.js';
import { getComposioService } from './service.js';

const KEY = 'ak_secretKEY1234';
const j = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status });
function fakeFetch(exec?: (slug: string, body: any) => Response): typeof fetch {
  return (async (url: any, init: any) => {
    if (init.headers['x-api-key'] !== KEY) return new Response('no', { status: 401 });
    const u = String(url);
    if (u.includes('/connected_accounts')) {
      return j({ items: [
        { id: 'ca_1', toolkit: { slug: 'facebook' }, status: 'ACTIVE', alias: 'Trà Sen', created_at: '2026-01-01' },
        { id: 'ca_2', toolkit: { slug: 'gmail' }, status: 'ACTIVE' },
      ], next_cursor: null });
    }
    const slug = decodeURIComponent(u.split('/tools/execute/')[1] ?? '');
    return exec ? exec(slug, JSON.parse(init.body)) : j({ data: { ok: 1 }, successful: true, error: null });
  }) as typeof fetch;
}

function setup(f: typeof fetch = fakeFetch()) {
  const db = openDb(':memory:');
  const ctx: ServerContext = { db, dataDir: '/tmp', log: () => {} };
  const svc = new ComposioService(ctx, { fetch: f, cipher: createCipher('k') });
  const app = new Hono();
  // routes dùng getComposioService; đăng ký bản có fetch giả trước.
  getComposioService(ctx, { fetch: f, cipher: createCipher('k') });
  app.route('/api/composio', composioRoutes(ctx));
  void svc;
  return { db, app };
}
const put = (app: Hono, k: string) => app.request('/api/composio/connection', { method: 'PUT', body: JSON.stringify({ apiKey: k }) });

describe('composio', () => {
  it('khoá không lộ trong mọi phản hồi, lưu mã hoá', async () => {
    const { app, db } = setup();
    expect((await (await app.request('/api/composio/connection')).json()).connection.connected).toBe(false);
    const r = await put(app, KEY);
    const t = await r.text();
    expect(r.status).toBe(200);
    expect(t).not.toContain(KEY);
    expect(JSON.parse(t).connection.keyLast4).toBe('1234');
    const acc = await (await app.request('/api/composio/accounts')).text();
    expect(acc).not.toContain(KEY);
    expect(JSON.parse(acc).accounts[0]).toMatchObject({ id: 'ca_1', toolkit: 'facebook', label: 'Trà Sen' });
    const stored = (db.prepare("SELECT value FROM settings WHERE key='composio.api_key'").get() as any).value;
    expect(stored).not.toContain(KEY);
    const del = await (await app.request('/api/composio/connection', { method: 'DELETE' })).json();
    expect(del.connection.connected).toBe(false);
  });
  it('key sai → 400 tiếng Việt, không lưu', async () => {
    const { app } = setup();
    const r = await put(app, 'ak_wrong_key_zzz');
    expect(r.status).toBe(400);
    expect((await r.json()).error).toMatch(/không hợp lệ/);
    expect((await (await app.request('/api/composio/connection')).json()).connection.connected).toBe(false);
  });
  it('allowlist từ chối tool ghi, cho tool đọc', async () => {
    const { app } = setup();
    await put(app, KEY);
    const post = (slug: string) => app.request('/api/composio/try', { method: 'POST', body: JSON.stringify({ slug, connectedAccountId: 'ca_1', arguments: {} }) });
    expect((await post('FACEBOOK_CREATE_POST')).status).toBe(400);
    const ok = await post('FACEBOOK_GET_PAGE_POSTS');
    expect(ok.status).toBe(200);
    expect((await ok.json()).data).toEqual({ ok: 1 });
  });
  it('successful=false → lỗi tool; 401 → auth', async () => {
    const f = fakeFetch(() => j({ data: {}, successful: false, error: 'hết quyền' }));
    await expect(createComposio({ apiKey: KEY, fetch: f }).execute('X', {}, { connectedAccountId: 'c' })).rejects.toMatchObject({ kind: 'tool', message: 'hết quyền' });
    await expect(createComposio({ apiKey: 'bad', fetch: f }).listConnectedAccounts()).rejects.toMatchObject({ kind: 'auth' });
    const f429 = (async () => new Response('', { status: 429 })) as unknown as typeof fetch;
    await expect(createComposio({ apiKey: KEY, fetch: f429 }).listConnectedAccounts()).rejects.toBeInstanceOf(ComposioError);
  });
});

describe('composio connect', () => {
  function rec() {
    const calls: { method: string; url: string; body: any }[] = [];
    const f = (async (url: any, init: any) => {
      const u = String(url); const method = init.method ?? 'GET';
      calls.push({ method, url: u, body: init.body ? JSON.parse(init.body) : null });
      if (u.includes('/auth_configs') && method === 'GET') return j({ items: [] });
      if (u.endsWith('/auth_configs')) return j({ auth_config: { id: 'ac_1' } });
      if (u.endsWith('/connected_accounts/link')) return j({ redirect_url: 'https://connect.example/x', connected_account_id: 'ca_9' });
      if (method === 'DELETE') return new Response('', { status: 200 });
      if (u.includes('/connected_accounts/ca_9')) return j({ id: 'ca_9', status: 'ACTIVE', toolkit: { slug: 'facebook' } });
      return j({ items: [], next_cursor: null });
    }) as typeof fetch;
    return { f, calls };
  }
  const post = (app: Hono, toolkit: string, base = 'http://127.0.0.1:4480') =>
    app.request(`${base}/api/composio/connect`, { method: 'POST', body: JSON.stringify({ toolkit }) });

  it('không có key → 400', async () => {
    const { app } = setup(rec().f);
    const r = await post(app, 'facebook');
    expect(r.status).toBe(400);
    expect((await r.json()).error).toBe('Chưa nhập API key Composio.');
  });
  it('tạo auth config một lần, link có user_id ổn định + callback local', async () => {
    const { f, calls } = rec();
    const { app } = setup(f);
    await put(app, KEY);
    const r1 = await post(app, 'facebook');
    const t = await r1.text();
    expect(r1.status).toBe(200);
    expect(JSON.parse(t)).toEqual({ redirectUrl: 'https://connect.example/x', connectedAccountId: 'ca_9' });
    expect(t).not.toContain(KEY);
    await post(app, 'facebook');
    expect(calls.filter((c) => c.method === 'POST' && c.url.endsWith('/auth_configs')).length).toBe(1);
    expect(calls.find((c) => c.url.endsWith('/auth_configs'))!.body).toEqual({ toolkit: { slug: 'facebook' }, auth_config: { type: 'use_composio_managed_auth' } });
    const links = calls.filter((c) => c.url.endsWith('/connected_accounts/link'));
    expect(links.length).toBe(2);
    expect(links[0]!.body.auth_config_id).toBe('ac_1');
    expect(links[0]!.body.user_id).toMatch(/^founder-os-[0-9a-f]{12}$/);
    expect(links[1]!.body.user_id).toBe(links[0]!.body.user_id);
    expect(links[0]!.body.callback_url).toBe('http://127.0.0.1:4480/api/composio/callback');
  });
  it('từ chối origin lạ và toolkit ngoài danh sách', async () => {
    const { app } = setup(rec().f);
    await put(app, KEY);
    expect((await post(app, 'facebook', 'http://evil.example')).status).toBe(400);
    expect((await post(app, 'tiktok')).status).toBe(400);
    expect((await post(app, 'gmail')).status).toBe(400);
  });
  it('trạng thái và ngắt gọi đúng endpoint', async () => {
    const { f, calls } = rec();
    const { app } = setup(f);
    await put(app, KEY);
    expect((await (await app.request('/api/composio/connect/ca_9')).json()).status).toBe('ACTIVE');
    expect((await app.request('/api/composio/accounts/ca_9', { method: 'DELETE' })).status).toBe(200);
    expect(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/connected_accounts/ca_9'))).toBe(true);
  });
  it('trang callback escape HTML', async () => {
    const { app } = setup(rec().f);
    const r = await app.request('/api/composio/callback?status=failed&error=' + encodeURIComponent('<script>alert(1)</script>') + '&connected_account_id=' + encodeURIComponent('</script><b>'));
    const h = await r.text();
    expect(h).not.toContain('<script>alert(1)');
    expect(h).toContain('&lt;script&gt;');
    expect(h).not.toContain('</script><b>');
  });
});
