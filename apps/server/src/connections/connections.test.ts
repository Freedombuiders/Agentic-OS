import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { openDb } from '../db.js';
import { createCipher } from '../crypto.js';
import type { ServerContext } from '../context.js';
import { McpHttpError, type CallToolResult, type McpClientPool, type McpTarget, type OAuthBlob, type RemoteTool } from './net-types.js';
import { corePgOf } from '../pg/core.js';
import { tableOf } from '../pg/cached-table.js';
import { ConnectionsService, getConnectionsService, shapeResult, ConnectionsError, type OAuthDeps } from './service.js';
import { connectionsRoutes } from './routes.js';
import { handleMessage } from '../mcp/protocol.js';
import { settingsOf } from '../pg/settings.js';

const tool = (name: string, extra: Partial<RemoteTool> = {}): RemoteTool => ({ name, description: `desc ${name}`, inputSchema: { type: 'object' }, ...extra });

function fakes(opts: { tools?: RemoteTool[]; goodKey?: string; serverName?: string } = {}) {
  const log: Array<{ op: string; target: McpTarget; name?: string; args?: unknown }> = [];
  let token = 'tok1';
  let callResult: CallToolResult = { content: [{ type: 'text', text: '{"a": 1}' }] };
  const state = { expireOnce: false, closed: [] as string[] };
  const pool: McpClientPool = {
    async listTools(t) {
      log.push({ op: 'list', target: t });
      if (opts.goodKey && t.headers?.Authorization !== `Bearer ${opts.goodKey}` && !t.headers?.Authorization?.startsWith('Bearer tok')) throw new McpHttpError('no', 401);
      return { serverName: opts.serverName ?? '', tools: opts.tools ?? [tool('search'), tool('create_page'), tool('delete_page')] };
    },
    async callTool(t, name, args) {
      log.push({ op: 'call', target: t, name, args });
      if (state.expireOnce && t.headers?.Authorization === 'Bearer tok1') { state.expireOnce = false; throw new McpHttpError('expired', 401); }
      return callResult;
    },
    async close(k) { state.closed.push(k); },
    async closeAll() {},
  };
  const oauth: OAuthDeps = {
    async beginSignIn(input) {
      return { authorizeUrl: `https://auth.example/authorize?redirect=${encodeURIComponent(input.redirectUri)}`, pending: { state: 'st1', codeVerifier: 'v', blob: { redirectUri: input.redirectUri } as OAuthBlob } };
    },
    async finishSignIn() { return { accessToken: token, refreshToken: 'r1', expiresAt: Date.now() + 3600_000 } as OAuthBlob; },
    async refreshToken(b) { token = 'tok2'; return { ...b, accessToken: 'tok2', expiresAt: Date.now() + 3600_000 }; },
    needsRefresh: () => false,
  };
  const probe = async (url: string) => ({ ok: true, kind: (url.includes('oauth') ? 'oauth' : url.includes('key') ? 'key' : 'open') as 'open', name: 'Demo', status: 200, error: '' });
  return { pool, oauth, probe, log, state, setResult: (r: CallToolResult) => { callResult = r; } };
}

function setup(o: Parameters<typeof fakes>[0] = {}) {
  const f = fakes(o);
  const db = openDb(':memory:');
  const ctx: ServerContext = { db, dataDir: '/tmp', log: () => {} };
  const svc = getConnectionsService(ctx, { pool: f.pool, probe: f.probe as never, oauth: f.oauth, cipher: createCipher('k') });
  return { f, db, ctx, svc };
}

const J = { 'Content-Type': 'application/json' };

