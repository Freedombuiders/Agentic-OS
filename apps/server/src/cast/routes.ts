// /api/cast: thư viện nhân vật (Video Studio › Characters).
import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { CAST_IMAGE_ENGINES, CAST_IMAGE_ROLES, STUDIO_LOCATION_RATIOS, castImageStatusSchema, castPortraitSchema, type CastImageRole } from '@aios/shared';
import type { ServerContext } from '../context.js';
import {
  CastError, MAX_CAST_IMAGE, addCastRoleImage, castImageFile, createCast, deleteCast, drawCastPortrait, getCast, listCast, saveCastImage, syncCastFlow, updateCast, type CastDeps,
} from './service.js';
import { PackError, deletePackImage, failStaleGenerating, generatePack, packImageFile, setPackImageStatus, type PackDeps } from './pack.js';
import {
  LocationError, approveLocationImage, createLocation, deleteLocation, generateLocation, getLocation, listLocations, locationImageFile,
  setLocationImage, updateLocation,
} from './locations.js';
import { ENGINE_KEY, defaultEngine, type ImageEngineRunner } from './engines.js';
import { JUDGE_THRESHOLD_KEY, judgeThreshold } from './judge.js';
import { settingsOf } from '../pg/settings.js';

const MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const mimeOf = (f: string) => MIME[path.extname(f).toLowerCase()] ?? 'application/octet-stream';
const sendFile = (f: string) => new Response(fs.readFileSync(f), { headers: { 'content-type': mimeOf(f), 'cache-control': 'private, max-age=60' } });
const logErr = (ctx: ServerContext, what: string) => (e: unknown) => ctx.log(`${what}: ${e instanceof Error ? e.message : String(e)}`);

