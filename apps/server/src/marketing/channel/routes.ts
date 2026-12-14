import { Hono } from 'hono';
import { channelAnalystRunSchema } from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { MarketingError } from '../util.js';
import { AnalystError, runAnalyst } from './analyst.js';
import { readDashboard } from './dashboard.js';
import { extraSyncRunning, runExtraSync } from './extra-sync.js';
import { readCurve, readPosts, rowsToCsv, type MilestoneSel } from './posts.js';

const parseDays = (v: string | undefined): number => { const n = Number(v); return n === 7 || n === 90 ? n : 28; };
const parseMilestone = (v: string | undefined): MilestoneSel => (v === '24h' || v === '7d' || v === '28d' ? v : 'latest');

/** Mount tại /api/marketing/channel (trước /api/marketing, xem app.ts). */
export function channelRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  r.onError((e, c) => {
    if (e instanceof MarketingError) return c.json({ error: e.message }, e.status);
    if (e instanceof AnalystError) return c.json({ error: e.message }, e.status);
    ctx.log(`channel: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });
  const need = (c: { req: { query: (k: string) => string | undefined } }): string => {
    const id = c.req.query('channelId');
    if (!id) throw new MarketingError('Thiếu channelId.');
    return id;
  };

  r.get('/dashboard', async (c) => {
    const d = await readDashboard(ctx, need(c), parseDays(c.req.query('days')));
    if (!d) throw new MarketingError('Không tìm thấy kênh.', 404);
    return c.json(d);
  });
  r.get('/posts', async (c) => c.json(await readPosts(ctx, need(c), parseDays(c.req.query('days')), parseMilestone(c.req.query('milestone')))));
  r.get('/posts.csv', async (c) => {
    const { rows } = await readPosts(ctx, need(c), parseDays(c.req.query('days')), parseMilestone(c.req.query('milestone')));
    return new Response(rowsToCsv(rows), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="bai-dang.csv"' } });
  });
  r.get('/posts/:id/curve', async (c) => {
    const d = await readCurve(ctx, decodeURIComponent(c.req.param('id')));
    if (!d) throw new MarketingError('Không tìm thấy bài.', 404);
    return c.json(d);
  });
  r.post('/extra-sync', (c) => {
    if (extraSyncRunning()) throw new MarketingError('Đang đồng bộ số đo phụ.', 409);
    void runExtraSync(ctx, { force: true }).catch((e: Error) => ctx.log(`channel extra-sync: ${e.message}`));
    return c.json({ started: true }, 202);
  });
  r.post('/analyst', async (c) => {
    const b = channelAnalystRunSchema.safeParse(await c.req.json().catch(() => null));
    if (!b.success) throw new MarketingError('Thiếu channelId hoặc days không hợp lệ (7, 28, 90).');
    return c.json(await runAnalyst(ctx, b.data.channelId, b.data.days));
  });
  return r;
}
