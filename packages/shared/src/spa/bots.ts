// Lenxy SMP — Đội bot Spa: 14 bot GenBot từ sale, vận hành, marketing đến quản lý, gom trong department
// GenBot "lenxy-spa". Thiết kế: docs/lenxy-smp/10-doi-bot-spa.md. AIOS tự tạo bot, ghi SOUL, cài skill, liên kết
// Bot API; giao việc qua agent_tasks (kind 'spa-bot').
import { z } from 'zod';

/** Department (sidebar section) bên GenBot chứa cả đội. */
export const SPA_BOT_SECTION = 'lenxy-spa';
export const SPA_BOT_SECTION_LABEL = 'Lenxy Spa';

export const SPA_BOT_GROUPS = ['sale', 'van-hanh', 'marketing', 'quan-ly'] as const;
export type SpaBotGroup = (typeof SPA_BOT_GROUPS)[number];
export const SPA_BOT_GROUP_LABEL: Record<SpaBotGroup, string> = {
  sale: 'Sale',
  'van-hanh': 'Vận hành',
  marketing: 'Marketing',
  'quan-ly': 'Quản lý',
};

export const SPA_BOT_ROLES = [
  'tu-van', 'bam-lead', 'gia-han',
  'dieu-phoi', 'aftercare', 'kho', 'soat-du-lieu',
  'noi-dung', 'win-back', 'danh-gia', 'nguon-khach',
  'bao-cao-sang', 'cong-no', 'tro-ly',
] as const;
export type SpaBotRole = (typeof SPA_BOT_ROLES)[number];

export interface SpaBotRoleMeta {
  group: SpaBotGroup;
  label: string;
  /** Một câu nói vai này làm gì, hiện trên thẻ. */
  summary: string;
  /** Lịch chạy gợi ý; null = chỉ chạy khi được giao. */
  schedule: { time: string; weekdays: number[] } | null;
}

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const WORK_DAYS = [1, 2, 3, 4, 5, 6];

export const SPA_BOT_ROLE_META: Record<SpaBotRole, SpaBotRoleMeta> = {
  'tu-van': { group: 'sale', label: 'Tư vấn viên SMP', summary: 'Soạn câu trả lời cho khách mới hỏi về SMP: hỏi tình trạng, báo giá đúng bảng giá, mời đặt lịch tư vấn.', schedule: null },
  'bam-lead': { group: 'sale', label: 'Bám lead', summary: 'Khách đã hỏi mà chưa đặt lịch: soạn tin nhắc ở mốc 1, 3, 7 ngày, mỗi lần một góc khác.', schedule: { time: '10:00', weekdays: WORK_DAYS } },
  'gia-han': { group: 'sale', label: 'Gia hạn & bảo dưỡng', summary: 'Thẻ sắp hết buổi, khách xong buổi 1 chưa đặt buổi 2, khách xong liệu trình cần dặm lại.', schedule: { time: '09:30', weekdays: [1, 4] } },
  'dieu-phoi': { group: 'van-hanh', label: 'Điều phối lịch', summary: 'Tóm tắt lịch hôm nay theo KTV, lịch chưa xác nhận, lịch đặt online chưa ai nhận, giờ trống; soạn tin nhắc lịch.', schedule: { time: '07:00', weekdays: EVERY_DAY } },
  aftercare: { group: 'van-hanh', label: 'Chăm sóc sau buổi', summary: 'Hướng dẫn chăm sóc sau SMP, hỏi thăm ngày 3 và ngày 7, nhắc buổi kế theo giãn cách; khách báo bất thường thì chuyển KTV.', schedule: { time: '18:00', weekdays: EVERY_DAY } },
  kho: { group: 'van-hanh', label: 'Kho', summary: 'Tồn thấp, tồn âm, vật tư cần cho lịch 7 ngày tới; đề xuất danh sách nhập hàng.', schedule: { time: '08:00', weekdays: [1] } },
  'soat-du-lieu': { group: 'van-hanh', label: 'Soát dữ liệu', summary: 'Đơn thiếu phương thức thanh toán, dịch vụ 0 phút, khách trùng số, khách đã đến mà chưa có đơn.', schedule: { time: '21:00', weekdays: EVERY_DAY } },
  'noi-dung': { group: 'marketing', label: 'Nội dung trước/sau', summary: 'Soạn caption, kịch bản reels từ ca đẹp mà khách đã đồng ý dùng ảnh; lên lịch đăng tuần.', schedule: { time: '09:00', weekdays: [1] } },
  'win-back': { group: 'marketing', label: 'Gọi khách cũ quay lại', summary: 'Khách lâu chưa quay lại, thẻ còn buổi mà chưa đặt lịch: chia nhóm, soạn tin cá nhân hoá.', schedule: { time: '09:00', weekdays: [2] } },
  'danh-gia': { group: 'marketing', label: 'Đánh giá & giới thiệu', summary: 'Khách xong liệu trình hài lòng: soạn tin xin đánh giá Google/Facebook và mời giới thiệu bạn bè.', schedule: { time: '15:00', weekdays: [5] } },
  'nguon-khach': { group: 'marketing', label: 'Nguồn khách → doanh thu', summary: 'Nối nguồn khách với doanh thu thật để biết kênh nào ra tiền; báo cáo tuần.', schedule: { time: '08:30', weekdays: [1] } },
  'bao-cao-sang': { group: 'quan-ly', label: 'Báo cáo sáng', summary: 'Doanh thu hôm qua và tháng này, tiền thu và ghi nợ, lịch hôm nay, KPI KTV, cảnh báo cần xử lý.', schedule: { time: '07:30', weekdays: EVERY_DAY } },
  'cong-no': { group: 'quan-ly', label: 'Nhắc công nợ', summary: 'Khoản nợ treo lâu: soạn tin nhắc lịch sự theo tuổi nợ. Không bao giờ tự gửi.', schedule: { time: '10:00', weekdays: [3] } },
  'tro-ly': { group: 'quan-ly', label: 'Trợ lý nội bộ', summary: 'Trả lời nhân viên về giá, quy trình, chính sách, cách trừ buổi, hướng dẫn chăm sóc.', schedule: null },
};