describe('connections', () => {
  it('tạo từ mẫu apikey: key đúng lưu, key sai không lưu', async () => {
    const { svc, db } = setup({ goodKey: 'ghp_good' });
    await expect(svc.create({ connectorId: 'github', fields: { token: 'bad' } })).rejects.toThrow(/Key bị từ chối/);
    expect(svc.list()).toHaveLength(0);
    await expect(svc.create({ connectorId: 'github', fields: {} })).rejects.toThrow(/Thiếu/);
    const r = await svc.create({ connectorId: 'github', fields: { token: 'ghp_good' } });
    expect(r.connection).toMatchObject({ status: 'ok', slug: 'github', isDefault: true, perm: 'readonly', toolCount: 3, savedFields: ['token'] });
    expect(JSON.stringify(r)).not.toContain('ghp_good');
    expect(tableOf<{ id: string; secret_enc: string }>(db, 'connections', 'id').all()[0]!.secret_enc).not.toContain('ghp_good');
    await expect(svc.create({ connectorId: 'khong-co' })).rejects.toThrow(ConnectionsError);
  });

  it('slug duy nhất, kết nối đầu của mẫu là mặc định', async () => {
    const { svc } = setup();
    const a = await svc.create({ connectorId: 'context7' });
    const b = await svc.create({ connectorId: 'context7' });
    expect(a.connection.slug).toBe('context7');
    expect(b.connection.slug).toBe('context7_2');
    expect(a.connection.isDefault).toBe(true);
    expect(b.connection.isDefault).toBe(false);
  });

  it('oauth: needs_signin + signInUrl, finishOAuth → ok', async () => {
    const { svc } = setup();
    const r = await svc.create({ connectorId: 'notion', redirectBase: 'https://evil.com' });
    expect(r.connection.status).toBe('needs_signin');
    expect(r.signInUrl).toContain(encodeURIComponent('http://127.0.0.1:4480/api/connections/oauth/callback'));
    const bad = await svc.finishOAuth('nope', 'c');
    expect(bad.ok).toBe(false);
    const done = await svc.finishOAuth('st1', 'code');
    expect(done).toMatchObject({ id: r.connection.id, ok: true });
    expect(svc.get(r.connection.id).status).toBe('ok');
    const ok = await svc.create({ connectorId: 'linear', redirectBase: 'http://localhost:5273' });
    expect(ok.signInUrl).toContain(encodeURIComponent('http://localhost:5273/'));
  });

  it('link tự thêm: open / oauth / key', async () => {
    const { svc } = setup({ serverName: 'Server Demo' });
    const open = await svc.create({ url: 'https://mcp.open.dev/mcp' });
    expect(open.connection).toMatchObject({ status: 'ok', authType: 'none', name: 'Demo', accountLabel: 'Server Demo' });
    const oa = await svc.create({ url: 'https://mcp.oauth.dev/mcp' });
    expect(oa.connection.authType).toBe('oauth');
    expect(oa.signInUrl).toBeTruthy();
    await expect(svc.create({ url: 'https://mcp.key.dev/mcp' })).rejects.toThrow('Máy chủ cần API key: dán key vào ô API key.');
    await expect(svc.create({})).rejects.toThrow(/link/);
  });

  async function withGate(perm: 'readonly' | 'draft' | 'full' = 'readonly') {
    const s = setup({ tools: [tool('COMPOSIO_SEARCH_TOOLS'), tool('COMPOSIO_MULTI_EXECUTE_TOOL'), tool('COMPOSIO_REMOTE_BASH_TOOL'), tool('COMPOSIO_MANAGE_CONNECTIONS')] });
    const c = await s.svc.create({ connectorId: 'composio' });
    await s.svc.finishOAuth('st1', 'x');
    await s.svc.update(c.connection.id, { perm });
    return { ...s, id: c.connection.id };
  }

  it('hubToolList lọc theo quyền', async () => {
    const { svc, id } = await withGate('readonly');
    expect(svc.hubToolList().map((t) => t.name).sort()).toEqual(['composio__COMPOSIO_MULTI_EXECUTE_TOOL', 'composio__COMPOSIO_SEARCH_TOOLS']);
    await svc.update(id, { perm: 'draft' });
    expect(svc.hubToolList().map((t) => t.name)).toContain('composio__COMPOSIO_MANAGE_CONNECTIONS');
    await svc.update(id, { perm: 'full', blockedTools: ['COMPOSIO_SEARCH_TOOLS'] });
    const names = svc.hubToolList().map((t) => t.name);
    expect(names).toContain('composio__COMPOSIO_REMOTE_BASH_TOOL');
    expect(names).not.toContain('composio__COMPOSIO_SEARCH_TOOLS');
    expect(svc.hubToolList()[0]!.description.startsWith('[Composio] ')).toBe(true);
    await svc.update(id, { enabled: false });
    expect(svc.hubToolList()).toHaveLength(0);
  });

  it('tool bị chặn: lỗi tiếng Việt và ghi nhật ký allowed=0', async () => {
    const { svc, id, f } = await withGate('readonly');
    const r = await svc.callHubTool('composio__COMPOSIO_REMOTE_BASH_TOOL', {}, 'bot');
    expect(r!.isError).toBe(true);
    expect((r!.content[0] as any).text).toBe('Bị chặn: kết nối "Composio" đang ở mức Chỉ đọc, công cụ "COMPOSIO_REMOTE_BASH_TOOL" thuộc nhóm Nguy hiểm. Chủ đổi quyền ở AIOS › Kết nối.');
    expect(f.log.some((l) => l.op === 'call')).toBe(false);
    expect((await svc.calls(id))[0]).toMatchObject({ tool: 'COMPOSIO_REMOTE_BASH_TOOL', allowed: false, ok: false });
    expect(await svc.callHubTool('khong__co', {}, 'bot')).toBeNull();
  });

  it('argRules: multi-execute phân loại theo từng hành động', async () => {
    const { svc, f } = await withGate('readonly');
    const get = await svc.callHubTool('composio__COMPOSIO_MULTI_EXECUTE_TOOL', { tools: [{ tool_slug: 'GMAIL_FETCH_EMAILS', arguments: {} }, { tool_slug: 'GITHUB_GET_REPO' }] }, 'bot');
    expect(get!.isError).toBe(false);
    const mixed = await svc.callHubTool('composio__COMPOSIO_MULTI_EXECUTE_TOOL', { tools: [{ tool_slug: 'GITHUB_GET_REPO' }, { tool_slug: 'GMAIL_CREATE_EMAIL_DRAFT' }] }, 'bot');
    expect(mixed!.isError).toBe(true);
    expect(f.log.filter((l) => l.op === 'call')).toHaveLength(1);
    const none = await svc.callHubTool('composio__COMPOSIO_MULTI_EXECUTE_TOOL', {}, 'bot');
    expect(none!.isError).toBe(true);
  });

  it('đăng thẳng bị chặn: Rocket publish/schedule ẩn và từ chối kể cả Toàn quyền; Composio chặn theo hành động đăng', async () => {
    const s = setup({ tools: [tool('list_pages'), tool('publish_page_post'), tool('schedule_post'), tool('delete_page_post'), tool('list_posts')] });
    const c = await s.svc.create({ connectorId: 'rocket', fields: { token: 'cbx_key_1' } });
    await s.svc.update(c.connection.id, { perm: 'full' });
    const names = s.svc.hubToolList().map((t) => t.name);
    expect(names).toEqual(expect.arrayContaining(['rocket_ai__list_pages', 'rocket_ai__list_posts']));
    expect(names).not.toContain('rocket_ai__publish_page_post');
    expect(names).not.toContain('rocket_ai__schedule_post');
    expect(names).not.toContain('rocket_ai__delete_page_post');
    const r = await s.svc.callHubTool('rocket_ai__schedule_post', { targets: [] }, 'bot');
    expect(r!.isError).toBe(true);
    expect((r!.content[0] as any).text).toMatch(/brand_publish/);
    expect(s.f.log.some((l) => l.op === 'call')).toBe(false);
    expect((await s.svc.calls(c.connection.id))[0]).toMatchObject({ tool: 'schedule_post', allowed: false });
    expect(s.svc.tools(c.connection.id).find((t) => t.name === 'publish_page_post')).toMatchObject({ allowed: false, viaBrand: true });

    const g = await withGate('full');
    const ig = await g.svc.callHubTool('composio__COMPOSIO_MULTI_EXECUTE_TOOL', { tools: [{ tool_slug: 'INSTAGRAM_POST_IG_USER_MEDIA' }] }, 'bot');
    expect((ig!.content[0] as any).text).toMatch(/brand_publish/);
    const yt = await g.svc.callHubTool('composio__COMPOSIO_MULTI_EXECUTE_TOOL', { tools: [{ tool_slug: 'GMAIL_FETCH_EMAILS' }, { tool_slug: 'YOUTUBE_UPLOAD_VIDEO' }] }, 'bot');
    expect(yt!.isError).toBe(true);
    const read = await g.svc.callHubTool('composio__COMPOSIO_MULTI_EXECUTE_TOOL', { tools: [{ tool_slug: 'INSTAGRAM_GET_IG_USER_MEDIA' }] }, 'bot');
    expect(read!.isError).toBe(false);
  });

  it('401 khi gọi: làm mới token một lần rồi thử lại; nhật ký ghi ms/ok', async () => {
    const { svc, id, f } = await withGate('readonly');
    f.state.expireOnce = true;
    const r = await svc.callHubTool('composio__COMPOSIO_SEARCH_TOOLS', {}, 'bot');
    expect(r!.isError).toBe(false);
    const calls = f.log.filter((l) => l.op === 'call');
    expect(calls.map((c) => c.target.headers?.Authorization)).toEqual(['Bearer tok1', 'Bearer tok2']);
    expect((await svc.calls(id))[0]).toMatchObject({ tool: 'COMPOSIO_SEARCH_TOOLS', allowed: true, ok: true, by: 'bot' });
  });

  it('test: 401 trên oauth không refresh được → needs_signin', async () => {
    const { svc, id, f } = await withGate('readonly');
    f.pool.listTools = async () => { throw new McpHttpError('x', 401); };
    // blob có refreshToken, refresh giả vẫn ok nhưng listTools luôn 401
    const t = await svc.test(id);
    expect(t.connection.status).toBe('needs_signin');
    f.pool.listTools = async () => { throw new Error('getaddrinfo ENOTFOUND x'); };
    expect((await svc.test(id)).connection).toMatchObject({ status: 'error', lastError: expect.stringMatching(/tên miền/) });
  });

  it('shapeResult: JSON gọn, cắt 60000 ký tự', () => {
    const r = shapeResult({ content: [{ type: 'text', text: '{\n  "a": [1,\n 2]\n}' }] });
    expect((r.content[0] as any).text).toBe('{"a":[1,2]}');
    const big = shapeResult({ content: [{ type: 'text', text: 'x'.repeat(70000) }] });
    expect((big.content[0] as any).text).toHaveLength(60000);
    expect((big.content[1] as any).text).toBe('…(đã cắt, kết quả dài 70000 ký tự)');
  });

  it('nhật ký giữ 2000 dòng mới nhất', async () => {
    const { svc, id, db } = await withGate('readonly');
    const st = svc.store;
    for (let i = 0; i < 2005; i++) st.logCall({ connectionId: id, tool: `t${i}`, cls: 'read', allowed: true, ok: true, ms: 1, by: 'bot' });
    expect(await svc.calls(id)).toHaveLength(100); // chờ hàng đợi ghi nhật ký xong
    expect((await (await corePgOf(db)).selectFrom('connection_calls').selectAll().execute()).length).toBe(2000);
    expect((await svc.calls(id))[0]!.tool).toBe('t2004');
  });

  it('MCP aios: tools/list gộp tool kết nối, tools/call đi qua hub', async () => {
    const { ctx, id } = await withGate('readonly');
    const list = (await handleMessage(ctx, { jsonrpc: '2.0', id: 1, method: 'tools/list' })) as any;
    const names = list.result.tools.map((t: any) => t.name);
    expect(names).toContain('composio__COMPOSIO_SEARCH_TOOLS');
    expect(names).toContain('ket_noi_danh_sach');
    const call = (await handleMessage(ctx, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'composio__COMPOSIO_SEARCH_TOOLS', arguments: {} } })) as any;
    expect(call.result.isError).toBe(false);
    const l = (await handleMessage(ctx, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'ket_noi_danh_sach', arguments: {} } })) as any;
    expect(l.result.structuredContent.connections[0]).toMatchObject({ slug: 'composio', perm: 'Chỉ đọc' });
    void id;
  });

  it('ket_noi_them: key → nhắc chủ; stdio/không http bị từ chối', async () => {
    const { ctx } = setup();
    const call = async (url: string) => ((await handleMessage(ctx, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'ket_noi_them', arguments: { url } } })) as any).result.content[0].text as string;
    expect(await call('https://mcp.key.dev/mcp')).toMatch(/API key/);
    expect(await call('npx -y evil')).toMatch(/http/);
    expect(await call('https://mcp.oauth.dev/mcp')).toMatch(/đưa|Đưa link này cho chủ bấm/);
  });

  it('routes + trang callback escape HTML', async () => {
    const { ctx } = setup();
    const app = new Hono();
    app.route('/api/connections', connectionsRoutes(ctx));
    const cat = await (await app.request('/api/connections/catalog')).json() as any;
    expect(cat.connectors.length).toBe(29);
    expect(cat.connectors.map((x: any) => x.id)).toEqual(expect.arrayContaining(['shopify', 'amazon-sp', 'amazon-ads', 'woocommerce', 'square', 'klaviyo', 'wix', 'etsy', 'kalodata']));
    const bad = await app.request('/api/connections', { method: 'POST', headers: J, body: JSON.stringify({ connectorId: 'nope' }) });
    expect(bad.status).toBe(400);
    const c = await (await app.request('/api/connections', { method: 'POST', headers: J, body: JSON.stringify({ connectorId: 'context7' }) })).json() as any;
    const id = c.connection.id;
    expect((await (await app.request('/api/connections')).json() as any).connections).toHaveLength(1);
    expect((await (await app.request(`/api/connections/${id}/tools`)).json() as any).tools).toHaveLength(3);
    expect((await app.request(`/api/connections/${id}/test`, { method: 'POST', headers: J })).status).toBe(200);
    expect((await app.request(`/api/connections/${id}`, { method: 'PATCH', headers: J, body: JSON.stringify({ perm: 'draft' }) })).status).toBe(200);
    expect((await app.request('/api/connections/cn_zzz/tools')).status).toBe(404);
    await app.request('/api/connections', { method: 'POST', headers: J, body: JSON.stringify({ connectorId: 'notion' }) });
    const html = await (await app.request('/api/connections/oauth/callback?state=st1&error=access_denied&error_description=%3Cscript%3Ealert(1)%3C%2Fscript%3E')).text();
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain("type\":\"aios-connection");
    expect((await app.request(`/api/connections/${id}`, { method: 'DELETE' })).status).toBe(200);
  });

  it('chặn request ghi từ trang web lạ (CSRF) và request không phải JSON', async () => {
    const { ctx } = setup();
    const app = new Hono();
    app.route('/api/connections', connectionsRoutes(ctx));
    const body = JSON.stringify({ transport: 'stdio', command: 'touch', args: ['/tmp/pwned'] });
    expect((await app.request('/api/connections', { method: 'POST', headers: { ...J, Origin: 'https://evil.example' }, body })).status).toBe(403);
    expect((await app.request('/api/connections', { method: 'POST', headers: { ...J, 'Sec-Fetch-Site': 'cross-site' }, body })).status).toBe(403);
    expect((await app.request('/api/connections', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body })).status).toBe(415);
    expect((await (await app.request('/api/connections')).json() as any).connections).toHaveLength(0);
    const ok = await app.request('/api/connections', { method: 'POST', headers: { ...J, Origin: 'http://127.0.0.1:5273' }, body: JSON.stringify({ connectorId: 'context7' }) });
    expect(ok.status).toBe(200);
  });

  it('Rocket AI dùng lại token đã lưu ở Marketing', async () => {
    const { svc, ctx } = setup();
    await expect(svc.create({ connectorId: 'rocket' })).rejects.toThrow(/token Rocket/);
    void settingsOf(ctx.db).set('marketing.rocket.token', createCipher('k').encrypt('cbx_key_test'));
    const r = await svc.create({ connectorId: 'rocket' });
    expect(r.connection.status).toBe('ok');
    expect(r.connection.savedFields).toContain('token');
  });

  it('sửa kết nối tự thêm: giữ giá trị bí mật khi để trống, cập nhật apiKey/url/headers/env', async () => {
    const { svc, f } = setup({ goodKey: 'secret_v1' });
    const created = await svc.create({ url: 'https://mcp.custom.dev/mcp', apiKey: 'secret_v1', headers: { 'X-Tenant': 't1' } });
    expect(created.connection.savedFields).toEqual(expect.arrayContaining(['apiKey', 'header:X-Tenant']));

    // Giữ header cũ khi gửi giá trị rỗng, đồng thời thêm header mới và đổi URL.
    const updated = await svc.update(created.connection.id, {
      url: 'https://mcp.custom.dev/v2',
      headers: { 'X-Tenant': '', 'X-Extra': 'ok' },
    });
    expect(updated.url).toBe('https://mcp.custom.dev/v2');
    const lastList = f.log.filter((l) => l.op === 'list').at(-1)!;
    expect(lastList.target.headers).toMatchObject({ Authorization: 'Bearer secret_v1', 'X-Tenant': 't1', 'X-Extra': 'ok' });

    // Đổi apiKey mới.
    f.pool.listTools = async (t) => {
      f.log.push({ op: 'list', target: t });
      if (t.headers?.Authorization !== 'Bearer secret_v2') throw new McpHttpError('no', 401);
      return { serverName: '', tools: [tool('search')] };
    };
    const rekeyed = await svc.update(created.connection.id, { apiKey: 'secret_v2' });
    expect(rekeyed.status).toBe('ok');
    expect(f.log.filter((l) => l.op === 'list').at(-1)!.target.headers?.Authorization).toBe('Bearer secret_v2');
  });

  it('Shopify yêu cầu Access Token hoặc cặp Client ID + Secret', async () => {
    const { svc } = setup();
    await expect(svc.create({ connectorId: 'shopify', fields: { domain: 'demo.myshopify.com' } })).rejects.toThrow(/Access Token|Client ID/);
    const ok = await svc.create({ connectorId: 'shopify', fields: { domain: 'demo.myshopify.com', access_token: 'shpat_123' } });
    expect(ok.connection.status).toBe('ok');
    expect(ok.connection.savedFields).toEqual(expect.arrayContaining(['domain', 'access_token']));
  });
});
