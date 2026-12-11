import fs from 'node:fs';
import { Hono } from 'hono';
import { thumbnailFollowUpSchema, thumbnailJobCreateSchema, type ThumbnailStatus } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { AgentTaskError } from '../agent-tasks/service.js';
import { codexReady } from '../codex/image.js';
import { GenbotLinkError } from '../genbot/bots.js';
import { ensureThumbnailBot, getThumbnailBot, setThumbnailBot, type BotDeps } from './bot.js';
import { createThumbnailJob, deleteThumbnailImage, faceRefs, followUpThumbnailJob, getThumbnailJob, imageFile, jobRefFile, listThumbnailJobs, mimeOf, saveThumbnailUpload, ThumbnailError, uploadFile } from './service.js';
import { loadTemplates, templateById, thumbSkillDir } from './skill.js';

async function status(ctx: ServerContext, deps: BotDeps): Promise<ThumbnailStatus> {
  const face = await faceRefs(ctx);
  return { bot: await getThumbnailBot(ctx, deps), codexReady: codexReady(), faceRefs: face.files.length, faceName: face.name, skillReady: !!thumbSkillDir(ctx) };
}

/** Mount tại /api/thumbnails. */
export function thumbnailsRoutes(ctx: ServerContext, deps: BotDeps = {}): Hono {
  const r = new Hono();

  r.onError((e, c) => {
    if (e instanceof ThumbnailError || e instanceof AgentTaskError) return c.json({ error: e.message }, e.status);
    if (e instanceof GenbotLinkError) return c.json({ error: e.message, code: e.code }, e.status as 400);
    ctx.log(`thumbnails: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/status', async (c) => c.json(await status(ctx, deps)));

  r.put('/bot', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { botId?: unknown } | null;
    const id = typeof body?.botId === 'string' && body.botId ? body.botId : null;
    return c.json({ bot: await setThumbnailBot(ctx, id, deps) });
  });

  r.post('/bot/setup', async (c) => {
    await ensureThumbnailBot(ctx, { fetch: deps.fetch, ui: deps.ui });
    return c.json({ status: await status(ctx, deps) });
  });

  r.get('/jobs', async (c) => c.json({ jobs: await listThumbnailJobs(ctx) }));

  r.post('/jobs', async (c) => {
    const body = thumbnailJobCreateSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!body.success) throw new ThumbnailError(body.error.issues[0]?.message ?? 'Yêu cầu không hợp lệ.');
    return c.json({ job: await createThumbnailJob(ctx, body.data, { fetch: deps.fetch }) }, 201);
  });

  r.get('/jobs/:id', async (c) => c.json({ job: await getThumbnailJob(ctx, c.req.param('id')) }));

  r.post('/jobs/:id/follow-up', async (c) => {
    const body = thumbnailFollowUpSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!body.success) throw new ThumbnailError('Nhập lời nhắn cho bot.');
    return c.json({ job: await followUpThumbnailJob(ctx, c.req.param('id'), body.data.message, { fetch: deps.fetch }) });
  });

  r.delete('/images/:id', async (c) => {
    await deleteThumbnailImage(ctx, c.req.param('id'));
    return c.json({ ok: true });
  });

  const sendFile = (f: string | null, cache = 'private, max-age=86400') => {
    if (!f) throw new ThumbnailError('Không thấy ảnh.', 404);
    return new Response(fs.readFileSync(f), { status: 200, headers: { 'content-type': mimeOf(f), 'cache-control': cache } });
  };
  r.get('/images/:id/file', async (c) => sendFile(await imageFile(ctx, c.req.param('id'))));
  r.get('/images/:id/jpg', async (c) => {
    const f = await imageFile(ctx, c.req.param('id'), 'jpg');
    if (!f) throw new ThumbnailError('Không thấy ảnh.', 404);
    return new Response(fs.readFileSync(f), { headers: { 'content-type': 'image/jpeg', 'content-disposition': `attachment; filename="thumbnail-${c.req.param('id')}.jpg"` } });
  });

  // 6 khuôn Kallaway trong skill mkt-thumbnail-youtube
  r.get('/templates', (c) => c.json({ templates: loadTemplates(ctx).map(({ file: _f, exampleFile: _e, scene: _s, ...t }) => t) }));
  r.get('/templates/:id/image', (c) => sendFile(templateById(ctx, c.req.param('id'))?.file ?? null));
  r.get('/templates/:id/example', (c) => sendFile(templateById(ctx, c.req.param('id'))?.exampleFile ?? null));

  // ảnh tham chiếu chủ kéo thả vào
  r.post('/uploads', async (c) => c.json({ upload: await saveThumbnailUpload(ctx, c.req.query('name') ?? '', await c.req.arrayBuffer().catch(() => null)) }, 201));
  r.get('/uploads/:id', (c) => sendFile(uploadFile(ctx, c.req.param('id')), 'private, max-age=3600'));
  r.get('/jobs/:id/refs/:n', async (c) => sendFile(await jobRefFile(ctx, c.req.param('id'), Number(c.req.param('n')))));

  return r;
}
