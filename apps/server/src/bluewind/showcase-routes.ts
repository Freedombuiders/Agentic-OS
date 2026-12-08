// [BW] /api/bluewind/showcase: Thư viện video, media, KOL AI, Radar đối thủ, kịch bản làm lại chờ duyệt.
import { Hono } from 'hono';
import type { ServerContext } from '../context.js';
import { assetResponse } from '../brain/assets.js';
import { call, resolveUi, type GenbotDeps } from '../genbot/bots.js';
import { REMAKE_STATUSES, ShowcaseError, cachedThumb, getRoutineIds, listKols, listLibrary, listRemakes, radar, resolveMedia, updateRemake, type RemakeStatus } from './showcase.js';

export function showcaseRoutes(ctx: ServerContext, genbot: GenbotDeps = {}): Hono {
  const r = new Hono();
  r.onError((e, c) => {
    if (e instanceof ShowcaseError) return c.json({ error: e.message }, e.status);
    ctx.log(`showcase: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/library', (c) => c.json({ items: listLibrary(ctx) }));
  r.get('/media', (c) => {
    const h = resolveMedia(ctx, c.req.query('p') ?? '');
    return assetResponse({ ...h, rel: c.req.query('p') ?? '' }, c.req.header('range'));
  });
  r.get('/kols', (c) => c.json({ kols: listKols(ctx) }));
  r.get('/kols/:id', (c) => {
    const k = listKols(ctx).find((x) => x.id === c.req.param('id'));
    if (!k) throw new ShowcaseError('Không thấy KOL này.', 404);
    return c.json({ kol: k, videos: listLibrary(ctx).filter((v) => v.kol === k.id) });
  });
  r.get('/radar', (c) => c.json(radar(ctx, { days: Number(c.req.query('days')) || 45 })));
  r.get('/thumb', async (c) => {
    const h = await cachedThumb(ctx, c.req.query('u') ?? '');
    return assetResponse({ ...h, rel: '' }, c.req.header('range'));
  });
  r.get('/remakes', (c) => c.json({ remakes: listRemakes(ctx), routines: getRoutineIds(ctx) }));
  r.patch('/remakes/:id', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { status?: string; note?: string } | null;
    const status = body?.status as RemakeStatus | undefined;
    if (status && !REMAKE_STATUSES.includes(status)) throw new ShowcaseError('Trạng thái không hợp lệ.');
    const rm = updateRemake(ctx, c.req.param('id'), { status, note: body?.note });
    // Duyệt xong thì gọi lịch "sản xuất" trên GenBot chạy ngay; GenBot không chạy thì kịch bản vẫn nằm chờ lượt sau.
    let started = false;
    const produce = getRoutineIds(ctx).produce;
    if (status === 'da-duyet' && produce) {
      try {
        const ui = await resolveUi(genbot);
        const res = await call(genbot, `${ui}/api/routines/${produce}/run`, { method: 'POST' });
        started = res.status >= 200 && res.status < 300;
      } catch (e) {
        ctx.log(`showcase: không gọi được lịch sản xuất: ${(e as Error).message}`);
      }
    }
    return c.json({ remake: rm, started });
  });
  return r;
}
