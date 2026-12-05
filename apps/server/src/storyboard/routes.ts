// API Storyboard Video, mount tại /api/storyboard. Bảng đường dẫn: docs/STORYBOARD-VIDEO.md.
import fs from 'node:fs';
import { Readable } from 'node:stream';
import { Hono, type Context } from 'hono';
import { storyboardCaptionsSchema, storyboardFollowUpSchema, storyboardRedrawSchema } from '@aios/shared';
import { AgentTaskError } from '../agent-tasks/service.js';
import type { ServerContext } from '../context.js';
import { GenbotLinkError } from '../genbot/bots.js';
import { ensureStoryboardBot, setStoryboardBot, type BotDeps } from './bot.js';
import {
  approveClip, approveScript, captionsJob, createJob, deleteJob, followUp, generateClip, getJob, getStatus, jobFile, listJobs, mimeOfFile, redraw, renderJob, saveDoc,
  setFixes, startStoryboardPoller, StoryboardError,
} from './service.js';

/** Phát file có hỗ trợ Range (xem trước/tua video). */
function serveRanged(c: Context, file: string): Response {
  const size = fs.statSync(file).size;
  const base = { 'Content-Type': mimeOfFile(file), 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=60' };
  const range = c.req.header('range');
  const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
  if (m && (m[1] || m[2])) {
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...base, 'Content-Range': `bytes */${size}` } });
    return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })) as ReadableStream, {
      status: 206, headers: { ...base, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) },
    });
  }
  return new Response(Readable.toWeb(fs.createReadStream(file)) as ReadableStream, { status: 200, headers: { ...base, 'Content-Length': String(size) } });
}

export interface StoryboardRouteDeps extends BotDeps {
  /** false = không bật vòng theo dõi Flow (test). */
  poll?: boolean;
}

export function storyboardRoutes(ctx: ServerContext, deps: StoryboardRouteDeps = {}): Hono {
  const r = new Hono();
  if (deps.poll !== false && !process.env.VITEST) startStoryboardPoller(ctx);

  r.onError((e, c) => {
    if (e instanceof StoryboardError || e instanceof AgentTaskError) return c.json({ error: e.message }, e.status);
    if (e instanceof GenbotLinkError) return c.json({ error: e.message, code: e.code }, e.status as 400);
    ctx.log(`storyboard: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  const body = async (c: Context): Promise<unknown> => c.req.json().catch(() => ({}));
  const id = (c: Context) => c.req.param('id') ?? '';

  r.get('/status', async (c) => c.json(await getStatus(ctx, deps)));

  r.put('/bot', async (c) => {
    const b = (await body(c)) as { botId?: unknown };
    return c.json({ bot: await setStoryboardBot(ctx, typeof b.botId === 'string' && b.botId ? b.botId : null, deps) });
  });
  r.post('/bot/setup', async (c) => {
    await ensureStoryboardBot(ctx, { fetch: deps.fetch, ui: deps.ui });
    return c.json({ status: await getStatus(ctx, deps) });
  });

  r.get('/jobs', (c) => c.json({ jobs: listJobs(ctx) }));
  r.post('/jobs', async (c) => c.json({ job: await createJob(ctx, await body(c), { fetch: deps.fetch }) }, 201));
  r.get('/jobs/:id', (c) => c.json({ job: getJob(ctx, id(c)) }));
  r.put('/jobs/:id/doc', async (c) => c.json({ job: saveDoc(ctx, id(c), await body(c)).job }));
  r.post('/jobs/:id/approve-script', (c) => c.json({ job: approveScript(ctx, id(c)) }));

  r.post('/jobs/:id/clips/:clipId/redraw', async (c) => {
    const b = storyboardRedrawSchema.safeParse(await body(c));
    if (!b.success) throw new StoryboardError('Ghi chú vẽ lại tối đa 600 ký tự.');
    return c.json({ job: redraw(ctx, id(c), c.req.param('clipId') ?? '', b.data.note) });
  });
  r.post('/jobs/:id/clips/:clipId/approve', (c) => c.json({ job: approveClip(ctx, id(c), c.req.param('clipId') ?? '') }));
  r.post('/jobs/:id/clips/:clipId/generate', async (c) => {
    const b = (await body(c)) as { again?: unknown };
    return c.json({ job: await generateClip(ctx, id(c), c.req.param('clipId') ?? '', { again: b.again === true }) });
  });
  r.put('/jobs/:id/clips/:clipId/fixes', async (c) => c.json({ job: setFixes(ctx, id(c), c.req.param('clipId') ?? '', await body(c)) }));

  r.post('/jobs/:id/render', (c) => c.json({ job: renderJob(ctx, id(c)) }));
  r.post('/jobs/:id/captions', async (c) => {
    const b = storyboardCaptionsSchema.safeParse(await body(c));
    if (!b.success) throw new StoryboardError(b.error.issues[0]?.message ?? 'Phụ đề không hợp lệ.');
    return c.json({ job: await captionsJob(ctx, id(c), b.data) });
  });
  r.post('/jobs/:id/follow-up', async (c) => {
    const b = storyboardFollowUpSchema.safeParse(await body(c));
    if (!b.success) throw new StoryboardError('Nhập lời nhắn cho bot.');
    return c.json({ job: await followUp(ctx, id(c), b.data.message, { fetch: deps.fetch }) });
  });

  r.get('/jobs/:id/file', (c) => {
    const f = jobFile(ctx, id(c), c.req.query('path') ?? '');
    if (!f) throw new StoryboardError('Không thấy file.', 404);
    return serveRanged(c, f);
  });

  r.delete('/jobs/:id', (c) => {
    deleteJob(ctx, id(c));
    return c.json({ ok: true });
  });

  return r;
}
