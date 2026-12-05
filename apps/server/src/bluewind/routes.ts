// /api/bluewind: phòng Bluewind (sản phẩm + khoá, ảnh, video quảng cáo, bộ kiểm luật). Mount ở app.ts, auth do middleware chung.
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { Hono, type Context } from 'hono';
import {
  BW_BRAND_RULES, BW_CONCEPTS, BW_PILLARS, BW_SECTION, BW_VOICE_MODE_LABEL, BW_VOICE_MODES, bwVideoPatchSchema,
  type BwLintResult, type BwProduct,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { BwError } from './errors.js';
import { lintScenes, lintText } from './lint.js';
import { buildScenePrompt, lockBlock } from './prompt.js';
import { seedBluewind } from './seed.js';
import {
  MAX_BW_PHOTO, addPhoto, createProduct, createVideo, deleteProduct, deleteVideo, getProduct, getVideo, listProducts, listVideos,
  photoFile, removePhoto, updateProduct, updateVideo, videoFileForServe,
} from './service.js';

const MIME: Record<string, string> = {
  '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8',
};

/** Phát file có hỗ trợ Range (xem trước/tua video). */
function serveRanged(c: Context, file: string): Response {
  const size = fs.statSync(file).size;
  const base = {
    'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=60',
  };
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

const jsonBody = async (c: Context): Promise<unknown> => c.req.json().catch(() => null);

/** Mount tại /api/bluewind. */
export function bluewindRoutes(ctx: ServerContext): Hono {
  const r = new Hono();

  r.onError((e, c) => {
    if (e instanceof BwError) return c.json({ error: e.message }, e.status);
    ctx.log(`bluewind: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/guide', (c) =>
    c.json({
      section: BW_SECTION,
      pillars: BW_PILLARS,
      concepts: BW_CONCEPTS,
      rules: BW_BRAND_RULES,
      voiceModes: BW_VOICE_MODES.map((id) => ({ id, label: BW_VOICE_MODE_LABEL[id] })),
    }),
  );

  // ── Sản phẩm
  r.get('/products', (c) => c.json({ products: listProducts(ctx) }));
  r.post('/products', async (c) => c.json({ product: createProduct(ctx, await jsonBody(c)) }, 201));
  r.get('/products/:id', (c) => c.json({ product: getProduct(ctx, c.req.param('id')) }));
  r.patch('/products/:id', async (c) => c.json({ product: updateProduct(ctx, getProduct(ctx, c.req.param('id')).id, await jsonBody(c)) }));
  r.delete('/products/:id', (c) => {
    deleteProduct(ctx, c.req.param('id'));
    return c.json({ ok: true });
  });

  // ── Ảnh: PUT gửi thẳng nội dung file làm body; role/label ở query.
  r.put('/products/:id/photos/:colorId', async (c) => {
    if (Number(c.req.header('content-length') ?? 0) > MAX_BW_PHOTO) throw new BwError('Ảnh quá lớn (tối đa 15 MB).', 400);
    const mime = (c.req.header('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
    const bytes = Buffer.from(await c.req.arrayBuffer());
    const product = addPhoto(ctx, c.req.param('id'), c.req.param('colorId'), {
      role: c.req.query('role') || 'other', label: c.req.query('label') ?? '', mime, bytes,
    });
    return c.json({ product });
  });
  r.delete('/products/:id/photos/:colorId/:file', (c) =>
    c.json({ product: removePhoto(ctx, c.req.param('id'), c.req.param('colorId'), c.req.param('file')) }),
  );
  r.get('/products/:id/photo/:file', (c) => {
    const { file, mime } = photoFile(ctx, c.req.param('id'), c.req.param('file'));
    return new Response(fs.readFileSync(file), { headers: { 'content-type': mime, 'cache-control': 'private, max-age=60' } });
  });

  r.get('/products/:id/lock/:colorId', (c) => {
    const product = getProduct(ctx, c.req.param('id'));
    return c.json({ text: lockBlock(product, c.req.param('colorId')) });
  });

  r.post('/seed', (c) => c.json(seedBluewind(ctx)));

  // ── Video
  r.get('/videos', (c) => c.json({ videos: listVideos(ctx, { productId: c.req.query('productId') || undefined }) }));
  r.post('/videos', async (c) => c.json({ video: createVideo(ctx, await jsonBody(c)) }, 201));
  r.get('/videos/:id', (c) => c.json({ video: getVideo(ctx, c.req.param('id')) }));
  r.patch('/videos/:id', async (c) => {
    const body = await jsonBody(c);
    const parsed = bwVideoPatchSchema.safeParse(body);
    if (!parsed.success) throw new BwError(`Thông tin video không hợp lệ (${parsed.error.issues[0]?.path.join('.') || 'body'}: ${parsed.error.issues[0]?.message})`, 400);
    // Chỉ chuyển các trường thật sự được gửi (zod không điền default cho schema này, nhưng giữ cho chắc).
    const sent = body && typeof body === 'object' ? Object.keys(body) : [];
    const patch = Object.fromEntries(Object.entries(parsed.data).filter(([k]) => sent.includes(k)));
    return c.json({ video: updateVideo(ctx, c.req.param('id'), patch) });
  });
  r.delete('/videos/:id', (c) => {
    deleteVideo(ctx, c.req.param('id'));
    return c.json({ ok: true });
  });

  r.get('/videos/:id/file', (c) => {
    const p = c.req.query('path');
    if (!p) throw new BwError('Thiếu tham số path.', 400);
    return serveRanged(c, videoFileForServe(ctx, c.req.param('id'), p));
  });

  r.post('/videos/:id/prompt/:n', (c) => {
    const video = getVideo(ctx, c.req.param('id'));
    const n = Number(c.req.param('n'));
    const idx = video.scenes.findIndex((s) => s.n === n);
    const scene = video.scenes[idx];
    if (!Number.isInteger(n) || !scene) throw new BwError(`Video chưa có cảnh ${c.req.param('n')}. Lưu kịch bản trước.`, 404);
    const product = getProduct(ctx, video.productId);
    const prev = video.clips.find((cl) => cl.n === n - 1);
    const prevKeyframePath = prev?.keyframe && fs.existsSync(prev.keyframe) ? prev.keyframe : null;
    const prompt = buildScenePrompt({
      product, colorId: video.colorId, voiceMode: video.voiceMode, scene, sceneIndex: idx, totalScenes: video.scenes.length, prevKeyframePath,
    });
    return c.json({ prompt });
  });

  r.post('/lint', async (c) => {
    const body = (await jsonBody(c)) as { text?: unknown; videoId?: unknown; productId?: unknown } | null;
    if (!body || typeof body !== 'object') throw new BwError('Gửi JSON { text } hoặc { videoId }.', 400);
    const videoId = typeof body.videoId === 'string' && body.videoId ? body.videoId : null;
    const text = typeof body.text === 'string' ? body.text : null;
    if (!videoId && text === null) throw new BwError('Cần text hoặc videoId để kiểm.', 400);
    const video = videoId ? getVideo(ctx, videoId) : null;
    const productKey = typeof body.productId === 'string' && body.productId ? body.productId : video?.productId;
    const product: BwProduct | null = productKey ? getProduct(ctx, productKey) : null;
    let result: BwLintResult;
    if (video) {
      result = lintScenes(video.scenes, { product });
      if (text !== null) {
        const t = lintText(text, { product });
        result = { ok: result.ok && t.ok, issues: [...result.issues, ...t.issues], checkedAt: result.checkedAt };
      }
      updateVideo(ctx, video.id, { lint: result });
    } else {
      result = lintText(text ?? '', { product });
    }
    return c.json(result);
  });

  return r;
}
