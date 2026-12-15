// Công cụ MCP "aios" cho Vòng lặp tự học gọn của GenBot (gắn vào mcp/tools.ts bằng ...BOT_LEARNING_TOOLS).
// Thiết kế để Routine định kỳ của GenBot (vd sáng thứ 6) đọc phản hồi sửa nháp + quét sức khỏe Brain/MCP
// rồi chỉ gửi đề xuất chờ chủ duyệt (không bao giờ tự ghi đè SOP chính hay tự tắt kết nối).
import { z } from 'zod';
import {
  BOT_FEEDBACK_AREAS,
  MEMORY_TYPES,
  botLearningProposalCreateSchema,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { Tool } from '../mcp/tools.js';
import { createProposal, listFeedbacks } from './service.js';
import { runHealthScan } from './scanner.js';

const tool = <S extends z.ZodType>(
  name: string,
  description: string,
  schema: S,
  run: (ctx: ServerContext, args: z.infer<S>) => unknown | Promise<unknown>,
): Tool => ({ name, description, schema, run: run as Tool['run'] });

export const BOT_LEARNING_TOOLS: Tool[] = [
  tool(
    'hoc_bot_phan_hoi',
    'Đọc danh sách phản hồi chưa xử lý khi chủ/nhân viên SỬA NHÁP AI (CSKH Zalo/Pancake) hoặc TỪ CHỐI DUYỆT (quảng cáo, nội dung). Gọi trong routine tổng hợp hàng tuần để rút ra các lỗi bot hay lặp lại (giọng văn, giá, chính sách, cách tư vấn) trước khi gửi đề xuất cập nhật SOP/Bộ nhớ bằng hoc_bot_de_xuat.',
    z.object({
      area: z.enum(BOT_FEEDBACK_AREAS).optional().describe('Lọc theo khu vực: care, ads, content, other'),
      days: z.number().int().min(1).max(180).default(14).describe('Số ngày gần nhất (mặc định 14)'),
      limit: z.number().int().min(1).max(100).default(40),
    }),
    (ctx, a) => {
      const items = listFeedbacks(ctx, { status: 'open', area: a.area, days: a.days, limit: a.limit });
      return {
        count: items.length,
        hasFindings: items.length > 0,
        items: items.map((f) => ({
          id: f.id,
          area: f.area,
          action: f.action,
          bot: f.botId,
          context: f.contextSummary,
          originalText: f.originalText,
          finalText: f.finalText,
          reason: f.reason,
          createdAt: f.createdAt,
        })),
        nextStep: items.length
          ? 'Gom các lỗi lặp lại thành 1–3 bài học ngắn gọn, rồi gọi hoc_bot_de_xuat (kind="memory" hoặc kind="brain_note") kèm evidenceFeedbackIds để chủ duyệt. KHÔNG tự sửa SOP chính.'
          : 'Chưa có phản hồi mới nào cần tổng hợp.',
      };
    },
  ),

  tool(
    'hoc_bot_suc_khoe',
    'Quét sức khỏe Brain OS (file quá dài >12k ký tự, file conflict đồng bộ, thư mục nháp tồn đọng, SOUL quá dài) và thống kê lượt gọi kết nối MCP (phát hiện kết nối 30 ngày không bot nào dùng). Hỗ trợ routine chạy kiểu passive: nếu hasFindings=false thì không cần báo chủ.',
    z.object({
      windowDays: z.number().int().min(7).max(180).default(30),
      createProposals: z.boolean().default(false).describe('True để tự tạo thẻ đề xuất tắt MCP thừa / dọn Brain chờ chủ duyệt'),
    }),
    async (ctx, a) => {
      const report = await runHealthScan(ctx, { windowDays: a.windowDays, createProposals: a.createProposals });
      return {
        scannedAt: report.scannedAt,
        windowDays: report.windowDays,
        hasFindings: report.hasFindings,
        unusedConnections: report.unusedConnections.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          allowedTools: c.allowedTools,
          ageDays: c.ageDays,
        })),
        hygieneIssues: report.hygieneIssues.slice(0, 20),
        totalHygieneIssues: report.hygieneIssues.length,
        summary: report.hasFindings
          ? `Phát hiện ${report.unusedConnections.length} kết nối MCP thừa và ${report.hygieneIssues.length} vấn đề Brain OS/SOUL.`
          : 'Brain OS và các kết nối MCP đang gọn sạch, không có vấn đề cần báo.',
      };
    },
  ),

  tool(
    'hoc_bot_de_xuat',
    'Gửi một ĐỀ XUẤT cập nhật Bộ nhớ (kind="memory"), ghi chú SOP Brain OS (kind="brain_note"), tắt MCP thừa (kind="mcp_retire") hoặc dọn Brain (kind="brain_hygiene") vào hàng chờ duyệt tại AIOS › Brain › Tự học. Chủ bấm Duyệt thì AIOS mới áp dụng và đánh dấu các feedback liên quan đã học.',
    botLearningProposalCreateSchema
      .extend({
        memoryType: z.enum(MEMORY_TYPES).optional(),
        bot: z.string().trim().max(80).optional().describe('Tên bot gửi đề xuất'),
      })
      .omit({ proposedBy: true }),
    (ctx, a) => {
      const { bot, ...rest } = a;
      const { proposal, created } = createProposal(ctx, {
        ...rest,
        proposedBy: bot ? `bot:${bot}` : 'bot',
      });
      return {
        ok: true,
        created,
        proposalId: proposal.id,
        status: proposal.status,
        note: created
          ? `Đã gửi đề xuất #${proposal.id} ("${proposal.title}") vào AIOS › Brain › Tự học để chủ duyệt.`
          : `Đã cập nhật đề xuất #${proposal.id} đang chờ duyệt.`,
      };
    },
  ),
];
