import { Hono } from 'hono';
import type { ServerContext } from '../../context.js';
import { isRunning, runYoutubeSync, youtubeStatus } from './sync.js';

/** Mount tại /api/marketing/youtube (xem app.ts). */
export function youtubeRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  r.post('/sync', (c) => {
    if (!isRunning()) void runYoutubeSync(ctx).catch((e) => ctx.log(`youtube: ${(e as Error).message}`));
    return c.json({ started: true }, 202);
  });
  r.get('/status', async (c) => c.json(await youtubeStatus(ctx)));
  return r;
}
