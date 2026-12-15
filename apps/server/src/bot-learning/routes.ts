// API Vòng lặp tự học gọn cho GenBot: /api/bot-learning/*
import { Hono } from 'hono';
import { z } from 'zod';
import {
  botFeedbackStatusSchema,
  botLearningProposalCreateSchema,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { AgentTaskError, dispatchAgentTask, type AgentTaskDeps } from '../agent-tasks/service.js';
import { call, GenbotLinkError, resolveUi, type GenbotDeps } from '../genbot/bots.js';
import { BotLearningError, createProposal, decideProposal, listFeedbacks, setFeedbackStatus } from './service.js';
import { getLearningOverview, runHealthScan, type ScanDeps } from './scanner.js';

export const WEEKLY_LEARNING_PROMPT = `Bạn đang chạy lịch Vòng tự học & dọn dẹp hệ thống hàng tuần (chế độ passive — chỉ làm phiền chủ khi có phát hiện thật).

Thực hiện đúng 3 bước bằng công cụ MCP "aios":
1. Gọi hoc_bot_phan_hoi(days=14) để đọc các lần chủ/nhân viên sửa nháp AI hoặc từ chối duyệt chưa xử lý.
2. Gọi hoc_bot_suc_khoe(windowDays=30, createProposals=true) để kiểm tra Brain OS (file quá dài, conflict, nháp tồn) và kết nối MCP 30 ngày không dùng.
3. Nếu có phản hồi sửa nháp/từ chối lặp lại (hoặc bài học rõ ràng):
   - Rút gọn thành 1–3 đề xuất cụ thể (cập nhật quy tắc vào Bộ nhớ bằng kind="memory", hoặc soạn bản cập nhật SOP bằng kind="brain_note" vào thư mục 00 Nháp).
   - Gọi hoc_bot_de_xuat kèm evidenceFeedbackIds để chủ duyệt 1 chạm tại AIOS › Brain › Tự học. KHÔNG tự ghi đè SOP chính.

Kết thúc:
- Nếu KHÔNG có phản hồi mới và hasFindings=false: trả lời đúng 1 dòng "NO_FINDING: Hệ thống gọn sạch, chưa có đề xuất mới."
- Nếu CÓ phát hiện/đề xuất: tóm tắt tối đa 5 gạch đầu dòng ngắn gọn và dẫn link AIOS › Brain › Tự học (/brain?tab=learning).`;

export interface BotLearningRouteDeps {
  scan?: ScanDeps;
  agent?: AgentTaskDeps;
  genbot?: GenbotDeps;
}

export function botLearningRoutes(ctx: ServerContext, deps: BotLearningRouteDeps = {}): Hono {
  const r = new Hono();

  const handleErr = (c: { json: (b: unknown, s?: number) => Response }, e: unknown) => {
    if (e instanceof BotLearningError) return c.json({ error: e.message }, e.status);
    if (e instanceof AgentTaskError) return c.json({ error: e.message }, e.status);
    if (e instanceof GenbotLinkError) return c.json({ error: e.message, code: e.code }, e.status as 502);
    return c.json({ error: e instanceof Error ? e.message : 'Lỗi không rõ.' }, 500);
  };

  r.get('/overview', async (c) => {
    try {
      const days = Math.min(365, Math.max(1, Number(c.req.query('days')) || 30));
      const rawStatus = c.req.query('status') || 'open';
      const feedbackStatus = rawStatus === 'all' || rawStatus === 'open' || rawStatus === 'processed' || rawStatus === 'dismissed' ? rawStatus : 'open';
      return c.json(await getLearningOverview(ctx, { windowDays: days, feedbackStatus, deps: deps.scan }));
    } catch (e) {
      return handleErr(c, e);
    }
  });

  r.get('/feedbacks', (c) => {
    const rawStatus = c.req.query('status') || 'open';
    const status = rawStatus === 'all' || rawStatus === 'open' || rawStatus === 'processed' || rawStatus === 'dismissed' ? rawStatus : 'open';
    const days = Number(c.req.query('days')) || undefined;
    return c.json({ feedbacks: listFeedbacks(ctx, { status, days }) });
  });

  r.patch('/feedbacks/:id', async (c) => {
    try {
      const id = Number(c.req.param('id'));
      if (!Number.isInteger(id)) return c.json({ error: 'Mã phản hồi không hợp lệ.' }, 400);
      const parsed = z.object({ status: botFeedbackStatusSchema }).safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) return c.json({ error: 'Trạng thái không hợp lệ.' }, 400);
      return c.json({ feedback: setFeedbackStatus(ctx, id, parsed.data.status) });
    } catch (e) {
      return handleErr(c, e);
    }
  });

  r.post('/scan', async (c) => {
    try {
      const body = z.object({ windowDays: z.number().int().min(1).max(365).default(30) }).safeParse(await c.req.json().catch(() => ({})));
      const windowDays = body.success ? body.data.windowDays : 30;
      const health = await runHealthScan(ctx, { windowDays, createProposals: true, deps: deps.scan });
      return c.json({ health });
    } catch (e) {
      return handleErr(c, e);
    }
  });

  r.post('/proposals', async (c) => {
    try {
      const parsed = botLearningProposalCreateSchema.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Dữ liệu đề xuất không hợp lệ.' }, 400);
      const res = createProposal(ctx, { ...parsed.data, proposedBy: parsed.data.proposedBy || 'owner' });
      return c.json(res, res.created ? 201 : 200);
    } catch (e) {
      return handleErr(c, e);
    }
  });

  r.post('/proposals/:id/decide', async (c) => {
    try {
      const id = Number(c.req.param('id'));
      if (!Number.isInteger(id)) return c.json({ error: 'Mã đề xuất không hợp lệ.' }, 400);
      const parsed = z.object({ decision: z.enum(['apply', 'dismiss']) }).safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) return c.json({ error: 'Chọn duyệt (apply) hoặc bỏ qua (dismiss).' }, 400);
      const proposal = await decideProposal(ctx, id, parsed.data.decision);
      return c.json({ proposal });
    } catch (e) {
      return handleErr(c, e);
    }
  });

  // Giao ngay 1 lượt tổng hợp phản hồi + sức khỏe cho bot GenBot đã liên kết.
  r.post('/dispatch', async (c) => {
    try {
      const parsed = z
        .object({
          botId: z.string().trim().min(1, 'Chọn bot GenBot để tổng hợp'),
          note: z.string().trim().max(1000).default(''),
        })
        .safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Thiếu botId.' }, 400);
      const extra = parsed.data.note ? `\n\nGhi chú thêm của chủ: ${parsed.data.note}` : '';
      const task = await dispatchAgentTask(
        ctx,
        {
          kind: 'bot-learning',
          subjectId: `weekly-${new Date().toISOString().slice(0, 10)}`,
          botId: parsed.data.botId,
          note: parsed.data.note || 'Tổng hợp phản hồi & quét Brain OS',
          message: `${WEEKLY_LEARNING_PROMPT}${extra}`,
        },
        deps.agent,
      );
      return c.json({ task });
    } catch (e) {
      return handleErr(c, e);
    }
  });

  // Tạo nhanh Routine định kỳ sáng thứ 6 (08:30) ngay trên GenBot.
  r.post('/routine', async (c) => {
    try {
      const parsed = z
        .object({
          genbotBotId: z.string().trim().min(1, 'Chọn bot GenBot'),
          schedule: z.string().trim().min(5).max(80).default('30 8 * * 5'),
          name: z.string().trim().min(2).max(120).default('Tự học & dọn Brain OS hàng tuần'),
        })
        .safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Dữ liệu lịch không hợp lệ.' }, 400);
      const ui = await resolveUi(deps.genbot ?? {});
      const { status, data } = await call(deps.genbot ?? {}, `${ui}/api/routines`, {
        method: 'POST',
        body: JSON.stringify({
          name: parsed.data.name,
          botId: parsed.data.genbotBotId,
          schedule: parsed.data.schedule,
          prompt: WEEKLY_LEARNING_PROMPT,
          enabled: true,
          overlap: 'skip',
        }),
      });
      if (status < 200 || status >= 300) {
        const msg = data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string'
          ? (data as { error: string }).error
          : `GenBot trả lỗi ${status} khi tạo lịch.`;
        return c.json({ error: msg }, (status >= 400 && status < 600 ? status : 502) as 400);
      }
      return c.json({ ok: true, routine: data });
    } catch (e) {
      return handleErr(c, e);
    }
  });

  return r;
}
