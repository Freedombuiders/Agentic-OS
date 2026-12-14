import { Hono } from 'hono';
import { addChannelRequestSchema, addVideoRequestSchema, bulkAddChannelsRequestSchema, dreamIsoDateSchema, dreamVideoFilterSchema, dreamVideoFormatSchema, dreamVideoSortSchema, patchChannelFullRequestSchema, saveFilterRequestSchema, scheduleSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { videosToCsv } from './core-csv.js';
import { DreamError, getDreamService } from './service.js';
import { analyzeRoutes } from './analyze-routes.js';
import { getDreamBotId, setDreamBotId } from './bot.js';
import { enqueueAuto } from './feature.js';
import { libraryRoutes } from './library-routes.js';
import { cloneRoutes } from './clone-routes.js';
import { clonePicksRoutes } from './clone-picks-routes.js';

/** Mount tại /api/dream (xem app.ts). */
export function dreamRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  const svc = () => getDreamService(ctx);

  r.onError((e, c) => {
    if (e instanceof DreamError) return c.json({ error: e.message }, e.status);
    ctx.log(`dream: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/channels', async (c) => c.json({ channels: await svc().listChannels() }));

  r.post('/channels', async (c) => {
    const body = addChannelRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) throw new DreamError('Dán link kênh hoặc @tên vào ô nhập.');
    return c.json({ channel: await svc().addChannel(body.data.input, body.data.platform) }, 201);
  });

  r.get('/channels/groups', async (c) => c.json({ groups: await svc().groups() }));

  r.post('/channels/bulk', async (c) => {
    const body = bulkAddChannelsRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) throw new DreamError('Dán ít nhất một link kênh.');
    return c.json(await svc().bulkAddChannels(body.data.text, { platform: body.data.platform, group: body.data.group, nicheId: body.data.nicheId }));
  });

  r.patch('/channels/:id', async (c) => {
    const body = patchChannelFullRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) throw new DreamError('Dữ liệu sửa kênh không hợp lệ.');
    return c.json({ channel: await svc().patchChannel(decodeURIComponent(c.req.param('id')), body.data) });
  });

  r.delete('/channels/:id', async (c) => {
    await svc().deleteChannel(decodeURIComponent(c.req.param('id')));
    return c.json({ ok: true });
  });

  r.get('/videos', async (c) => {
    const q = c.req.query();
    const num = (v: string | undefined) => {
      if (v === undefined || v === '') return undefined;
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? n : undefined;
    };
    const format = dreamVideoFormatSchema.safeParse(q.format);
    const sort = dreamVideoSortSchema.safeParse(q.sort);
    const postedFrom = dreamIsoDateSchema.safeParse(q.postedFrom);
    const postedTo = dreamIsoDateSchema.safeParse(q.postedTo);
    return c.json({
      videos: await svc().listVideos({
                outliersOnly: q.outliersOnly === '1' || q.outliersOnly === 'true',
                platform: q.platform || undefined,
                channel: q.channel || undefined,
                format: format.success ? format.data : undefined,
                minRatio: num(q.minRatio),
                minViews: num(q.minViews),
                days: num(q.days),
                postedFrom: postedFrom.success ? postedFrom.data : undefined,
                postedTo: postedTo.success ? postedTo.data : undefined,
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

  r.post('/videos/search', async (c) => c.json({ videos: await svc().searchVideos(parseFilter(await c.req.json().catch(() => ({})))) }));

  r.get('/videos/export.csv', async (c) => {
    let raw: unknown = {};
    try {
      raw = c.req.query('filter') ? JSON.parse(c.req.query('filter')!) : {};
    } catch {
      throw new DreamError('Bộ lọc video không hợp lệ.');
    }
    const f = parseFilter(raw);
    const csv = videosToCsv(await svc().searchVideos({ ...f, limit: f.limit ?? 500 }));
    return c.body(csv, 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="dream-videos.csv"' });
  });

  r.post('/videos', async (c) => {
    const body = addVideoRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) throw new DreamError('Dán link video vào ô nhập.');
    return c.json({ video: await svc().addVideoByUrl(body.data.url, body.data.analyze ?? true) }, 201);
  });

  r.get('/videos/:id', async (c) => {
    const video = await svc().getVideo(decodeURIComponent(c.req.param('id')));
    if (!video) throw new DreamError('Không thấy video này.', 404);
    return c.json({ video });
  });

  r.get('/filters', async (c) => c.json({ filters: await svc().listFilters() }));
  r.post('/filters', async (c) => {
    const body = saveFilterRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) throw new DreamError('Đặt tên cho bộ lọc (tối đa 60 ký tự).');
    return c.json({ filter: await svc().saveFilter(body.data.name, body.data.filter) }, 201);
  });
  r.delete('/filters/:id', async (c) => {
    await svc().deleteFilter(Number(c.req.param('id')));
    return c.json({ ok: true });
  });

  // body {channelIds?}: chỉ quét các kênh này (vd kênh vừa thêm); bỏ trống = mọi kênh đang theo dõi
  r.post('/scan', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { channelIds?: unknown } | null;
    const ids = Array.isArray(body?.channelIds) ? body.channelIds.filter((x): x is string => typeof x === 'string').slice(0, 100) : undefined;
    return c.json(await svc().startScan('manual', ids?.length ? ids : undefined), 202);
  });
  r.get('/scan/latest', async (c) => c.json({ run: await svc().latestRun() }));

  r.get('/schedule', (c) => c.json({ schedule: svc().getSchedule() }));
  r.put('/schedule', async (c) => {
    const body = scheduleSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) throw new DreamError('Giờ quét phải dạng HH:MM, ví dụ 06:30.');
    return c.json({ schedule: svc().setSchedule(body.data) });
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
  r.route('/', clonePicksRoutes(ctx));
  r.route('/', libraryRoutes(ctx, { enqueue: async (videoId) => await enqueueAuto(ctx, videoId) }));

  return r;
}
