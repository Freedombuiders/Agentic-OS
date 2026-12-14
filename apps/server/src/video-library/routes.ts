// API Kho video (mount tại /api/videos).
import path from 'node:path';
import { Hono } from 'hono';
import { ZodError } from 'zod';
import type { ServerContext } from '../context.js';
import { regularFile, serveRanged, VIDEO_TYPES } from '../studio/routes.js';
import {
  addPost, createChannel, createVideo, deleteChannel, deletePost, deleteVideo, getVideo, listChannels, updateChannel, updatePost, updateVideo,
  videoGraph, VlError,
} from './service.js';

export function videoLibraryRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  r.onError((e, c) => {
    if (e instanceof VlError) return c.json({ error: e.message, code: e.code }, e.status);
    if (e instanceof ZodError) return c.json({ error: e.issues[0]?.message ?? 'Dữ liệu không hợp lệ.' }, 400);
    ctx.log(`videos: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });
  const body = async (c: { req: { json: () => Promise<unknown> } }) => c.req.json().catch(() => ({}));

  r.get('/graph', async (c) => c.json(await videoGraph(ctx)));
  r.get('/channels', async (c) => c.json(await listChannels(ctx)));
  r.post('/channels', async (c) => c.json(await createChannel(ctx, await body(c)), 201));
  r.patch('/channels/:id', async (c) => c.json(await updateChannel(ctx, c.req.param('id'), await body(c))));
  r.delete('/channels/:id', async (c) => { await deleteChannel(ctx, c.req.param('id')); return c.json({ ok: true }); });

  r.post('/', async (c) => c.json(await createVideo(ctx, await body(c)), 201));
  r.patch('/:id', async (c) => c.json(await updateVideo(ctx, c.req.param('id'), await body(c))));
  r.delete('/:id', async (c) => { await deleteVideo(ctx, c.req.param('id')); return c.json({ ok: true }); });
  r.get('/:id/file', async (c) => {
    const v = await getVideo(ctx, c.req.param('id'));
    const type = v.filePath ? VIDEO_TYPES[path.extname(v.filePath).toLowerCase()] : undefined;
    const st = regularFile(v.filePath);
    if (!v.filePath || !st || !type) throw new VlError('Video chưa có file trên máy.', 404);
    return serveRanged(c, v.filePath, st.size, type);
  });
  r.post('/:id/posts', async (c) => c.json(await addPost(ctx, c.req.param('id'), await body(c)), 201));
  r.patch('/posts/:id', async (c) => c.json(await updatePost(ctx, c.req.param('id'), await body(c))));
  r.delete('/posts/:id', async (c) => { await deletePost(ctx, c.req.param('id')); return c.json({ ok: true }); });
  return r;
}
