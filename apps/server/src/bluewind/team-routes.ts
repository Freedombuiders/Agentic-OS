// /api/bluewind/team: tình trạng đội bot, dựng đội bên GenBot, giao việc cho từng vai.
import { Hono } from 'hono';
import { ZodError } from 'zod';
import { bwAskSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { AgentTaskError } from '../agent-tasks/service.js';
import { GenbotLinkError } from '../genbot/bots.js';
import { ensureBluewindTeam } from './department.js';
import { BwError } from './errors.js';
import { askRole, getTeamStatus, type BwTeamDeps } from './team.js';

export function bluewindTeamRoutes(ctx: ServerContext, deps: BwTeamDeps = {}): Hono {
  const app = new Hono();

  app.onError((err, c) => {
    if (err instanceof BwError) return c.json({ error: err.message }, err.status);
    if (err instanceof GenbotLinkError) return c.json({ error: err.message, code: err.code }, err.status as 400 | 403 | 404 | 409 | 502 | 503);
    if (err instanceof AgentTaskError) return c.json({ error: err.message }, err.status);
    if (err instanceof ZodError) return c.json({ error: err.issues[0]?.message ?? 'Dữ liệu gửi lên không hợp lệ.' }, 400);
    ctx.log(`[bluewind] lỗi đội bot: ${err instanceof Error ? err.message : 'không rõ'}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  app.get('/', async (c) => c.json(await getTeamStatus(ctx, deps)));
  app.post('/setup', async (c) => c.json(await ensureBluewindTeam(ctx, deps)));
  app.post('/ask', async (c) => {
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BwError('Dữ liệu gửi lên không hợp lệ.');
    return c.json({ task: await askRole(ctx, bwAskSchema.parse(body), deps) }, 201);
  });
  return app;
}
