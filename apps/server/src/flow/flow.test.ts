// Google Flow: cầu nối /api/flow tới API nội bộ flow-mcp (token, danh sách hàm cho phép, media có Range, tải lên) và đăng ký MCP "flow".
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { configureFlow, flowStatus, initFlowConfig, startFlow, stopFlow } from './engine.js';
import { ensureFlowMcp, resetFlowMcp } from './genbot-mcp.js';
import { flowRoutes } from './routes.js';

const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });

let tmp: string;
let ctx: ServerContext;
type Seen = { url: URL; init?: RequestInit };
let seen: Seen[];
let owner: (url: URL, init?: RequestInit) => Response | Promise<Response>;

beforeEach(() => {
  resetFlowMcp();
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'aios-flow-')));
  ctx = { db: openDb(':memory:'), dataDir: tmp, log: () => {} };
  const home = path.join(tmp, 'home');
  const dir = path.join(tmp, 'vendor');
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(home, 'token'), 'tok-123\n');
  fs.writeFileSync(path.join(dir, 'dist', 'index.js'), '');
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ version: '0.1.0' }));
  seen = [];
  owner = (u) => (u.pathname === '/api/health' ? j({ name: 'flow-mcp' }) : j({ ok: true }));
  configureFlow({
    dir, home, port: 8799, outputDir: path.join(tmp, 'out'), logDir: tmp, noSpawn: true,
    fetch: (async (u: string, init?: RequestInit) => {
      const url = new URL(u);
      seen.push({ url, init });
      return owner(url, init);
    }) as typeof fetch,
  });
});
afterEach(async () => {
  stopFlow();
  await ctx.db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const app = () => flowRoutes(ctx, { ui: null });
const token = (s: Seen) => new Headers(s.init?.headers).get('x-flow-token');

describe('cấu hình', () => {
  it('thư mục kết quả nằm trong data/flow/out, đổi được bằng biến môi trường', () => {
    initFlowConfig('/data', {});
    return flowStatus().then((s) => {
      expect(s.outputDir).toBe(path.join('/data', 'flow', 'out'));
      initFlowConfig('/data', { AIOS_FLOW_OUTPUT: '/films', AIOS_FLOW_PORT: '8790' });
      return flowStatus();
    }).then((s) => {
      expect(s.outputDir).toBe('/films');
      expect(s.url).toBe('http://127.0.0.1:8790');
    });
  });
});

describe('/api/flow', () => {
  it('status: đã cài, đang chạy (dùng tiến trình có sẵn), bản', async () => {
    const s = await (await app().request('/status')).json();
    expect(s).toMatchObject({ installed: true, running: true, managed: false, version: '0.1.0', error: null, url: 'http://127.0.0.1:8799' });
  });

  it('status khi chưa chạy và chưa cài: báo cách cài', async () => {
    owner = () => { throw new Error('fetch failed'); };
    fs.rmSync(path.join(tmp, 'vendor', 'dist'), { recursive: true });
    await startFlow();
    const s = await (await app().request('/status')).json();
    expect(s).toMatchObject({ installed: false, running: false });
    expect(s.error).toContain('npm run build');
  });

  it('call: chuyển tiếp kèm token, đúng hàm, đúng tham số', async () => {
    owner = (u) => (u.pathname === '/api/wait' ? j({ finished: true, jobs: [] }) : j({}));
    const res = await app().request('/call/wait', { method: 'POST', body: JSON.stringify({ timeout_seconds: 5 }) });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ finished: true, jobs: [] });
    const s = seen.find((x) => x.url.pathname === '/api/wait')!;
    expect(token(s)).toBe('tok-123');
    expect(s.init?.method).toBe('POST');
    expect(JSON.parse(String(s.init?.body))).toEqual({ timeout_seconds: 5 });
  });

  it('call: hàm ngoài danh sách bị chặn, không tới flow-mcp', async () => {
    const res = await app().request('/call/upload', { method: 'POST', body: '{}' });
    expect(res.status).toBe(404);
    expect(seen).toHaveLength(0);
  });

  it('call: lời lỗi của flow-mcp được giữ nguyên; body không phải JSON → 400', async () => {
    owner = () => j({ error: 'Signed in, but no project is open.' }, 400);
    const res = await app().request('/call/generate', { method: 'POST', body: JSON.stringify({ project: 'x', scenes: [] }) });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Signed in, but no project is open.');
    expect((await app().request('/call/status', { method: 'POST', body: '{oops' })).status).toBe(400);
  });

  it('call: không có token (flow-mcp chưa bật lần nào) → 502 dễ hiểu', async () => {
    fs.rmSync(path.join(tmp, 'home', 'token'));
    const res = await app().request('/call/status', { method: 'POST', body: '{}' });
    expect(res.status).toBe(502);
    expect((await res.json()).error).toContain('mã truy cập');
  });

  it('media: chuyển Range và trả 206', async () => {
    owner = () => new Response('abc', { status: 206, headers: { 'content-type': 'video/mp4', 'content-range': 'bytes 0-2/10', 'content-length': '3' } });
    const res = await app().request('/media?path=%2Fx%2Fscene-01.mp4', { headers: { range: 'bytes=0-2' } });
    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe('bytes 0-2/10');
    expect(await res.text()).toBe('abc');
    const s = seen[0]!;
    expect(s.url.pathname).toBe('/media');
    expect(s.url.searchParams.get('path')).toBe('/x/scene-01.mp4');
    expect(new Headers(s.init?.headers).get('range')).toBe('bytes=0-2');
    expect(token(s)).toBe('tok-123');
  });

  it('media: file ngoài thư mục flow-mcp (404 từ flow-mcp) → 404', async () => {
    owner = () => j({ error: 'Not found.' }, 404);
    expect((await app().request('/media?path=%2Fetc%2Fpasswd')).status).toBe(404);
  });

  it('upload: gửi nguyên byte sang flow-mcp, trả đường dẫn', async () => {
    owner = () => j({ path: '/home/.flow-mcp/uploads/ab-frame.png' });
    const res = await app().request('/upload?name=frame.png', { method: 'POST', body: new Uint8Array([1, 2, 3]) });
    expect(await res.json()).toEqual({ path: '/home/.flow-mcp/uploads/ab-frame.png' });
    const s = seen[0]!;
    expect(s.url.pathname).toBe('/api/upload');
    expect(s.url.searchParams.get('name')).toBe('frame.png');
    expect(new Uint8Array(s.init?.body as ArrayBuffer)).toEqual(new Uint8Array([1, 2, 3]));
  });
});

