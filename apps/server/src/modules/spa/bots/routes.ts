// /api/spa/bots — Đội bot Spa (department GenBot "lenxy-spa").
// GET /bots · POST /bots/setup · PATCH /bots/settings · POST /bots/ask · POST|DELETE /bots/:role/routine
import { Hono } from 'hono';
import type { Context } from 'hono';
import { ZodError } from 'zod';
import { SPA_BOT_ROLES, spaBotAskSchema, spaBotSettingsPatchSchema, type SpaBotRole } from '@aios/shared';
import type { ServerContext } from '../../../context.js';
import { AgentTaskError } from '../../../agent-tasks/service.js';
import { GenbotLinkError } from '../../../genbot/bots.js';
import { requirePerm } from '../perm.js';
import { pgError } from '../db/pg.js';
import type { SpaStores } from '../stores.js';
import { SpaBotError, askSpaBot, disableRoutine, enableRoutine, getSpaTeam, setupSpaTeam, type SpaBotDeps } from './team.js';

const fail = (c: Context, status: number, code: string, message: string) => c.json({ error: { code, message } }, status as 400);

const actorOf = (c: Context): string => (c.get('actor') as { staffId?: string } | undefined)?.staffId ?? 'system';

function roleParam(c: Context): SpaBotRole {
  const r = c.req.param('role');
  if (!r || !(SPA_BOT_ROLES as readonly string[]).includes(r)) throw new SpaBotError('Vai không hợp lệ.', 404);
  return r as SpaBotRole;
}

export function spaBotRoutes(ctx: ServerContext, stores: SpaStores, extra: SpaBotDeps = {}): Hono {
  const app = new Hono();
  // Dữ liệu spa (cài đặt, khách, nhật ký) qua stores.bots; bảng AIOS bots/agent_tasks vẫn ở ctx.db.
  const deps: SpaBotDeps = { ...extra, stores };
  const bots = stores.bots;
  app.onError((err, c) => {
    if (err instanceof SpaBotError) return fail(c, err.status, 'bot', err.message);
    if (err instanceof GenbotLinkError) return fail(c, err.status, err.code.toLowerCase(), err.message);
    if (err instanceof AgentTaskError) return fail(c, err.status, 'task', err.message);
    if (err instanceof ZodError) return fail(c, 400, 'validation', err.issues[0]?.message ?? 'Dữ liệu gửi lên không hợp lệ.');
    if (pgError(err)?.code?.startsWith('23')) return fail(c, 409, 'conflict', 'Dữ liệu bị trùng hoặc không còn.');
    ctx.log(`[spa-bot] lỗi: ${err instanceof Error ? err.message : 'không rõ'}`);
    return fail(c, 500, 'server', 'Lỗi máy chủ.');
  });

  app.get('/bots', requirePerm('bot.view'), async (c) => c.json(await getSpaTeam(ctx, deps)));

  app.post('/bots/setup', requirePerm('bot.settings'), async (c) => {
    const team = await setupSpaTeam(ctx, deps);
    await bots.auditBot({ actorId: actorOf(c), action: 'bot.setup', entityId: 'lenxy-spa', after: { ready: team.ready } });
    return c.json(team);
  });

  app.patch('/bots/settings', requirePerm('bot.settings'), async (c) => {
    const patch = spaBotSettingsPatchSchema.parse(await c.req.json().catch(() => ({})));
    return c.json(await bots.updateBotSettings(patch, actorOf(c)));
  });

  app.post('/bots/ask', requirePerm('bot.assign'), async (c) => {
    const ask = spaBotAskSchema.parse(await c.req.json().catch(() => ({})));
    const task = await askSpaBot(ctx, ask, deps);
    await bots.auditBot({ actorId: actorOf(c), action: 'bot.ask', entityId: ask.role, after: { taskId: task.id, note: task.note } });
    return c.json({ task }, 201);
  });

  app.post('/bots/:role/routine', requirePerm('bot.settings'), async (c) => {
    const role = roleParam(c);
    const id = await enableRoutine(ctx, role, deps);
    await bots.auditBot({ actorId: actorOf(c), action: 'bot.routine.on', entityId: role, after: { routineId: id } });
    return c.json({ routineId: id }, 201);
  });

  app.delete('/bots/:role/routine', requirePerm('bot.settings'), async (c) => {
    const role = roleParam(c);
    await disableRoutine(ctx, role, deps);
    await bots.auditBot({ actorId: actorOf(c), action: 'bot.routine.off', entityId: role });
    return c.json({ ok: true });
  });
  return app;
}
