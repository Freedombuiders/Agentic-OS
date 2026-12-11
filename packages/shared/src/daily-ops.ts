// Daily Ops: check-in/check-out hằng ngày của nhân sự qua bot Telegram, dashboard cho quản lý.
// Cấu hình từng người (việc hằng ngày, số cần điền, KPI tháng) lưu trong bảng dops_staff.config.
import { z } from 'zod';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ dạng HH:MM');
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');

/** daily = hỏi mỗi tối lúc check-out; periodic = chỉ hỏi vào ngày kiểm (mặc định thứ Hai và thứ Năm). */
export const DOPS_CADENCES = ['daily', 'periodic'] as const;
export type DopsCadence = (typeof DOPS_CADENCES)[number];
/** sum = cộng dồn các ngày trong tháng; latest = lấy số mới nhất (người điền đã cộng dồn từ đầu tháng). */
export const DOPS_AGGS = ['sum', 'latest'] as const;
export type DopsAgg = (typeof DOPS_AGGS)[number];

export const dopsMetricDefSchema = z.object({
  key: z.string().trim().regex(/^[a-z0-9_]{1,40}$/, 'Mã số liệu chỉ gồm a-z, 0-9, _'),
  label: z.string().trim().min(1).max(120),
  unit: z.string().trim().max(30).default(''),
  cadence: z.enum(DOPS_CADENCES),
  agg: z.enum(DOPS_AGGS),
  /** Mục tiêu tháng; null = chưa chốt. Dùng để tính tiến độ so với nhịp tháng. */
  target: z.number().min(0).max(1e12).nullable().default(null),
  /** true = càng thấp càng tốt (chi phí, việc tồn). */
  lowerIsBetter: z.boolean().default(false),
});
export type DopsMetricDef = z.infer<typeof dopsMetricDefSchema>;

export const dopsKpiDefSchema = z.object({
  label: z.string().trim().min(1).max(200),
  target: z.string().trim().max(60),
  weight: z.number().int().min(0).max(100),
  critical: z.boolean().default(false),
});
export type DopsKpiDef = z.infer<typeof dopsKpiDefSchema>;

export const dopsStaffConfigSchema = z.object({
  /** Email Google để mời vào lịch chung (Google Calendar). Trống = chỉ nhận nhắc qua Telegram. */
  email: z.union([z.string().trim().toLowerCase().email('Email không hợp lệ'), z.literal('')]).default(''),
  tasks: z.array(z.string().trim().min(1).max(160)).max(15).default([]),
  metrics: z.array(dopsMetricDefSchema).max(8).default([]),
  kpis: z.array(dopsKpiDefSchema).max(12).default([]),
});
export type DopsStaffConfig = z.infer<typeof dopsStaffConfigSchema>;

export interface DopsStaff {
  id: string;
  name: string;
  title: string;
  team: string;
  isManager: boolean;
  active: boolean;
  sort: number;
  telegram: { linked: boolean; username: string | null; name: string | null };
  /** Mã liên kết còn hiệu lực (chưa nối Telegram). */
  linkCode: string | null;
  config: DopsStaffConfig;
}

export const dopsStaffCreateSchema = z.object({
  id: z.string().trim().regex(/^[a-z0-9-]{2,32}$/, 'Mã người chỉ gồm a-z, 0-9, -'),
  name: z.string().trim().min(1).max(80),
  title: z.string().trim().max(120).default(''),
  team: z.string().trim().max(60).default(''),
  isManager: z.boolean().default(false),
  config: dopsStaffConfigSchema.default({ email: '', tasks: [], metrics: [], kpis: [] }),
});
export type DopsStaffCreate = z.infer<typeof dopsStaffCreateSchema>;
export const dopsStaffPatchSchema = z.object({
  name: z.string().trim().min(1).max(80),
  title: z.string().trim().max(120),
  team: z.string().trim().max(60),
  isManager: z.boolean(),
  active: z.boolean(),
  sort: z.number().int().min(0).max(999),
  config: dopsStaffConfigSchema,
}).partial();
export type DopsStaffPatch = z.infer<typeof dopsStaffPatchSchema>;