/** Mount tại /api/cast. */
export function castRoutes(ctx: ServerContext, deps: CastDeps & PackDeps & { locationImage?: ImageEngineRunner } = {}): Hono {
  const r = new Hono();
  // Ảnh còn "đang tạo" từ lần chạy trước là việc đã mất.
  void failStaleGenerating(ctx).catch(logErr(ctx, 'cast pack'));

  r.onError((e, c) => {
    if (e instanceof CastError || e instanceof PackError || e instanceof LocationError) return c.json({ error: e.message }, e.status);
    ctx.log(`cast: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/', async (c) => c.json({ characters: await listCast(ctx) }));

  // Cài đặt: model mặc định sinh bộ ảnh, ngưỡng điểm giống.
  r.get('/settings', (c) => c.json({ engine: defaultEngine(ctx), threshold: judgeThreshold(ctx), engines: CAST_IMAGE_ENGINES }));
  r.put('/settings', async (c) => {
    const b = (await c.req.json().catch(() => ({}))) as { engine?: string; threshold?: number };
    if (b.engine !== undefined) {
      if (!(CAST_IMAGE_ENGINES as readonly string[]).includes(b.engine)) throw new CastError('Model không hợp lệ.');
      await settingsOf(ctx.db).set(ENGINE_KEY, b.engine);
    }
    if (b.threshold !== undefined) {
      const t = Number(b.threshold);
      if (!(t > 0 && t <= 10)) throw new CastError('Ngưỡng điểm từ 0 đến 10.');
      await settingsOf(ctx.db).set(JUDGE_THRESHOLD_KEY, String(t));
    }
    return c.json({ engine: defaultEngine(ctx), threshold: judgeThreshold(ctx), engines: CAST_IMAGE_ENGINES });
  });

  // ── Thư viện bối cảnh ──
  r.get('/locations', async (c) => c.json({ locations: await listLocations(ctx) }));
  r.post('/locations', async (c) => c.json({ location: await createLocation(ctx, await c.req.json().catch(() => null)) }, 201));
  r.get('/locations/:lid', async (c) => c.json({ location: await getLocation(ctx, c.req.param('lid')) }));
  r.patch('/locations/:lid', async (c) => c.json({ location: await updateLocation(ctx, c.req.param('lid'), await c.req.json().catch(() => null)) }));
  r.delete('/locations/:lid', async (c) => {
    await deleteLocation(ctx, c.req.param('lid'));
    return c.json({ ok: true });
  });
  r.post('/locations/:lid/generate', async (c) => {
    const { location, done } = await generateLocation(ctx, c.req.param('lid'), await c.req.json().catch(() => ({})), deps.locationImage);
    done.catch(logErr(ctx, 'locations'));
    return c.json({ location }, 202);
  });
  const ratioOf = (v: string) => {
    const r = v.replace('x', ':') as (typeof STUDIO_LOCATION_RATIOS)[number];
    if (!STUDIO_LOCATION_RATIOS.includes(r)) throw new LocationError('Tỉ lệ chỉ 9:16 hoặc 16:9.');
    return r;
  };
  r.put('/locations/:lid/image/:ratio', async (c) => {
    if (Number(c.req.header('content-length') ?? 0) > MAX_CAST_IMAGE) throw new LocationError('Ảnh quá lớn (tối đa 15 MB).');
    const buf = Buffer.from(await c.req.arrayBuffer());
    if (!buf.length) throw new LocationError('Chưa có ảnh.');
    return c.json({ location: await setLocationImage(ctx, c.req.param('lid'), ratioOf(c.req.param('ratio')), buf, 'approved') });
  });
  r.patch('/locations/:lid/image/:ratio', async (c) => {
    const b = (await c.req.json().catch(() => ({}))) as { approved?: boolean };
    return c.json({ location: await approveLocationImage(ctx, c.req.param('lid'), ratioOf(c.req.param('ratio')), b.approved !== false) });
  });
  r.get('/locations/:lid/image/:ratio', async (c) => sendFile(await locationImageFile(ctx, c.req.param('lid'), ratioOf(c.req.param('ratio')))));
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

  // ── Bộ ảnh nhân vật ──
  r.post('/:id/images/generate', async (c) => {
    const cast = await getCast(ctx, c.req.param('id'));
    const { images, done } = await generatePack(ctx, cast, await c.req.json().catch(() => null), deps);
    done.catch(logErr(ctx, 'cast pack'));
    return c.json({ images }, 202);
  });
  r.put('/:id/images/:role', async (c) => {
    const role = c.req.param('role') as CastImageRole;
    if (!CAST_IMAGE_ROLES.includes(role)) throw new CastError('Vai ảnh không hợp lệ.');
    if (Number(c.req.header('content-length') ?? 0) > MAX_CAST_IMAGE) throw new CastError('Ảnh quá lớn (tối đa 15 MB).');
    const buf = Buffer.from(await c.req.arrayBuffer());
    return c.json({ character: await addCastRoleImage(ctx, c.req.param('id'), role, buf, c.req.query('outfit') ?? undefined, c.req.query('approved') === '1') });
  });
  r.patch('/:id/images/:imageId', async (c) => {
    const b = castImageStatusSchema.safeParse(await c.req.json().catch(() => null));
    if (!b.success) throw new CastError('Trạng thái chỉ approved, rejected hoặc draft.');
    await setPackImageStatus(ctx, c.req.param('id'), c.req.param('imageId'), b.data.status);
    return c.json({ character: await getCast(ctx, c.req.param('id')) });
  });
  r.delete('/:id/images/:imageId', async (c) => {
    await deletePackImage(ctx, c.req.param('id'), c.req.param('imageId'));
    return c.json({ character: await getCast(ctx, c.req.param('id')) });
  });
  r.get('/:id/images/:imageId/file', async (c) => sendFile(await packImageFile(ctx, c.req.param('id'), c.req.param('imageId'))));

  // Codex vẽ chân dung tham chiếu từ look (1–3 phút), thay ảnh cũ.
  r.post('/:id/portrait', async (c) => {
    const body = castPortraitSchema.safeParse(await c.req.json().catch(() => ({})));
    return c.json({ character: await drawCastPortrait(ctx, c.req.param('id'), body.success ? body.data.note : undefined, deps) });
  });

  // Tạo/đồng bộ dự án Google Flow riêng + đăng ký nhân vật & giọng cố định vào project đó.
  r.post('/:id/flow-sync', async (c) => {
    return c.json({ character: await syncCastFlow(ctx, c.req.param('id'), await c.req.json().catch(() => ({})), deps) });
  });

  return r;
}
