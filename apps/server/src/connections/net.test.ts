import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMcpPool } from './mcp-client.js';
import { McpError, McpHttpError, type OAuthBlob } from './net-types.js';
import { probeMcp } from './probe.js';
import { beginSignIn, discoverOAuth, finishSignIn, needsRefresh, pickScopes, refreshToken } from './oauth.js';

const json = (o: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(o), { ...init, headers: { 'content-type': 'application/json', ...(init.headers as any) } });
const sse = (o: unknown, init: ResponseInit = {}) =>
  new Response(`event: message\ndata: ${JSON.stringify(o)}\n\n`, { ...init, headers: { 'content-type': 'text/event-stream', ...(init.headers as any) } });

const INIT = { protocolVersion: '2025-06-18', capabilities: {}, serverInfo: { name: 'srv', title: 'Máy chủ thử' } };

interface Call { method: string; headers: Record<string, string>; body: any }
/** Máy chủ giả: handler quyết định phản hồi, mặc định xử lý initialize/tools/list. */
function mcpFake(opts: { sse?: boolean; session?: string; pages?: any[][]; on?: (c: Call, n: number) => Response | undefined } = {}) {
  const calls: Call[] = [];
  const f = (async (_u: any, init: any) => {
    const body = init.body ? JSON.parse(init.body) : undefined;
    const c: Call = { method: init.method, headers: init.headers ?? {}, body };
    calls.push(c);
    const o = opts.on?.(c, calls.length);
    if (o) return o;
    if (init.method === 'DELETE') return new Response(null, { status: 200 });
    const reply = (res: unknown, headers: Record<string, string> = {}) =>
      (opts.sse ? sse : json)({ jsonrpc: '2.0', id: body.id, result: res }, { headers });
    if (body.method === 'initialize') return reply(INIT, opts.session ? { 'mcp-session-id': opts.session } : {});
    if (body.method === 'notifications/initialized') return new Response(null, { status: 202 });
    if (body.method === 'tools/list') {
      const pages = opts.pages ?? [[{ name: 'a', description: 'A', inputSchema: { type: 'object' } }]];
      const idx = body.params?.cursor ? Number(body.params.cursor) : 0;
      return reply({ tools: pages[idx], nextCursor: idx + 1 < pages.length ? String(idx + 1) : undefined });
    }
    if (body.method === 'tools/call') return reply({ content: [{ type: 'text', text: 'ok' }] });
    return json({ jsonrpc: '2.0', id: body.id, error: { code: -32601, message: 'no' } });
  }) as unknown as typeof fetch;
  return { f, calls };
}
const T = { key: 'k', transport: 'http' as const, url: 'https://x.test/mcp' };