/** prep = việc chuẩn bị cho một lịch (tự vào check-in của người phụ trách, tick xong thì lịch cập nhật theo). */
export const DOPS_ITEM_SOURCES = ['jd', 'extra', 'carry', 'prep'] as const;
export interface DopsPlanItem {
  id: string;
  label: string;
  source: (typeof DOPS_ITEM_SOURCES)[number];
  priority: boolean;
  done: boolean;
  evidence: string | null;
  /** source = prep: id việc chuẩn bị (bảng dops_event_prep). */
  ref?: number;
}

/** none = chưa check-in; working = đã check-in; blocked = có nghẽn đang mở; done = đã check-out; off = nghỉ. */
export const DOPS_STATUSES = ['none', 'working', 'blocked', 'done', 'off'] as const;
export type DopsStatus = (typeof DOPS_STATUSES)[number];

export interface DopsDay {
  staffId: string;
  date: string;
  status: DopsStatus;
  checkinAt: string | null;
  checkoutAt: string | null;
  lateIn: boolean;
  lateOut: boolean;
  plan: DopsPlanItem[];
  expected: string;
  result: string;
  carry: string[];
  metrics: Record<string, number>;
  offReason: string | null;
}

export interface DopsBlocker {
  id: number;
  staffId: string;
  staffName: string;
  date: string;
  text: string;
  helperId: string | null;
  helperName: string | null;
  status: 'open' | 'resolved';
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
  resolvedNote: string | null;
}

/** Số liệu tháng tới ngày đang xem, kèm nhịp kỳ vọng (mục tiêu × ngày làm việc đã qua / tổng ngày làm việc). */
export interface DopsMtd {
  key: string;
  label: string;
  unit: string;
  cadence: DopsCadence;
  value: number | null;
  target: number | null;
  expected: number | null;
  lowerIsBetter: boolean;
  /** Số của chính ngày đang xem (chỉ số daily). */
  today: number | null;
}

export interface DopsTodayRow {
  staff: Pick<DopsStaff, 'id' | 'name' | 'title' | 'team' | 'isManager' | 'telegram'>;
  day: DopsDay | null;
  status: DopsStatus;
  openBlockers: number;
  mtd: DopsMtd[];
}

export interface DopsOverview {
  date: string;
  workday: boolean;
  periodicDay: boolean;
  settings: Pick<DopsSettings, 'checkinBy' | 'checkoutBy'>;
  counts: {
    active: number;
    linked: number;
    checkedIn: number;
    onTime: number;
    checkedOut: number;
    off: number;
    blockersOpen: number;
    tasksDone: number;
    tasksTotal: number;
    prioDone: number;
    prioTotal: number;
  };
  rows: DopsTodayRow[];
}

export interface DopsWeekCell {
  date: string;
  status: DopsStatus;
  lateIn: boolean;
  lateOut: boolean;
  done: number;
  total: number;
  workday: boolean;
}
export interface DopsWeek {
  start: string;
  dates: string[];
  rows: { staffId: string; name: string; team: string; cells: DopsWeekCell[]; onTimeRate: number | null; doneRate: number | null }[];
}

export const dopsSettingsSchema = z.object({
  enabled: z.boolean(),
  checkinBy: hhmm,
  checkoutBy: hhmm,
  remindIn: hhmm,
  remindOut: hhmm,
  morningReport: hhmm,
  summaryAt: hhmm,
  /** 0 = Chủ nhật … 6 = thứ Bảy. */
  workdays: z.array(z.number().int().min(0).max(6)).max(7),
  periodicDays: z.array(z.number().int().min(0).max(6)).max(7),
  tz: z.string().trim().min(1).max(60),
});
export type DopsSettings = z.infer<typeof dopsSettingsSchema>;

