import { Hono } from 'hono';
import { BMC_INTERVIEW, RECORD_PATHS, bmcHandoffSchema, type BmcData } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { AgentTaskError, dispatchAgentTask, listAgentTasks } from '../agent-tasks/service.js';
import { BrainError } from '../brain/errors.js';
import { readRecord } from '../brain/records.js';
import { GenbotLinkError } from '../genbot/bots.js';
import { ensureBmcBot, getBmcBot, getBmcBotId, setBmcBot, type BotDeps } from './bot.js';
import { buildBmcMessage } from './message.js';

/** Mount tại /api/business. */
export function businessRoutes(ctx: ServerContext, deps: BotDeps = {}): Hono {
  const r = new Hono();

  r.onError((e, c) => {
    if (e instanceof AgentTaskError) return c.json({ error: e.message }, e.status);
    if (e instanceof GenbotLinkError) return c.json({ error: e.message, code: e.code }, e.status as 400);
    ctx.log(`business: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/bmc-bot', async (c) => c.json(await getBmcBot(ctx, deps)));

  r.post('/bmc-bot/ensure', async (c) => c.json(await ensureBmcBot(ctx, { fetch: deps.fetch, ui: deps.ui })));

  r.put('/bmc-bot', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { botId?: unknown } | null;
    const id = typeof body?.botId === 'string' && body.botId ? body.botId : null;
    return c.json(await setBmcBot(ctx, id, deps));
  });

  r.post('/bmc/handoff', async (c) => {
    const body = bmcHandoffSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!body.success) return c.json({ error: body.error.issues[0]?.message ?? 'Yêu cầu không hợp lệ.' }, 400);
    const { mode, block, note } = body.data;
    if (mode === 'block' && !block) return c.json({ error: 'Chế độ "block" cần chọn khối (block).' }, 400);
    const botId = getBmcBotId(ctx);
    if (!botId) return c.json({ error: 'Chưa có bot dựng BMC. Bấm "Tạo bot" hoặc chọn bot ở AIOS › Mô hình kinh doanh.' }, 409);
    let record: BmcData | null = null;
    try {
      record = (await readRecord(ctx, 'chinh', RECORD_PATHS.bmc)).data as BmcData;
    } catch (e) {
      if (!(e instanceof BrainError)) throw e;
    }
    const message = buildBmcMessage({ mode, block, note, record, questions: BMC_INTERVIEW });
    const task = await dispatchAgentTask(ctx, { kind: 'bmc', subjectId: mode === 'block' ? `${RECORD_PATHS.bmc}#${block}` : RECORD_PATHS.bmc, botId, note, message }, { fetch: deps.fetch });
    return c.json(task);
  });

  r.get('/bmc/tasks', async (c) => c.json({ items: await listAgentTasks(ctx, { kind: 'bmc', limit: 10 }) }));

  return r;
}
