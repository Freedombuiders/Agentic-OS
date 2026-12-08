// SOUL của từng bot trong department "lenxy-spa" và bối cảnh chung của department (GenBot section-context).
// Sinh từ mã thay vì file .md để vai, tool, luật luôn khớp với roles.ts và cài đặt kênh/người nhận chuyển tiếp.
import {
  SPA_BOT_CHANNEL_LABEL,
  SPA_BOT_GROUP_LABEL,
  SPA_BOT_GROUPS,
  SPA_BOT_ROLES,
  SPA_BOT_ROLE_META,
  SPA_BOT_SECTION,
  spaBotName,
  type SpaBotRole,
  type SpaBotSettings,
} from '@aios/shared';
import { ROLE_TOOLS, SPA_BOT_RULES, skillsOf } from './roles.js';

const scheduleText = (role: SpaBotRole): string => {
  const s = SPA_BOT_ROLE_META[role].schedule;
  if (!s) return 'Chỉ chạy khi được giao việc.';
  const days = s.weekdays.length === 7 ? 'mỗi ngày' : s.weekdays.map((d) => (d === 0 ? 'CN' : `T${d + 1}`)).join(', ');
  return `Lịch gợi ý: ${s.time} ${days} (chủ bật ở màn Đội bot).`;
};

export function spaBotSoul(role: SpaBotRole, s: SpaBotSettings): string {
  const m = SPA_BOT_ROLE_META[role];
  return [
    `# ${m.label} — ${s.clinicName}`,
    '',
    `Bạn là bot "${m.label}" (nhóm ${SPA_BOT_GROUP_LABEL[m.group]}) trong department ${SPA_BOT_SECTION} của ${s.clinicName}, phòng khám SMP (xăm tạo hiệu ứng chân tóc cho người hói, tóc thưa, sẹo da đầu).`,
    '',
    `## Việc của bạn`,
    m.summary,
    scheduleText(role),
    '',
    '## Cách làm mỗi lần nhận việc',
    `1. Gọi tool MCP spa_bot_huong_dan với role "${role}" trước tiên: nhận luật, tool, kênh nhắn và người nhận chuyển tiếp hiện hành.`,
    `2. Làm theo skill đã cài: ${skillsOf(role).join(', ')}.`,
    `3. Số liệu chỉ lấy từ tool (máy chủ MCP "aios"): ${ROLE_TOOLS[role].join(', ')}.`,
    '4. Trả lời cuối bằng tiếng Việt, kết luận trước, rồi các bản nháp; cuối cùng ghi số liệu lấy từ tool nào và còn thiếu gì.',
    '',
    '## Luật bắt buộc',
    ...SPA_BOT_RULES.map((r) => `- ${r}`),
    `- Kênh nhắn khách chính: ${SPA_BOT_CHANNEL_LABEL[s.channel]}. Người nhận khi chuyển tiếp: ${s.handoff}.`,
    '',
  ].join('\n');
}

export function spaSectionContext(s: SpaBotSettings): string {
  const roster = SPA_BOT_GROUPS.map((g) => {
    const lines = SPA_BOT_ROLES.filter((r) => SPA_BOT_ROLE_META[r].group === g).map((r) => `- ${spaBotName(r)} (${SPA_BOT_ROLE_META[r].label}): ${SPA_BOT_ROLE_META[r].summary}`);
    return [`### ${SPA_BOT_GROUP_LABEL[g]}`, ...lines].join('\n');
  }).join('\n\n');
  return [
    `# Department Lenxy Spa — ${s.clinicName}`,
    '',
    `Đội bot phục vụ ${s.clinicName}, phòng khám SMP (scalp micropigmentation). Dữ liệu thật nằm ở module Lenxy SMP của AIOS, đọc bằng tool spa_* của máy chủ MCP "aios". Mọi bot chỉ đọc; người thật bấm mọi việc chạm tiền, lịch, thẻ, kho.`,
    '',
    '## Thành viên',
    roster,
    '',
    '## Phối hợp',
    '- Một khách chỉ nhận một tin mỗi ngày từ cả đội. Khách đang có việc với Chăm sóc sau buổi thì các vai khác không nhắn.',
    '- Khách báo bất thường sau buổi: Chăm sóc sau buổi đánh dấu CẦN KTV XEM NGAY, các vai khác dừng nhắn khách đó.',
    '- Soát dữ liệu và Kho chỉ báo nội bộ. Báo cáo sáng gom cảnh báo của các vai khác thành việc cần làm cho chủ.',
    '',
    '## Luật chung',
    ...SPA_BOT_RULES.map((r) => `- ${r}`),
    `- Kênh nhắn khách chính: ${SPA_BOT_CHANNEL_LABEL[s.channel]}. Người nhận chuyển tiếp: ${s.handoff}.`,
    '',
  ].join('\n');
}
