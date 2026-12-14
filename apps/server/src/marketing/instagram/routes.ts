import { Hono } from 'hono';
import type { ServerContext } from '../../context.js';
import { isRunning, runInstagramSync, instagramStatus } from './sync.js';

/** Mount tại /api/marketing/instagram (xem app.ts). */
export function instagramRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  r.post('/sync', (c) => {
    if (!isRunning()) void runInstagramSync(ctx).catch((e) => ctx.log(`instagram: ${(e as Error).message}`));
    return c.json({ started: true }, 202);
  });
  r.get('/status', async (c) => c.json(await instagramStatus(ctx)));
  return r;
}
