// Danh sách mọi việc đã giao cho bot GenBot (màn Runs, Approvals, Hub, Bot City).
import { Hono } from 'hono';
import { AGENT_TASK_KINDS, AGENT_TASK_STATUSES, type AgentTask, type AgentTaskKind, type AgentTaskStats, type AgentTaskStatus } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { localDay } from '../bots/service.js';
import { followUpAgentTask, getAgentTask, listAgentTasks, refreshAgentTasksDone, AgentTaskError } from './service.js';

/** Mount tại /api/agent-tasks. */
export function agentTasksRoutes(ctx: ServerContext): Hono {
  const r = new Hono();

  r.onError((e, c) => {
    if (e instanceof AgentTaskError) return c.json({ error: e.message }, e.status);
    ctx.log(`agent-tasks: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/', (c) => {
    const status = c.req.query('status');
    const kind = c.req.query('kind');
    const bot = c.req.query('bot');
    const limit = Math.min(500, Math.max(1, Number(c.req.query('limit')) || 100));
    refreshAgentTasksDone(ctx, 'dream-clone');
    const tasks: AgentTask[] = listAgentTasks(ctx, {
      status: (AGENT_TASK_STATUSES as readonly string[]).includes(status ?? '') ? (status as AgentTaskStatus) : undefined,
      kind: (AGENT_TASK_KINDS as readonly string[]).includes(kind ?? '') ? (kind as AgentTaskKind) : undefined,
      botId: bot || undefined,
      limit,
    });
    return c.json({ tasks });
  });

  r.get('/stats', (c) => {
    refreshAgentTasksDone(ctx, 'dream-clone');
    const today = localDay(new Date());
    const row = ctx.db
      .prepare(
        `SELECT
           SUM(status = 'sent') AS running,
           SUM(status = 'needs_approval') AS needsApproval,
           SUM(status = 'error') AS failed,
           SUM(status = 'done' AND substr(updated_at,1,10) = ?) AS doneToday,
           COUNT(*) AS total
         FROM agent_tasks`,
      )
      .get(today) as Record<string, number | null>;
    const stats: AgentTaskStats = {
      running: row.running ?? 0, needsApproval: row.needsApproval ?? 0, failed: row.failed ?? 0, doneToday: row.doneToday ?? 0, total: row.total ?? 0,
    };
    return c.json({ stats });
  });

  r.get('/:id', (c) => {
    const task = getAgentTask(ctx, c.req.param('id'));
    if (!task) throw new AgentTaskError('Không thấy việc này.', 404);
    return c.json({ task });
  });

  r.post('/:id/follow-up', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { message?: unknown } | null;
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    if (!message) throw new AgentTaskError('Nhập lời nhắn cho bot.');
    return c.json({ task: await followUpAgentTask(ctx, c.req.param('id'), message.slice(0, 4000)) });
  });

  return r;
}
