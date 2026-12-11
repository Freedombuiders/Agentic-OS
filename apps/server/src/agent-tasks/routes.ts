// Danh sách mọi việc đã giao cho bot GenBot (màn Runs, Approvals, Hub, Bot City).
import { Hono } from 'hono';
import { AGENT_TASK_KINDS, AGENT_TASK_STATUSES, type AgentTask, type AgentTaskKind, type AgentTaskStats, type AgentTaskStatus } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { localDay } from '../bots/service.js';
import { followUpAgentTask, getAgentTask, listAgentTasks, refreshAgentTasksDone, AgentTaskError } from './service.js';

const count = async (ctx: ServerContext, sql: string): Promise<number> => {
  try {
    return ((await ctx.db.prepare(sql).get()) as { n: number }).n;
  } catch {
    return 0; // bảng nguồn chưa có
  }
};

/** Mọi thứ đang chờ người: việc bot chờ duyệt + bài Kane chờ duyệt + nháp Zalo + thay đổi quảng cáo + video Studio chờ duyệt. */
export async function reviewTotal(ctx: ServerContext, needsApproval: number): Promise<number> {
  return needsApproval
    + await count(ctx, "SELECT COUNT(*) AS n FROM kane_jobs WHERE stage = 'review'")
    + await count(ctx, "SELECT COUNT(*) AS n FROM care_drafts WHERE status = 'open'")
    + await count(ctx, "SELECT COUNT(*) AS n FROM mkt_ad_actions WHERE status = 'pending'")
    + await count(ctx, "SELECT COUNT(*) AS n FROM studio_jobs WHERE status = 'review'");
}

/** Mount tại /api/agent-tasks. */
export function agentTasksRoutes(ctx: ServerContext): Hono {
  const r = new Hono();

  r.onError((e, c) => {
    if (e instanceof AgentTaskError) return c.json({ error: e.message }, e.status);
    ctx.log(`agent-tasks: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/', async (c) => {
    const status = c.req.query('status');
    const kind = c.req.query('kind');
    const bot = c.req.query('bot');
    const limit = Math.min(500, Math.max(1, Number(c.req.query('limit')) || 100));
    const tasks: AgentTask[] = await listAgentTasks(ctx, {
          status: (AGENT_TASK_STATUSES as readonly string[]).includes(status ?? '') ? (status as AgentTaskStatus) : undefined,
          kind: (AGENT_TASK_KINDS as readonly string[]).includes(kind ?? '') ? (kind as AgentTaskKind) : undefined,
          botId: bot || undefined,
          limit,
        });
    return c.json({ tasks });
  });

  r.get('/stats', async (c) => {
    await refreshAgentTasksDone(ctx);
    const today = localDay(new Date());
    const row = (await ctx.db
          .prepare(
            `SELECT
           SUM(status = 'queued') AS queued,
           SUM(status = 'sent') AS running,
           SUM(status = 'needs_approval') AS needsApproval,
           SUM(status = 'error') AS failed,
           SUM(status = 'done' AND substr(updated_at,1,10) = ?) AS doneToday,
           COUNT(*) AS total
         FROM agent_tasks`,
          )
          .get(today)) as Record<string, number | null>;
    const stats: AgentTaskStats = {
      queued: row.queued ?? 0, running: row.running ?? 0, needsApproval: row.needsApproval ?? 0, failed: row.failed ?? 0, doneToday: row.doneToday ?? 0, total: row.total ?? 0,
      reviewTotal: await reviewTotal(ctx, row.needsApproval ?? 0),
    };
    return c.json({ stats });
  });

  r.get('/:id', async (c) => {
    const task = await getAgentTask(ctx, c.req.param('id'));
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