describe('mcp-client http', () => {
  it('đọc JSON thường', async () => {
    const { f, calls } = mcpFake();
    const r = await createMcpPool({ fetch: f }).listTools(T);
    expect(r.serverName).toBe('Máy chủ thử');
    expect(r.tools.map((t) => t.name)).toEqual(['a']);
    expect(calls[0]!.body.params.protocolVersion).toBe('2025-06-18');
    expect(calls[0]!.headers.Accept).toContain('text/event-stream');
    expect(calls[1]!.body.method).toBe('notifications/initialized');
  });
  it('đọc SSE và chọn đúng id', async () => {
    const { f } = mcpFake({
      on: (c) =>
        c.body?.method === 'tools/call'
          ? new Response(
              `data: ${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/progress' })}\n\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: c.body.id, result: { content: [{ type: 'text', text: 'sse' }] } })}\n\n`,
              { headers: { 'content-type': 'text/event-stream' } },
            )
          : undefined,
    });
    const pool = createMcpPool({ fetch: f });
    const r = await pool.callTool(T, 'a', { q: 1 });
    expect(r.content).toEqual([{ type: 'text', text: 'sse' }]);
    const s = mcpFake({ sse: true });
    expect((await createMcpPool({ fetch: s.f }).listTools(T)).tools).toHaveLength(1);
  });
  it('dùng lại session id và gửi MCP-Protocol-Version', async () => {
    const { f, calls } = mcpFake({ session: 'S1' });
    const pool = createMcpPool({ fetch: f });
    await pool.listTools(T);
    await pool.callTool(T, 'a', {});
    expect(calls.filter((c) => c.body?.method === 'initialize')).toHaveLength(1);
    const last = calls[calls.length - 1]!;
    expect(last.headers['Mcp-Session-Id']).toBe('S1');
    expect(last.headers['MCP-Protocol-Version']).toBe('2025-06-18');
  });
  it('404 với session thì khởi tạo lại một lần', async () => {
    let expired = false;
    let n = 0;
    const { f, calls } = mcpFake({
      session: 'S',
      on: (c) => {
        if (c.body?.method === 'tools/call' && !expired) {
          expired = true;
          return new Response('gone', { status: 404 });
        }
        n++;
        return undefined;
      },
    });
    const pool = createMcpPool({ fetch: f });
    await pool.listTools(T);
    const r = await pool.callTool(T, 'a', {});
    expect(r.content).toHaveLength(1);
    expect(calls.filter((c) => c.body?.method === 'initialize')).toHaveLength(2);
    expect(n).toBeGreaterThan(0);
  });
  it('401 ném McpHttpError kèm wwwAuthenticate', async () => {
    const { f } = mcpFake({ on: () => new Response('', { status: 401, headers: { 'www-authenticate': 'Bearer resource_metadata="https://x/prm"' } }) });
    const e = await createMcpPool({ fetch: f }).listTools(T).catch((x) => x);
    expect(e).toBeInstanceOf(McpHttpError);
    expect(e.status).toBe(401);
    expect(e.wwwAuthenticate).toContain('resource_metadata');
    expect(e.message).toContain('401');
  });
  it('lỗi JSON-RPC thành McpError, hết giờ thành McpError', async () => {
    const { f } = mcpFake();
    const e = await createMcpPool({ fetch: f }).callTool(T, 'a', {}, undefined).then(() => null);
    expect(e).toBeNull();
    const slow = ((_u: any, init: any) => new Promise((_r, rej) => init.signal.addEventListener('abort', () => rej(Object.assign(new Error('t'), { name: 'TimeoutError' }))))) as unknown as typeof fetch;
    const err = await createMcpPool({ fetch: slow }).listTools(T, { timeoutMs: 20 }).catch((x) => x);
    expect(err).toBeInstanceOf(McpError);
    expect(err.message).toContain('Hết thời gian chờ');
  });
  it('phân trang tools/list', async () => {
    const { f } = mcpFake({ pages: [[{ name: 'a', inputSchema: {} }], [{ name: 'b', inputSchema: {} }], [{ name: 'c', inputSchema: {} }]] });
    const r = await createMcpPool({ fetch: f }).listTools(T);
    expect(r.tools.map((t) => t.name)).toEqual(['a', 'b', 'c']);
  });
  it('đổi header thì khởi tạo lại', async () => {
    const { f, calls } = mcpFake({ session: 'S' });
    const pool = createMcpPool({ fetch: f });
    await pool.listTools({ ...T, headers: { Authorization: 'Bearer 1' } });
    await pool.listTools({ ...T, headers: { Authorization: 'Bearer 2' } });
    expect(calls.filter((c) => c.body?.method === 'initialize')).toHaveLength(2);
  });
});

describe('mcp-client stdio', () => {
  const dir = mkdtempSync(join(tmpdir(), 'aios-mcp-'));
  const server = join(dir, 'fake.mjs');
  writeFileSync(
    server,
    `import readline from 'node:readline';
const rl = readline.createInterface({ input: process.stdin });
if (process.env.CRASH) { console.error('boom: thiếu biến môi trường'); process.exit(3); }
rl.on('line', (l) => {
  const m = JSON.parse(l);
  if (m.id === undefined) return;
  const out = (result) => console.log(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }));
  if (m.method === 'initialize') out({ protocolVersion: '2025-06-18', serverInfo: { name: 'stdio-fake' }, capabilities: {} });
  else if (m.method === 'tools/list') out({ tools: [{ name: 'echo', inputSchema: { type: 'object' } }] });
  else if (m.method === 'tools/call') out({ content: [{ type: 'text', text: String(m.params.arguments.x) + ':' + (process.env.FOO ?? '') }] });
});
`,
  );
  const target = (env?: Record<string, string>) => ({ key: 's', transport: 'stdio' as const, command: process.execPath, args: [server], env });
  it('list + call + env', async () => {
    const pool = createMcpPool();
    const l = await pool.listTools(target({ FOO: 'bar' }), { timeoutMs: 10_000 });
    expect(l.serverName).toBe('stdio-fake');
    expect(l.tools[0]!.name).toBe('echo');
    const r = await pool.callTool(target({ FOO: 'bar' }), 'echo', { x: 7 });
    expect(r.content).toEqual([{ type: 'text', text: '7:bar' }]);
    await pool.closeAll();
  });
  it('tiến trình chết: lỗi có stderr, lần sau chạy lại', async () => {
    const pool = createMcpPool();
    const e = await pool.listTools(target({ CRASH: '1' }), { timeoutMs: 10_000 }).catch((x) => x);
    expect(e).toBeInstanceOf(McpError);
    expect(e.message).toContain('boom: thiếu biến môi trường');
    const ok = await pool.listTools({ ...target(), env: { CRASH: '' } }, { timeoutMs: 10_000 });
    expect(ok.tools).toHaveLength(1);
    await pool.closeAll();
  });
});