export interface DopsTelegramStatus {
  hasToken: boolean;
  tokenLast4: string | null;
  botUsername: string | null;
  polling: boolean;
  lastError: string | null;
  lastUpdateAt: string | null;
}

export const dopsTokenSchema = z.object({ token: z.string().trim().regex(/^\d{5,15}:[\w-]{30,60}$/, 'Token bot dạng 123456789:AA…') });
export const dopsResolveSchema = z.object({ note: z.string().trim().max(300).default('') });
export const dopsSendNowSchema = z.object({ kind: z.enum(['morning', 'evening']) });
export const dopsDateQuerySchema = z.object({ date: dateStr.optional() });
export const dopsWeekQuerySchema = z.object({ start: dateStr.optional() });

// ======================= Lịch chung (Google Calendar làm gốc, Telegram nhập và nhắc) =======================
/**
 * Loại lịch. Mỗi loại có mốc nhắc và màu riêng trên Google Calendar.
 * tu_van: Zoom tư vấn khách · zoom_thay: buổi đồng hành, coaching của các thầy · pheu: Zoom phễu, workshop, live chung
 * ho_tro: hỗ trợ khách, kiểm máy · dao_tao: bootcamp, khoá học · cong_ty: họp, sự kiện toàn công ty · rieng: lịch riêng · khac.
 */
export const DOPS_EVENT_KINDS = ['tu_van', 'zoom_thay', 'pheu', 'ho_tro', 'dao_tao', 'cong_ty', 'rieng', 'khac'] as const;
export type DopsEventKind = (typeof DOPS_EVENT_KINDS)[number];

export interface DopsPrepItem {
  id: number;
  eventId: number;
  label: string;
  ownerId: string | null;
  ownerName: string | null;
  done: boolean;
  doneAt: string | null;
}

export interface DopsEvent {
  id: number;
  googleId: string | null;
  kind: DopsEventKind;
  title: string;
  /** ISO UTC. Lịch cả ngày: nửa đêm giờ địa phương; end là nửa đêm sau ngày cuối (không tính). */
  start: string;
  end: string;
  allDay: boolean;
  location: string;
  description: string;
  /** Mã nhân sự được mời. */
  attendees: string[];
  /** Email khách ngoài đội được mời. */
  guests: string[];
  createdBy: string | null;
  source: 'telegram' | 'web' | 'google';
  status: 'confirmed' | 'cancelled';
  htmlLink: string | null;
  /** true = chưa đẩy được lên Google (chưa nối, hoặc lỗi mạng): vòng đồng bộ sẽ đẩy lại. */
  pending: boolean;
  createdAt: string;
  prep: DopsPrepItem[];
  /** Ai đã nhận tin Telegram của lịch này (chỉ có ở danh sách lịch trên web). */
  delivery?: DopsDelivery;
}

/** Tóm tắt tin Telegram của một lịch theo từng người cần báo (người tham gia, người chuẩn bị, người tạo). */
export interface DopsDelivery {
  total: number;
  /** Đã nhận ít nhất một tin của lịch này. */
  reached: string[];
  /** Chưa nối bot Telegram nên chưa nhận được tin nào. */
  unlinked: string[];
  /** Lần gửi gần nhất bị lỗi (đã chặn bot…). */
  failed: { name: string; error: string }[];
  lastAt: string | null;
}

export const DOPS_SEND_WHATS = ['new', 'moved', 'cancelled', 'remind', 'manual'] as const;
/** Một tin Telegram bot đã gửi (hoặc gửi lỗi) cho một người hoặc nhóm. */
export interface DopsSendLog {
  id: number;
  eventId: number;
  what: (typeof DOPS_SEND_WHATS)[number];
  /** Mốc nhắc ("còn 2 giờ"), để trống với tin lịch mới. */
  label: string;
  staffId: string | null;
  target: string;
  ok: boolean;
  error: string | null;
  at: string;
}

