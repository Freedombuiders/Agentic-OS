import { Hono } from 'hono';
import type { ServerContext } from '../context.js';
import { GenbotLinkError, linkGenbotBot, listGenbotBots, type GenbotDeps } from './bots.js';

/** Mount tại /api/genbot (xem app.ts). Không bao giờ trả khoá ra ngoài. */
export function genbotBotsRoutes(ctx: ServerContext, deps: GenbotDeps = {}): Hono {
  const r = new Hono();
  const fail = (c: { json: (b: unknown, s: number) => Response }, e: unknown) => {
    if (e instanceof GenbotLinkError) return c.json({ error: e.message, code: e.code }, e.status);
    return c.json({ error: 'Lỗi không rõ khi gọi GenBot.', code: 'GENBOT_ERROR' }, 500);
  };
  r.get('/bots', async (c) => {
    try {
      return c.json(await listGenbotBots(ctx, deps));
    } catch (e) {
      return fail(c, e);
    }
  });
  r.post('/bots/:id/link', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { replaceKey?: unknown } | null;
    try {
      return c.json(await linkGenbotBot(ctx, c.req.param('id'), { replaceKey: body?.replaceKey === true }, deps));
    } catch (e) {
      return fail(c, e);
    }
  });
  return r;
}