describe('probe', () => {
  const route = (h: (u: string, init: any) => Response) => ((u: any, init: any) => Promise.resolve(h(String(u), init ?? {}))) as unknown as typeof fetch;
  it('scheme sai', async () => {
    const r = await probeMcp('ftp://x');
    expect(r).toMatchObject({ ok: false, kind: 'unknown', error: 'Link MCP phải bắt đầu bằng http:// hoặc https://' });
  });
  it('open + tên từ serverInfo, gửi Bearer', async () => {
    let auth = '';
    const r = await probeMcp('https://mcp.a.com/mcp', 'k1', { fetch: route((_u, i) => ((auth = i.headers.Authorization), json({ result: { serverInfo: { name: 'Alpha' } } }))) });
    expect(r).toMatchObject({ ok: true, kind: 'open', name: 'Alpha', status: 200 });
    expect(auth).toBe('Bearer k1');
  });
  it('401 + khám phá OAuth được -> oauth; không -> key', async () => {
    const oauthFetch = route((u) => {
      if (u.includes('oauth-protected-resource')) return json({ authorization_servers: ['https://mcp.n.com'] });
      if (u.includes('oauth-authorization-server')) return json({ authorization_endpoint: 'https://mcp.n.com/a', token_endpoint: 'https://mcp.n.com/t' });
      return new Response('', { status: 401 });
    });
    expect(await probeMcp('https://mcp.n.com/mcp', undefined, { fetch: oauthFetch })).toMatchObject({ kind: 'oauth', ok: true });
    const keyFetch = route(() => new Response('', { status: 401 }));
    expect(await probeMcp('https://mcp.apify.com', undefined, { fetch: keyFetch })).toMatchObject({ kind: 'key', ok: true });
  });
  it('404/405/ném lỗi -> unknown', async () => {
    expect((await probeMcp('https://a.com', undefined, { fetch: route(() => new Response('', { status: 404 })) })).kind).toBe('unknown');
    expect((await probeMcp('https://a.com', undefined, { fetch: route(() => new Response('', { status: 405 })) })).error).toContain('405');
    const bad = (() => Promise.reject(new Error('x'))) as unknown as typeof fetch;
    expect(await probeMcp('https://a.com', undefined, { fetch: bad })).toMatchObject({ ok: false, kind: 'unknown' });
  });
});

