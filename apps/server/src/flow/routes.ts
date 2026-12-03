// /api/flow: tình trạng tiến trình Flow, đăng ký MCP với GenBot, và cầu nối cho tab Flow Studio tới API nội bộ của flow-mcp.
import { Hono } from 'hono';
import { FLOW_METHODS, type FlowMethod } from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { McpRegisterDeps } from '../genbot/mcp-register.js';
import { FlowError, flowCall, flowFetch, flowStatus, restartFlow } from './engine.js';
import { ensureFlowMcp } from './genbot-mcp.js';
import { getVoicePresets, resetVoicePresets, saveVoicePresets } from './voices.js';

const METHODS = new Set<string>(FLOW_METHODS);
/** wait tự giới hạn ≤ 900 s; dựng phim, phụ đề, tải 1080p có thể vài phút. */
const CALL_TIMEOUT_MS = 16 * 60_000;
const MAX_UPLOAD = 200 * 1024 * 1024;

/** Mount tại /api/flow. */
export function flowRoutes(ctx: ServerContext, deps: McpRegisterDeps = {}): Hono {
  const r = new Hono();

  r.onError((e, c) => {
    if (e instanceof FlowError) return c.json({ error: e.message }, e.status);
    ctx.log(`flow: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/status', async (c) => c.json(await flowStatus()));
  r.post('/restart', async (c) => {
    await restartFlow();
    await new Promise((res) => setTimeout(res, 1500));
    return c.json(await flowStatus());
  });
  r.post('/link', async (c) => {
    await ensureFlowMcp(ctx, deps);
    return c.json(await flowStatus());
  });

  // Giọng custom (giọng gốc + cách nói) cho nhân vật; bot đọc qua MCP aios flow_voice_presets.
  r.get('/voices', (c) => c.json({ presets: getVoicePresets(ctx) }));
  r.put('/voices', async (c) => c.json({ presets: saveVoicePresets(ctx, await c.req.json().catch(() => null)) }));
  r.post('/voices/reset', (c) => c.json({ presets: resetVoicePresets(ctx) }));

  r.post('/call/:method', async (c) => {
    const method = c.req.param('method');
    if (!METHODS.has(method)) throw new FlowError(`Không có hàm Flow "${method}".`, 404);
    const raw = await c.req.text();
    let args: unknown = {};
    if (raw.trim()) {
      try {
        args = JSON.parse(raw);
      } catch {
        throw new FlowError('Dữ liệu gửi lên không phải JSON.');
      }
    }
    return c.json(await flowCall(method as FlowMethod, args, CALL_TIMEOUT_MS));
  });

  // Ảnh/video/âm thanh do flow-mcp lưu: chuyển tiếp (kể cả Range để tua video). flow-mcp tự chặn đường dẫn ngoài thư mục của nó.
  r.get('/media', async (c) => {
    const p = c.req.query('path') ?? '';
    if (!p) throw new FlowError('Thiếu đường dẫn file.');
    const range = c.req.header('range');
    let res: Response;
    try {
      res = await flowFetch(`/media?path=${encodeURIComponent(p)}`, range ? { headers: { range } } : {}, 5 * 60_000);
    } catch (e) {
      if (e instanceof FlowError) throw e;
      throw new FlowError('Không lấy được file từ tiến trình Flow.', 502);
    }
    if (res.status === 404) throw new FlowError('Không thấy file.', 404);
    const headers = new Headers();
    for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
      const v = res.headers.get(h);
      if (v) headers.set(h, v);
    }
    headers.set('cache-control', 'private, max-age=60');
    return new Response(res.body, { status: res.status, headers });
  });

  // Tải ảnh/clip/âm thanh lên cho flow-mcp dùng (khung đầu/cuối, ảnh tham chiếu, clip để ghép). Trả { path }.
  r.post('/upload', async (c) => {
    const name = (c.req.query('name') ?? 'upload').slice(0, 120);
    const len = Number(c.req.header('content-length') ?? 0);
    if (len > MAX_UPLOAD) throw new FlowError('File quá lớn (tối đa 200 MB).');
    const body = await c.req.arrayBuffer();
    if (body.byteLength > MAX_UPLOAD) throw new FlowError('File quá lớn (tối đa 200 MB).');
    let res: Response;
    try {
      res = await flowFetch(`/api/upload?name=${encodeURIComponent(name)}`, { method: 'POST', body }, 5 * 60_000);
    } catch (e) {
      if (e instanceof FlowError) throw e;
      throw new FlowError('Không gửi được file sang tiến trình Flow.', 502);
    }
    const out = (await res.json().catch(() => null)) as { path?: string; error?: string } | null;
    if (!res.ok || !out?.path) throw new FlowError(out?.error ?? `Flow trả lỗi ${res.status}`, 502);
    return c.json({ path: out.path });
  });

  return r;
}