const minutesList = z.array(z.number().int().min(0).max(60 * 24 * 30)).max(8);
export const dopsCalSettingsSchema = z.object({
  /** Số phút trước giờ bắt đầu, theo loại. Bội của 1440 = nhắc theo ngày (gửi lúc dayRemindAt). */
  reminders: z.partialRecord(z.enum(DOPS_EVENT_KINDS), minutesList),
  /** Giờ gửi các nhắc theo ngày (còn 5, 3, 2, 1 ngày). */
  dayRemindAt: hhmm,
  /** Loại lịch đăng thêm vào nhóm Telegram chung. */
  groupKinds: z.array(z.enum(DOPS_EVENT_KINDS)).max(8),
  /** Người được tạo lịch chung (ngoài quản lý). Người khác chỉ tạo được lịch riêng. */
  schedulers: z.array(z.string().max(32)).max(50),
  /** Nhóm Telegram nhận lịch chung (gõ /nhomlich trong nhóm để gắn). */
  groupChatId: z.string().max(40).nullable(),
  groupTitle: z.string().max(120).nullable(),
});
export type DopsCalSettings = z.infer<typeof dopsCalSettingsSchema>;

export interface DopsGoogleStatus {
  /** Đã lưu OAuth client (Client ID + Secret). */
  configured: boolean;
  clientId: string | null;
  connected: boolean;
  email: string | null;
  calendarId: string | null;
  calendarName: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  /** Email đã được chia sẻ quyền xem lịch chung. */
  sharedEmails: string[];
}

export const dopsGoogleClientSchema = z.object({
  clientId: z.string().trim().regex(/^[\w.-]+\.apps\.googleusercontent\.com$/, 'Client ID dạng …apps.googleusercontent.com'),
  clientSecret: z.string().trim().min(10).max(200),
});
export const dopsGoogleAuthSchema = z.object({ origin: z.string().trim().url().max(200) });

export const dopsEventCreateSchema = z
  .object({
    kind: z.enum(DOPS_EVENT_KINDS),
    title: z.string().trim().min(2).max(200),
    date: dateStr,
    /** Ngày cuối (lịch cả ngày nhiều ngày). */
    endDate: dateStr.optional(),
    allDay: z.boolean().default(false),
    startTime: hhmm.optional(),
    endTime: hhmm.optional(),
    location: z.string().trim().max(500).default(''),
    description: z.string().trim().max(2000).default(''),
    attendees: z.array(z.string().max(32)).max(50).default([]),
    guests: z.array(z.string().trim().toLowerCase().email()).max(30).default([]),
    prep: z.array(z.object({ label: z.string().trim().min(1).max(160), ownerId: z.string().max(32).nullable() })).max(20).default([]),
  })
  .refine((e) => e.allDay || !!e.startTime, { message: 'Chọn giờ bắt đầu hoặc bật Cả ngày.' });
export type DopsEventCreate = z.infer<typeof dopsEventCreateSchema>;

export const dopsPrepCreateSchema = z.object({ label: z.string().trim().min(1).max(160), ownerId: z.string().max(32).nullable() });
export const dopsPrepPatchSchema = z.object({ done: z.boolean() });
/** Nhắc lại một lịch ngay: tin Telegram cho mọi người cần báo, và/hoặc gửi lại thư cập nhật của Google Calendar. */
export const dopsResendSchema = z.object({ telegram: z.boolean().default(true), email: z.boolean().default(false) }).refine((v) => v.telegram || v.email, 'Chọn ít nhất Telegram hoặc email.');
export interface DopsResendResult {
  sent: number;
  failed: { name: string; error: string }[];
  unlinked: string[];
  /** queued = đã đưa vào lượt đồng bộ, Google gửi thư cập nhật; no-google = chưa nối Google hoặc lịch chưa lên Google. */
  email: 'queued' | 'no-google' | 'skipped';
}
export const dopsRangeQuerySchema = z.object({ from: dateStr.optional(), to: dateStr.optional() });