describe('oauth', () => {
  function oauthFake(issuer: string, withReg = true) {
    const urls: string[] = [];
    const bodies: any[] = [];
    const f = ((u: any, init: any = {}) => {
      u = String(u);
      urls.push(u);
      if (init.method === 'POST') bodies.push({ u, body: init.body });
      if (u === 'https://mcp.h.ai/mcp') return Promise.resolve(new Response('', { status: 401, headers: { 'www-authenticate': 'Bearer scope="read write offline_access"' } }));
      if (u === 'https://mcp.h.ai/.well-known/oauth-protected-resource/mcp') return Promise.resolve(new Response('', { status: 404 }));
      if (u === 'https://mcp.h.ai/.well-known/oauth-protected-resource') return Promise.resolve(json({ resource: 'https://mcp.h.ai/mcp', authorization_servers: [issuer] }));
      if (u === 'https://h.ai/.well-known/oauth-authorization-server/_clerk') return Promise.resolve(new Response('', { status: 404 }));
      if (u === 'https://h.ai/_clerk/.well-known/oauth-authorization-server')
        return Promise.resolve(
          json({ issuer, authorization_endpoint: 'https://h.ai/_clerk/authorize', token_endpoint: 'https://h.ai/_clerk/token', ...(withReg ? { registration_endpoint: 'https://h.ai/_clerk/register' } : {}), scopes_supported: ['openid', 'offline_access'] }),
        );
      if (u === 'https://h.ai/_clerk/register') return Promise.resolve(json({ client_id: 'cid1' }));
      if (u === 'https://h.ai/_clerk/token') return Promise.resolve(json({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600 }));
      return Promise.resolve(new Response('', { status: 404 }));
    }) as unknown as typeof fetch;
    return { f, urls, bodies };
  }
  it('khám phá với issuer có đường dẫn, đúng thứ tự', async () => {
    const { f, urls } = oauthFake('https://h.ai/_clerk');
    const d = await discoverOAuth('https://mcp.h.ai/mcp', { fetch: f });
    expect(d).toMatchObject({ resource: 'https://mcp.h.ai/mcp', issuer: 'https://h.ai/_clerk', tokenEndpoint: 'https://h.ai/_clerk/token', challengeScope: 'read write offline_access' });
    const a = urls.indexOf('https://h.ai/.well-known/oauth-authorization-server/_clerk');
    const b = urls.indexOf('https://h.ai/_clerk/.well-known/oauth-authorization-server');
    expect(a).toBeGreaterThan(-1);
    expect(b).toBeGreaterThan(a);
    expect(urls.indexOf('https://mcp.h.ai/.well-known/oauth-protected-resource/mcp')).toBeLessThan(urls.indexOf('https://mcp.h.ai/.well-known/oauth-protected-resource'));
  });
  it('pickScopes', () => {
    const d = { scopesSupported: ['read', 'write', 'offline_access', 'admin'], challengeScope: undefined };
    expect(pickScopes(d, 'readonly')).toBe('read offline_access');
    expect(pickScopes(d, 'full')).toBe('read write offline_access admin');
    expect(pickScopes(d, 'full', ['x'])).toBe('x');
    expect(pickScopes({ scopesSupported: ['write'], challengeScope: undefined }, 'readonly')).toBe('write');
    expect(pickScopes({ scopesSupported: [], challengeScope: undefined }, 'full')).toBeUndefined();
    expect(pickScopes({ scopesSupported: ['offline_access'], challengeScope: 'read send' }, 'readonly')).toBe('read offline_access');
  });
  const input = { url: 'https://mcp.h.ai/mcp', redirectUri: 'http://127.0.0.1:5273/cb', perm: 'readonly' as const };
  it('DCR + PKCE trong authorize URL, đổi token, refresh', async () => {
    const { f, bodies } = oauthFake('https://h.ai/_clerk');
    const { authorizeUrl, pending } = await beginSignIn(input, { fetch: f });
    const reg = JSON.parse(bodies.find((b) => b.u.endsWith('/register')).body);
    expect(reg).toMatchObject({ client_name: 'Founder Agentic OS', token_endpoint_auth_method: 'none', redirect_uris: [input.redirectUri] });
    const q = new URL(authorizeUrl).searchParams;
    expect(q.get('response_type')).toBe('code');
    expect(q.get('client_id')).toBe('cid1');
    expect(q.get('code_challenge_method')).toBe('S256');
    expect(q.get('code_challenge')).toMatch(/^[\w-]{43}$/);
    expect(q.get('state')).toBe(pending.state);
    expect(q.get('resource')).toBe('https://mcp.h.ai/mcp');
    expect(q.get('scope')).toBe('read offline_access');
    const blob = await finishSignIn(pending, 'CODE', { fetch: f, now: () => 1000 });
    const form = new URLSearchParams(bodies.find((b) => b.u.endsWith('/token')).body);
    expect(form.get('grant_type')).toBe('authorization_code');
    expect(form.get('code_verifier')).toBe(pending.codeVerifier);
    expect(form.get('resource')).toBe('https://mcp.h.ai/mcp');
    expect(blob).toMatchObject({ accessToken: 'AT', refreshToken: 'RT', expiresAt: 1000 + 3_600_000 });
    expect(needsRefresh(blob, 1000)).toBe(false);
    expect(needsRefresh(blob, blob.expiresAt! - 30_000)).toBe(true);
    expect(needsRefresh({ ...blob, accessToken: undefined }, 0)).toBe(true);
    const r2 = await refreshToken(blob, { fetch: f, now: () => 5000 });
    expect(r2.refreshToken).toBe('RT');
    expect(r2.expiresAt).toBe(5000 + 3_600_000);
    await expect(refreshToken({ ...blob, refreshToken: undefined })).rejects.toThrow('đăng nhập lại');
  });
  it('dùng lại client cũ, thiếu DCR thì báo lỗi, token lỗi', async () => {
    const { f, urls } = oauthFake('https://h.ai/_clerk');
    const existing: OAuthBlob = { resource: 'x', issuer: 'https://h.ai/_clerk', authorizationEndpoint: 'a', tokenEndpoint: 't', clientId: 'old', redirectUri: input.redirectUri };
    const r = await beginSignIn({ ...input, existing }, { fetch: f });
    expect(new URL(r.authorizeUrl).searchParams.get('client_id')).toBe('old');
    expect(urls.some((u) => u.endsWith('/register'))).toBe(false);
    const n = oauthFake('https://h.ai/_clerk', false);
    await expect(beginSignIn(input, { fetch: n.f })).rejects.toThrow('Client ID');
    const ok = await beginSignIn({ ...input, clientId: 'mine' }, { fetch: n.f });
    expect(new URL(ok.authorizeUrl).searchParams.get('client_id')).toBe('mine');
    const bad = (() => Promise.resolve(json({ error: 'invalid_grant', error_description: 'mã hết hạn' }, { status: 400 }))) as unknown as typeof fetch;
    await expect(finishSignIn(ok.pending, 'c', { fetch: bad })).rejects.toThrow('mã hết hạn');
  });
});