describe('MCP "flow" trong GenBot', () => {
  it('chưa có: thêm stdio node dist/index.js với cùng cổng/nhà/thư mục kết quả rồi bật', async () => {
    const calls: { m: string; u: string; b: unknown }[] = [];
    const f = (async (u: string, init?: RequestInit) => {
      calls.push({ m: init?.method ?? 'GET', u, b: init?.body ? JSON.parse(String(init.body)) : null });
      return (init?.method ?? 'GET') === 'GET' ? j({ servers: [{ name: 'lumreels' }] }) : j({ ok: true });
    }) as typeof fetch;
    expect(await ensureFlowMcp(ctx, { ui: 'http://127.0.0.1:8800', fetch: f })).toMatchObject({ registered: true, enabled: true, error: null });
    expect(calls.map((c) => c.m)).toEqual(['GET', 'POST', 'PATCH']);
    expect(calls[1]!.b).toMatchObject({
      name: 'flow', type: 'stdio', command: process.execPath, args: [path.join(tmp, 'vendor', 'dist', 'index.js')],
      env: { FLOW_MCP_PORT: '8799', FLOW_MCP_HOME: path.join(tmp, 'home'), FLOW_MCP_OUTPUT: path.join(tmp, 'out') },
    });
    expect(calls[2]!.u).toBe('http://127.0.0.1:8800/api/mcp/servers/flow');
  });

  it('đã có đúng cấu hình: không sửa; bị tắt: báo; chưa cài: không gọi GenBot', async () => {
    const methods: string[] = [];
    const f = (async (_u: string, init?: RequestInit) => {
      methods.push(init?.method ?? 'GET');
      return (init?.method ?? 'GET') === 'GET' ? j({ servers: [{ name: 'flow', enabled: true }] }) : j({ ok: true });
    }) as typeof fetch;
    await ensureFlowMcp(ctx, { ui: 'http://x', fetch: f }); // lần đầu: hash chưa lưu → PUT
    methods.length = 0;
    await ensureFlowMcp(ctx, { ui: 'http://x', fetch: f });
    expect(methods).toEqual(['GET']);

    const off = (async () => j({ servers: [{ name: 'flow', enabled: false }] })) as unknown as typeof fetch;
    expect((await ensureFlowMcp(ctx, { ui: 'http://x', fetch: off })).error).toContain('đang bị tắt');

    fs.rmSync(path.join(tmp, 'vendor', 'dist'), { recursive: true });
    const none = (async () => { throw new Error('không được gọi'); }) as unknown as typeof fetch;
    expect(await ensureFlowMcp(ctx, { ui: 'http://x', fetch: none })).toMatchObject({ registered: false });
  });
});

