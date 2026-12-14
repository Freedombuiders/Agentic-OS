// /api/cast: thư viện nhân vật (Video Studio › Characters).
import fs from 'node:fs';
import { Hono } from 'hono';
import { castPortraitSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import {
  CastError, MAX_CAST_IMAGE, castImageFile, createCast, deleteCast, drawCastPortrait, getCast, listCast, saveCastImage, updateCast, type CastDeps,
} from './service.js';

/** Mount tại /api/cast. */
export function castRoutes(ctx: ServerContext, deps: CastDeps = {}): Hono {
  const r = new Hono();

  r.onError((e, c) => {
    if (e instanceof CastError) return c.json({ error: e.message }, e.status);
    ctx.log(`cast: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/', async (c) => c.json({ characters: await listCast(ctx) }));
  r.post('/', async (c) => c.json({ character: await createCast(ctx, await c.req.json().catch(() => null)) }, 201));
  r.get('/:id', async (c) => c.json({ character: await getCast(ctx, c.req.param('id')) }));
  r.patch('/:id', async (c) => c.json({ character: await updateCast(ctx, c.req.param('id'), await c.req.json().catch(() => null)) }));
  r.delete('/:id', async (c) => {
    await deleteCast(ctx, c.req.param('id'));
    return c.json({ ok: true });
  });

  // Ảnh tham chiếu: gửi thẳng nội dung file (JPG/PNG/WEBP) làm body.
  r.put('/:id/image', async (c) => {
    if (Number(c.req.header('content-length') ?? 0) > MAX_CAST_IMAGE) throw new CastError('Ảnh quá lớn (tối đa 15 MB).');
    return c.json({ character: await saveCastImage(ctx, c.req.param('id'), Buffer.from(await c.req.arrayBuffer())) });
  });
  r.get('/:id/image', async (c) => {
    const { file, mime } = await castImageFile(ctx, c.req.param('id'));
    return new Response(fs.readFileSync(file), { headers: { 'content-type': mime, 'cache-control': 'private, max-age=60' } });
  });

  // Codex vẽ chân dung tham chiếu từ look (1–3 phút), thay ảnh cũ.
  r.post('/:id/portrait', async (c) => {
    const body = castPortraitSchema.safeParse(await c.req.json().catch(() => ({})));
    return c.json({ character: await drawCastPortrait(ctx, c.req.param('id'), body.success ? body.data.note : undefined, deps) });
  });

  return r;
}
