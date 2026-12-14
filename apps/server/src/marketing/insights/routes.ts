import { Hono } from 'hono';
import fs from 'node:fs';
import path from 'node:path';
import type { MktInsightsHistory, MktInsightsStatus } from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { insightsStatus, runInsightsSync, thumbsDir, isRunning } from './sync.js';

export const THUMB_RE = /^[a-f0-9]{40}\.jpg$/;

/** Mount tại /api/marketing/insights (xem app.ts). */
export function insightsRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  r.post('/sync', (c) => {
    if (!isRunning()) void runInsightsSync(ctx, { force: true }).catch((e) => ctx.log(`insights: ${(e as Error).message}`));
    return c.json({ started: true }, 202);
  });
  r.get('/status', async (c) => c.json(await insightsStatus(ctx) satisfies MktInsightsStatus));
  r.get('/thumbs/:file', (c) => {
    const f = c.req.param('file');
    if (!THUMB_RE.test(f)) return c.json({ error: 'Không có ảnh.' }, 404);
    const p = path.join(thumbsDir(ctx), f);
    if (!fs.existsSync(p)) return c.json({ error: 'Không có ảnh.' }, 404);
    return new Response(new Uint8Array(fs.readFileSync(p)), {
      headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=604800, immutable' },
    });
  });
  r.get('/posts/:id/history', async (c) => {
    const id = c.req.param('id');
    const rows = (await ctx.db.prepare(
          'SELECT captured_at, age_hours, milestone, views, reach, reactions, comments, shares FROM mkt_post_metrics WHERE post_id = ? ORDER BY captured_at ASC',
        ).all(id)) as Record<string, any>[];
    const body: MktInsightsHistory = {
      postId: id,
      snapshots: rows.map((x) => ({
        capturedAt: x.captured_at, ageHours: x.age_hours, milestone: x.milestone,
        views: x.views, reach: x.reach, reactions: x.reactions, comments: x.comments, shares: x.shares,
      })),
    };
    return c.json(body);
  });
  return r;
}
