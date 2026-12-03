import { Hono } from 'hono';
import { dreamCloneRequestSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { AgentTaskError, dispatchAgentTask, listLatestAgentTasks } from '../agent-tasks/service.js';
import { buildCloneMessage, getCloneBot, getCloneBotId, setCloneBot, type CloneDeps } from './clone.js';
import { DreamError, getDreamService } from './service.js';

/** Mount tại /api/dream. */
export function cloneRoutes(ctx: ServerContext, deps: CloneDeps = {}): Hono {
  const r = new Hono();

  r.onError((e, c) => {
    if (e instanceof DreamError || e instanceof AgentTaskError) return c.json({ error: e.message }, e.status);
    ctx.log(`dream clone: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/clone-bot', async (c) => c.json({ cloneBot: await getCloneBot(ctx, deps) }));

  r.put('/clone-bot', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { botId?: unknown } | null;
    const id = typeof body?.botId === 'string' && body.botId ? body.botId : null;
    return c.json({ cloneBot: await setCloneBot(ctx, id, deps) });
  });

  r.post('/videos/:id/clone', async (c) => {
    const body = dreamCloneRequestSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!body.success) throw new DreamError('Yêu cầu thêm quá dài (tối đa 2000 ký tự).');
    const botId = getCloneBotId(ctx);
    if (!botId) throw new DreamError('Chưa chọn bot làm video. Chọn bot ở hộp Clone video.');
    const video = getDreamService(ctx).getVideo(decodeURIComponent(c.req.param('id')));
    if (!video) throw new DreamError('Không thấy video này.', 404);
    const task = await dispatchAgentTask(ctx, {
      kind: 'dream-clone', subjectId: video.id, botId, note: body.data.note, message: buildCloneMessage(ctx, video, body.data.note),
    }, { fetch: deps.fetch });
    return c.json({ task }, 201);
  });

  r.get('/clone-tasks', (c) => c.json({ tasks: listLatestAgentTasks(ctx, 'dream-clone') }));

  return r;
}