/** Kênh nhắn khách chính, để bot viết đúng giọng và độ dài. */
export const SPA_BOT_CHANNELS = ['zalo', 'zalo-oa', 'messenger'] as const;
export type SpaBotChannel = (typeof SPA_BOT_CHANNELS)[number];
export const SPA_BOT_CHANNEL_LABEL: Record<SpaBotChannel, string> = { zalo: 'Zalo cá nhân', 'zalo-oa': 'Zalo OA / ZNS', messenger: 'Messenger' };

/** Tên bot bên GenBot của từng vai: lenxy-spa-<vai>. AIOS tìm bot theo tên này. */
export const spaBotName = (role: SpaBotRole): string => `${SPA_BOT_SECTION}-${role}`;

export const spaBotSettingsSchema = z.object({
  /** id lịch chạy GenBot đã tạo cho từng vai (để không tạo trùng). */
  routines: z.partialRecord(z.enum(SPA_BOT_ROLES), z.string().max(128)).default({}),
  channel: z.enum(SPA_BOT_CHANNELS).default('zalo'),
  /** Người nhận khi bot chuyển cuộc trò chuyện cho người thật, ví dụ "Lễ tân Lan". */
  handoff: z.string().trim().max(200).default('lễ tân'),
  /** Tên phòng khám bot dùng khi xưng hô. */
  clinicName: z.string().trim().max(200).default('Lenxy SMP'),
});
export type SpaBotSettings = z.infer<typeof spaBotSettingsSchema>;
export const SPA_BOT_SETTINGS_DEFAULT: SpaBotSettings = spaBotSettingsSchema.parse({});

export const spaBotSettingsPatchSchema = spaBotSettingsSchema.omit({ routines: true }).partial();
export type SpaBotSettingsPatch = z.infer<typeof spaBotSettingsPatchSchema>;

export const spaBotAskSchema = z.object({
  role: z.enum(SPA_BOT_ROLES),
  /** Việc cụ thể; trống thì dùng việc mặc định của vai. */
  note: z.string().trim().max(2000).default(''),
  /** Khách cụ thể (spa_customer.id) nếu việc gắn với một người. */
  customerId: z.string().trim().max(64).optional(),
});
export type SpaBotAsk = z.infer<typeof spaBotAskSchema>;

export interface SpaBotTask {
  id: string;
  status: string;
  note: string;
  thread: string | null;
  createdAt: string;
}

export interface SpaBotTeamMember {
  role: SpaBotRole;
  group: SpaBotGroup;
  label: string;
  summary: string;
  schedule: SpaBotRoleMeta['schedule'];
  /** Tên bot bên GenBot (lenxy-spa-<vai>). */
  botName: string;
  /** id bot bên GenBot; null = chưa có. */
  genbotBotId: string | null;
  /** id bảng bots của AIOS khi đã liên kết Bot API; null = chưa liên kết. */
  botId: string | null;
  inSection: boolean;
  /** "Acts as me" của GenBot (cần để bot gọi được MCP aios); null = chưa kiểm được. */
  actsAsOwner: boolean | null;
  /** Lý do chưa dùng được, hoặc null. */
  problem: string | null;
  routineId: string | null;
  lastTask: SpaBotTask | null;
}

export interface SpaBotTeam {
  section: string;
  genbotUp: boolean;
  sectionExists: boolean;
  contextSet: boolean;
  members: SpaBotTeamMember[];
  /** Cả đội dùng được: GenBot chạy, đủ bot, đã liên kết, đúng department. */
  ready: boolean;
  error: string | null;
  settings: SpaBotSettings;
}