describe('giọng custom', () => {
  it('chưa lưu: trả bộ mẫu; lưu/sửa được; khôi phục về mẫu', async () => {
    const a = app();
    const first = (await (await a.request('/voices')).json()).presets as { id: string; name: string; base: string; prompt: string }[];
    expect(first.find((p) => p.id === 'sep-nam')).toMatchObject({ name: 'Sếp nam', base: 'Alnilam' });
    const edited = [...first.slice(1), { id: 'giam-doc', name: 'Giám đốc', base: 'Charon', prompt: 'Giám đốc nói chậm, quyết đoán', group: 'Công ty' }];
    const put = await a.request('/voices', { method: 'PUT', body: JSON.stringify({ presets: edited }) });
    expect(put.status).toBe(200);
    const after = (await (await a.request('/voices')).json()).presets as { id: string }[];
    expect(after.map((p) => p.id)).toContain('giam-doc');
    expect(after.map((p) => p.id)).not.toContain(first[0]!.id);
    const reset = (await (await a.request('/voices/reset', { method: 'POST' })).json()).presets as { id: string }[];
    expect(reset.map((p) => p.id)).toEqual(first.map((p) => p.id));
  });

  it('từ chối giọng gốc lạ, thiếu cách nói, trùng mã', async () => {
    const a = app();
    const bad = (presets: unknown[]) => a.request('/voices', { method: 'PUT', body: JSON.stringify({ presets }) });
    expect((await bad([{ id: 'x', name: 'X', base: 'Kokoro', prompt: 'p' }])).status).toBe(400);
    expect((await bad([{ id: 'x', name: 'X', base: 'Charon', prompt: '' }])).status).toBe(400);
    const dup = { id: 'x', name: 'X', base: 'Charon', prompt: 'p' };
    const res = await bad([dup, dup]);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain('Trùng');
  });

  it('công cụ MCP flow_voice_presets: lọc theo từ khoá, kèm cách dùng', async () => {
    const { FLOW_TOOLS } = await import('./tools.js');
    const t = FLOW_TOOLS.find((x) => x.name === 'flow_voice_presets')!;
    const out = (await t.run(ctx, { query: 'sếp' } as never)) as { custom: { name: string; gender: string }[]; base: unknown[]; howTo: string[] };
    expect(out.custom.map((p) => p.name)).toEqual(['Sếp nam', 'Sếp nữ']);
    expect(out.custom[1]!.gender).toBe('nữ');
    expect(out.base).toHaveLength(15);
    expect(out.howTo.join(' ')).toContain('flow_character');
  });
});
