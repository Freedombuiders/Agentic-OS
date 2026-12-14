// /api/kols: trang hồ sơ KOL (nhân vật cast). Hiện có tab Growth.
import { Hono } from 'hono';
import { KOL_GROWTH_PERIODS } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { CastError } from '../cast/service.js';
import { loadKolGrowth } from './growth.js';

/** Mount tại /api/kols. */
export function kolRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  r.onError((e, c) => {
    if (e instanceof CastError) return c.json({ error: e.message }, e.status);
    ctx.log(`kol: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });
  r.get('/:id/growth', async (c) => {
    const days = Number(c.req.query('days') ?? 30);
    if (!(KOL_GROWTH_PERIODS as readonly number[]).includes(days)) return c.json({ error: 'Kỳ chỉ nhận 7, 30 hoặc 90 ngày.' }, 400);
    return c.json(await loadKolGrowth(ctx, c.req.param('id'), days));
  });
  return r;
}
