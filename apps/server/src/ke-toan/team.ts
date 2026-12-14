// Đội Kế toán AI: bot GenBot gán cho từng vai, và giao việc cho bot.
import { KT_ROLES, KT_ROLE_LABEL, type AgentTask, type KtAsk, type KtRole, type KtTeamMember } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { dispatchAgentTask, type AgentTaskDeps } from '../agent-tasks/service.js';
import type { BotRow } from '../bots/service.js';
import { skillFile, ROLE_SKILLS } from './guide.js';
import { receivables } from './receivables.js';
import { getSettings } from './settings.js';
import { KtError, fmtFull, todayStr } from './util.js';
import { botById } from '../bots/store.js';
import { seqMap } from "../lib/seq.js";

export async function listTeam(ctx: ServerContext): Promise<KtTeamMember[]> {
  const s = await getSettings(ctx.db);
  return await seqMap(KT_ROLES, async (role) => {
        const botId = s.bots[role] ?? '';
        const row = botId ? (botById(ctx.db, botId) as BotRow | undefined) : undefined;
        let problem: string | null = null;
        if (!botId) problem = 'Chưa chọn bot cho vai này.';
        else if (!row) problem = 'Bot đã chọn không còn tồn tại. Chọn lại bot.';
        else if (row.paused) problem = `Bot "${row.name}" đang tạm dừng.`;
        else if (!row.key_cipher) problem = `Bot "${row.name}" chưa có khoá Bot API.`;
        const t = (await ctx.db
              .prepare("SELECT id, status, note, thread, created_at FROM agent_tasks WHERE kind = 'ke-toan' AND subject_id LIKE ? ORDER BY created_at DESC, rowid DESC LIMIT 1")
              .get(`kt:${role}%`)) as { id: string; status: string; note: string; thread: string | null; created_at: string } | undefined;
        return {
          role, label: KT_ROLE_LABEL[role], botId: row ? botId : '', botName: row?.name ?? '', genbotBotId: row?.bot_id ?? '', problem,
          lastTask: t ? { id: t.id, status: t.status, note: t.note, thread: t.thread, createdAt: t.created_at } : null,
        };
      });
}

function defaultTask(role: KtRole, paymentId?: number): string {
  switch (role) {
    case 'truong':
      return 'Soạn báo cáo tài chính buổi sáng theo skill bao-cao-sang-tai-chinh: tiền hiện có, số tháng còn tiền, 3 rủi ro lớn nhất và việc chủ cần làm hôm nay.';
    case 'cong-no':
      return paymentId
        ? `Soạn một tin nhắc nợ nháp cho đợt thanh toán mã ${paymentId} theo skill nhac-no-zalo (chọn bậc nhắc phù hợp với số ngày quá hạn), rồi lưu bằng ke_toan_nhac_no_nhap.`
        : 'Rà soát công nợ phải thu: với mỗi đợt quá hạn trên 30 ngày mà chưa có nháp nhắc nợ, soạn nháp theo skill nhac-no-zalo và lưu bằng ke_toan_nhac_no_nhap.';
    case 'chung-tu':
      return 'Rà soát sổ thu chi: tìm khoản chưa phân loại hoặc bất thường (số tiền lớn, trùng, thiếu diễn giải) và đề xuất nhóm cho từng khoản theo skill goi-y-dinh-khoan.';
    case 'thue':
      return 'Lập lịch hạn nộp thuế của kỳ hiện tại theo skill lich-han-nop-thue (theo cài đặt kế toán: chế độ và kỳ kê khai GTGT), nêu việc cần chuẩn bị trước mỗi hạn.';
  }
}

export async function buildAskMessage(ctx: ServerContext, a: KtAsk): Promise<string> {
  const task = a.note || defaultTask(a.role, a.paymentId);
  const lines = [
    `Bạn là bot "${KT_ROLE_LABEL[a.role]}" của Phòng Kế toán trong Founder Agentic OS.`,
    '',
    `VIỆC CẦN LÀM: ${task}`,
  ];
  if (a.paymentId) {
    const it = (await receivables(ctx.db, todayStr())).items.find((i) => i.paymentId === a.paymentId);
    if (it) {
      lines.push(
        `Đợt thanh toán: mã ${it.paymentId}, hợp đồng ${it.contractCode || it.contractId}${it.label ? `, ${it.label}` : ''}, khách ${it.contactName || it.companyName || '(chưa rõ)'}, còn nợ ${fmtFull(it.remainingVnd)}, hạn ${it.dueDate || 'chưa đặt'}${it.daysOverdue > 0 ? `, quá hạn ${it.daysOverdue} ngày` : ''}. Đọc lại bằng ke_toan_cong_no trước khi viết.`,
      );
    } else lines.push(`Đợt thanh toán mã ${a.paymentId} (không còn trong danh sách phải thu, kiểm tra lại bằng ke_toan_cong_no).`);
  }
  lines.push(
    '',
    'CÁCH LÀM:',
    `1. Gọi công cụ MCP ke_toan_huong_dan với role "${a.role}" trước tiên để lấy danh sách skill, luật và tình trạng nguồn số liệu.`,
    `2. Đọc các file skill của vai này trong Kho kiến thức (thư mục chính, ${skillFile('<tên-skill>')}). Skill của vai: ${ROLE_SKILLS[a.role].join(', ')}.`,
    '3. Chỉ dùng công cụ ke_toan_* để lấy số liệu. Không bịa số. Thiếu nguồn nào thì nói thiếu nguồn đó.',
    '4. Chỉ lưu kết quả dưới dạng NHÁP (vd ke_toan_nhac_no_nhap). Không gửi cho khách, không nộp thuế, không chuyển tiền. Chủ duyệt rồi mới gửi.',
    '5. Cuối cùng trả lời ngắn gọn bằng tiếng Việt: đã làm gì, số liệu lấy từ đâu, còn thiếu gì.',
  );
  return lines.join('\n');
}

export async function askRole(ctx: ServerContext, a: KtAsk, deps?: AgentTaskDeps): Promise<AgentTask> {
  const botId = (await getSettings(ctx.db)).bots[a.role];
  if (!botId) throw new KtError(`Chưa chọn bot cho vai "${KT_ROLE_LABEL[a.role]}". Vào Cài đặt kế toán để chọn bot.`, 409);
  if (a.paymentId) {
    const ok = await ctx.db.prepare('SELECT 1 FROM crm_payments WHERE id = ?').get(a.paymentId);
    if (!ok) throw new KtError('Không thấy đợt thanh toán này trong CRM.', 404);
  }
  const subjectId = a.role === 'cong-no' && a.paymentId ? `kt:cong-no:${a.paymentId}` : `kt:${a.role}`;
  const note = a.note || defaultTask(a.role, a.paymentId);
  return dispatchAgentTask(ctx, { kind: 'ke-toan', subjectId, botId, note: note.slice(0, 500), message: await buildAskMessage(ctx, a) }, deps);
}
