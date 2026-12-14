import { Hono } from 'hono';
import { ZodError } from 'zod';
import { clonePicksActionSchema, clonePicksQuerySchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { AgentTaskError, type AgentTaskDeps } from '../agent-tasks/service.js';
import { actOnClonePicks, createCloneRule, deleteCloneRule, listClonePicks, listCloneRules, previewCloneRule, runCloneRules, updateCloneRule } from './clone-picks.js';
import { DreamError } from './service.js';

/** Đề xuất clone. Mount tại /api/dream. */
export function clonePicksRoutes(ctx: ServerContext, deps: { agent?: AgentTaskDeps; now?: () => number } = {}): Hono {
  const r = new Hono();
  const now = deps.now ?? Date.now;

  r.onError((e, c) => {
    if (e instanceof DreamError || e instanceof AgentTaskError) return c.json({ error: e.message }, e.status);
    if (e instanceof ZodError) return c.json({ error: 'Rule chưa hợp lệ. Kiểm tra tên và các ngưỡng.' }, 400);
    ctx.log(`dream clone-picks: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  const json = async (c: { req: { json: () => Promise<unknown> } }) => c.req.json().catch(() => ({}));
  const idOf = (v: string) => {
    const n = Number(v);
    if (!Number.isInteger(n)) throw new DreamError('Mã rule không hợp lệ.');
    return n;
  };

  r.get('/clone-rules', async (c) => c.json({ rules: await listCloneRules(ctx) }));
  r.post('/clone-rules', async (c) => c.json(await createCloneRule(ctx, await json(c), now), 201));
  r.post('/clone-rules/preview', async (c) => c.json(await previewCloneRule(ctx, await json(c), 12, now)));
  r.post('/clone-rules/run', async (c) => c.json({ added: await runCloneRules(ctx, now) }));
  r.put('/clone-rules/:id', async (c) => c.json(await updateCloneRule(ctx, idOf(c.req.param('id')), await json(c), now)));
  r.delete('/clone-rules/:id', async (c) => {
    await deleteCloneRule(ctx, idOf(c.req.param('id')));
    return c.json({ ok: true });
  });

  r.post('/clone-picks/search', async (c) => {
    const q = clonePicksQuerySchema.safeParse(await json(c));
    if (!q.success) throw new DreamError('Bộ lọc danh sách clone không hợp lệ.');
    return c.json(await listClonePicks(ctx, q.data));
  });
  r.post('/clone-picks/action', async (c) => {
    const a = clonePicksActionSchema.safeParse(await json(c));
    if (!a.success) throw new DreamError('Chọn ít nhất một video (tối đa 100).');
    return c.json(await actOnClonePicks(ctx, a.data, deps.agent));
  });

  return r;
}
