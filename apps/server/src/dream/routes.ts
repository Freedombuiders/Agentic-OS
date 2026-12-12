import { Hono } from 'hono';
import { addChannelRequestSchema, addVideoRequestSchema, bulkAddChannelsRequestSchema, dreamVideoFilterSchema, dreamVideoFormatSchema, dreamVideoSortSchema, patchChannelFullRequestSchema, saveFilterRequestSchema, scheduleSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { videosToCsv } from './core-csv.js';
import { DreamError, getDreamService } from './service.js';
import { analyzeRoutes } from './analyze-routes.js';
import { getDreamBotId, setDreamBotId } from './bot.js';
import { enqueueAuto } from './feature.js';
import { libraryRoutes } from './library-routes.js';
import { cloneRoutes } from './clone-routes.js';
import { getThumbCache, sniffImage } from './thumbs.js';

/** Mount tại /api/dream (xem app.ts). */
export function dreamRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  const svc = () => getDreamService(ctx);

  r.onError((e, c) => {
    if (e instanceof DreamError) return c.json({ error: e.message }, e.status);
    ctx.log(`dream: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/channels', (c) => c.json({ channels: svc().listChannels() }));

  r.post('/channels', async (c) => {
    const body = addChannelRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) throw new DreamError('Dán link kênh hoặc @tên vào ô nhập.');
    return c.json({ channel: await svc().addChannel(body.data.input, body.data.platform) }, 201);
  });

  r.get('/channels/groups', (c) => c.json({ groups: svc().groups() }));

  r.post('/channels/bulk', async (c) => {
    const body = bulkAddChannelsRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) throw new DreamError('Dán ít nhất một link kênh.');
    return c.json(await svc().bulkAddChannels(body.data.text, { platform: body.data.platform, group: body.data.group }));
  });

  r.patch('/channels/:id', async (c) => {
    const body = patchChannelFullRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) throw new DreamError('Dữ liệu sửa kênh không hợp lệ.');
    return c.json({ channel: svc().patchChannel(decodeURIComponent(c.req.param('id')), body.data) });
  });

  r.delete('/channels/:id', (c) => {
    svc().deleteChannel(decodeURIComponent(c.req.param('id')));
    return c.json({ ok: true });
  });

  r.get('/videos', (c) => {
    const q = c.req.query();
    const num = (v: string | undefined) => {
      if (v === undefined || v === '') return undefined;
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? n : undefined;
    };
    const format = dreamVideoFormatSchema.safeParse(q.format);
    const sort = dreamVideoSortSchema.safeParse(q.sort);
    return c.json({
      videos: svc().listVideos({
        outliersOnly: q.outliersOnly === '1' || q.outliersOnly === 'true',
        platform: q.platform || undefined,
        channel: q.channel || undefined,
        format: format.success ? format.data : undefined,
        minRatio: num(q.minRatio),
        minViews: num(q.minViews),
        days: num(q.days),
        q: q.q?.slice(0, 200) || undefined,
        sort: sort.success ? sort.data : undefined,
        limit: num(q.limit),
      }),
    });
  });

  const parseFilter = (v: unknown) => {
    const f = dreamVideoFilterSchema.safeParse(v ?? {});
    if (!f.success) throw new DreamError('Bộ lọc video không hợp lệ.');
    return f.data;
  };

  r.post('/videos/search', async (c) => c.json({ videos: svc().searchVideos(parseFilter(await c.req.json().catch(() => ({})))) }));

  r.get('/videos/export.csv', (c) => {
    let raw: unknown = {};
    try {
      raw = c.req.query('filter') ? JSON.parse(c.req.query('filter')!) : {};
    } catch {
      throw new DreamError('Bộ lọc video không hợp lệ.');
    }
    const f = parseFilter(raw);
    const csv = videosToCsv(svc().searchVideos({ ...f, limit: f.limit ?? 500 }));
    return c.body(csv, 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="dream-videos.csv"' });
  });

  r.post('/videos', async (c) => {
    const body = addVideoRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) throw new DreamError('Dán link video vào ô nhập.');
    return c.json({ video: await svc().addVideoByUrl(body.data.url, body.data.analyze ?? true) }, 201);
  });

  r.get('/videos/:id', (c) => {
    const video = svc().getVideo(decodeURIComponent(c.req.param('id')));
    if (!video) throw new DreamError('Không thấy video này.', 404);
    return c.json({ video });
  });

  r.get('/filters', (c) => c.json({ filters: svc().listFilters() }));
  r.post('/filters', async (c) => {
    const body = saveFilterRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) throw new DreamError('Đặt tên cho bộ lọc (tối đa 60 ký tự).');
    return c.json({ filter: svc().saveFilter(body.data.name, body.data.filter) }, 201);
  });
  r.delete('/filters/:id', (c) => {
    svc().deleteFilter(Number(c.req.param('id')));
    return c.json({ ok: true });
  });

  r.post('/scan', (c) => c.json(svc().startScan('manual'), 202));
  r.get('/scan/latest', (c) => c.json({ run: svc().latestRun() }));

  r.get('/schedule', (c) => c.json({ schedule: svc().getSchedule() }));
  r.put('/schedule', async (c) => {
    const body = scheduleSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) throw new DreamError('Giờ quét phải dạng HH:MM, ví dụ 06:30.');
    return c.json({ schedule: svc().setSchedule(body.data) });
  });

  // Ảnh bìa qua bản lưu trên máy (link ảnh TikTok/Facebook/Instagram hết hạn sau vài ngày). ?u=<link ảnh> hoặc ?id=<mã video>.
  r.get('/thumb', async (c) => {
    const cache = getThumbCache(ctx);
    const u = c.req.query('u')?.slice(0, 4000) ?? '';
    const id = c.req.query('id') || (u ? cache.videoIdForThumb(u) : null);
    const buf = id ? await cache.get(id) : null;
    if (!buf) return c.body(null, 404);
    return c.body(new Uint8Array(buf), 200, { 'Content-Type': sniffImage(buf) ?? 'image/jpeg', 'Cache-Control': 'private, max-age=86400' });
  });

  // Bot GenBot cho mọi lệnh AI của Dream 100.
  r.get('/bot', (c) => c.json({ botId: getDreamBotId(ctx) }));
  r.put('/bot', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { botId?: unknown } | null;
    const id = typeof body?.botId === 'string' && body.botId ? body.botId : null;
    return c.json({ botId: setDreamBotId(ctx, id) });
  });

  // Phân tích sâu, kho hook, ý tưởng, quy tắc, kịch bản: router con, mỗi router tự bắt DreamError.
  r.route('/', analyzeRoutes(ctx));
  r.route('/', cloneRoutes(ctx));
  r.route('/', libraryRoutes(ctx, { enqueue: (videoId) => enqueueAuto(ctx, videoId) }));

  return r;
}
