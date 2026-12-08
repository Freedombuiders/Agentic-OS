// Tool MCP "aios" cho Đội bot Spa: bot gọi spa_bot_huong_dan đầu tiên mỗi lần nhận việc.
import { z } from 'zod';
import { SPA_BOT_CHANNEL_LABEL, SPA_BOT_ROLES, SPA_BOT_ROLE_META, SPA_BOT_SECTION, spaBotName, type SpaBotRole } from '@aios/shared';
import type { ServerContext } from '../../../context.js';
import type { Tool } from '../../../mcp/tools.js';
import { ROLE_TOOLS, SPA_BOT_RULES, defaultTask, skillsOf } from './roles.js';
import { spaStoresFor } from '../stores.js';

/** Cài đặt đọc qua store spa của ctx (SQLite cũ hoặc Postgres). */
export async function spaBotGuide(ctx: ServerContext, role?: SpaBotRole) {
  const s = await spaStoresFor(ctx).bots.getBotSettings();
  const roles = (role ? [role] : [...SPA_BOT_ROLES]).map((r) => ({
    role: r,
    bot: spaBotName(r),
    label: SPA_BOT_ROLE_META[r].label,
    summary: SPA_BOT_ROLE_META[r].summary,
    skills: skillsOf(r),
    tools: ROLE_TOOLS[r],
    defaultTask: defaultTask(r),
  }));
  return {
    department: SPA_BOT_SECTION,
    clinicName: s.clinicName,
    channel: SPA_BOT_CHANNEL_LABEL[s.channel],
    handoff: s.handoff,
    rules: SPA_BOT_RULES,
    roles,
    team: role ? SPA_BOT_ROLES.map((r) => ({ role: r, bot: spaBotName(r), label: SPA_BOT_ROLE_META[r].label })) : undefined,
  };
}

export const SPA_BOT_TOOLS: Tool[] = [
  {
    name: 'spa_bot_huong_dan',
    description: `Đội bot Lenxy Spa (department GenBot "${SPA_BOT_SECTION}"): GỌI ĐẦU TIÊN khi nhận việc spa. Trả vai của bạn (tư vấn, bám lead, gia hạn, điều phối lịch, chăm sóc sau buổi, kho, soát dữ liệu, nội dung, gọi khách quay lại, đánh giá, nguồn khách, báo cáo sáng, công nợ, trợ lý), skill cần theo, tool spa_* được dùng, việc mặc định, luật bắt buộc (chỉ đọc, chỉ soạn nháp, không bịa giá, che thông tin nội bộ), kênh nhắn khách và người nhận chuyển tiếp. Truyền role để chỉ nhận phần của vai mình.`,
    schema: z.object({ role: z.enum(SPA_BOT_ROLES).optional() }),
    run: ((ctx: ServerContext, a: { role?: SpaBotRole }) => spaBotGuide(ctx, a.role)) as Tool['run'],
  },
];
