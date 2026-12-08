// Lenxy SMP — lát cắt Lịch hẹn. Hợp đồng chung giữa apps/server và apps/web.
// Bảng: spa_appointment, spa_appointment_service, spa_appointment_staff
// (apps/server/src/migrations/065_spa_appointment.sql).
// Quy ước: mọi export mang tiền tố Spa. Thời gian là TEXT ISO 8601 có offset +07:00.
import { z } from 'zod';
import { SpaApptKind, SpaApptStatus } from './enums.js';

const nullableText = z.string().nullable().optional();

/** Nguồn tạo lịch, đúng CHECK của cột spa_appointment.source. */
export const SpaApptSource = z.enum(['nhan_vien', 'online', 'zalo', 'sms']);
export type SpaApptSource = z.infer<typeof SpaApptSource>;

/** Trạng thái không còn chiếm chỗ của KTV: lịch huỷ và lịch khách không đến. */
export const SPA_APPT_FREE_STATUS: readonly SpaApptStatus[] = ['huy', 'khong_den'];

/** Trạng thái còn chiếm giờ KTV — dùng cho kiểm chồng giờ ở cả server lẫn web. */
export const SPA_APPT_BUSY_STATUS: readonly SpaApptStatus[] = [
  'chua_xac_nhan', 'xac_nhan', 'da_den', 'dat_online',
];

/** Bước lưới của màn lịch: 30 phút một hàng (06-ui-screens.md mục 4). */
export const SPA_APPT_SLOT_MIN = 30;

/** Giờ làm mặc định khi trong ngày chưa có lịch nào để suy ra khung giờ thật. */
export const SPA_APPT_OPEN_MIN = 8 * 60;   // 08:00
export const SPA_APPT_CLOSE_MIN = 20 * 60; // 20:00

/** Số kỳ sinh sẵn cho lịch lặp, tính cả kỳ đầu (04-business-rules.md mục 7). */
export const SPA_APPT_REPEAT_COUNT = 12;

// ---------- dịch vụ & KTV trong lịch ----------

/** Một dịch vụ trong lịch, kèm thông tin đọc từ spa_service để web khỏi gọi thêm API. */
export const SpaAppointmentServiceSchema = z.object({
  service_id: z.string(),
  card_item_id: nullableText,
  service_code: nullableText,
  service_name: nullableText,
  /** Thời lượng tại thời điểm đọc. 0 nghĩa là dịch vụ chưa khai thời lượng → không đặt lịch được. */
  duration_min: z.number().int().nullable().optional(),
  price: z.number().int().nullable().optional(),
});
export type SpaAppointmentService = z.infer<typeof SpaAppointmentServiceSchema>;

export const SpaAppointmentStaffSchema = z.object({
  staff_id: z.string(),
  staff_name: nullableText,
  staff_code: nullableText,
});
export type SpaAppointmentStaff = z.infer<typeof SpaAppointmentStaffSchema>;

// ---------- một lịch hẹn ----------

/** Một hàng spa_appointment, giữ nguyên snake_case như DB, kèm vài trường join sẵn. */
export const SpaAppointmentSchema = z.object({
  id: z.string(),
  code: z.string(),
  customer_id: nullableText,
  walkin_name: nullableText,
  walkin_phone: nullableText,
  branch_id: nullableText,
  kind: SpaApptKind,
  start_at: z.string(),
  end_at: z.string(),
  status: SpaApptStatus,
  source: SpaApptSource,
  repeat_rule: nullableText,
  repeat_group_id: nullableText,
  repeat_index: z.number().int(),
  order_id: nullableText,
  remind_sms: z.number().int(),
  reminded_at: nullableText,
  note: nullableText,
  created_by: nullableText,
  created_at: z.string(),
  updated_at: z.string(),
  legacy_id: nullableText,
  // --- join sẵn cho màn lịch ---
  customer_name: nullableText,
  customer_phone: nullableText,
  customer_code: nullableText,
  branch_name: nullableText,
  order_code: nullableText,
  services: z.array(SpaAppointmentServiceSchema),
  staff: z.array(SpaAppointmentStaffSchema),
  /** Tổng thời lượng các dịch vụ, phút. Bằng khoảng cách start_at → end_at. */
  duration_min: z.number().int(),
});
export type SpaAppointment = z.infer<typeof SpaAppointmentSchema>;

// ---------- tạo / sửa ----------

/**
 * Dữ liệu tạo lịch. `end_at` không nhận từ client: server luôn tính lại bằng
 * start_at + Σ duration_min để không bao giờ lệch với bảng dịch vụ.
 */
export const SpaAppointmentInputSchema = z.object({
  customer_id: z.string().trim().optional(),
  walkin_name: z.string().trim().optional(),
  walkin_phone: z.string().trim().optional(),
  branch_id: z.string().trim().optional(),
  kind: SpaApptKind.default('mac_dinh'),
  /** ISO 8601; thiếu offset thì hiểu là giờ Việt Nam (+07:00). */
  start_at: z.string().trim().min(1, 'Chưa chọn ngày giờ hẹn.'),
  status: SpaApptStatus.optional(),
  source: SpaApptSource.optional(),
  /** RRULE rút gọn: FREQ=DAILY|WEEKLY|MONTHLY[;INTERVAL=n]. Bỏ trống = không lặp. */
  repeat_rule: z.string().trim().optional(),
  note: z.string().trim().optional(),
  remind_sms: z.boolean().optional(),
  /** Ít nhất một dịch vụ: không có dịch vụ thì không tính được end_at. */
  service_ids: z.array(z.string().trim().min(1)).min(1, 'Chưa chọn dịch vụ cho lịch hẹn.'),
  /** Buổi trừ thẻ liệu trình: service_id → card_item_id. */
  card_item_ids: z.record(z.string(), z.string()).optional(),
  /** Bỏ trống với lịch khách tự đặt (dat_online) — gán KTV sau. */
  staff_ids: z.array(z.string().trim().min(1)).optional(),
});
export type SpaAppointmentInput = z.infer<typeof SpaAppointmentInputSchema>;

/** PATCH: mọi trường tuỳ chọn. Sửa một kỳ của lịch lặp chỉ đụng đúng kỳ đó. */
export const SpaAppointmentPatchSchema = SpaAppointmentInputSchema.partial().extend({
  service_ids: z.array(z.string().trim().min(1)).min(1).optional(),
});
export type SpaAppointmentPatch = z.infer<typeof SpaAppointmentPatchSchema>;

export const SpaApptStatusInputSchema = z.object({ status: SpaApptStatus });
export type SpaApptStatusInput = z.infer<typeof SpaApptStatusInputSchema>;

export const SpaApptAssignInputSchema = z.object({ staff_ids: z.array(z.string().trim().min(1)) });
export type SpaApptAssignInput = z.infer<typeof SpaApptAssignInputSchema>;

export const SpaApptRemindInputSchema = z.object({
  remind_sms: z.boolean().optional(),
  /** true = ghi nhận vừa gửi nhắc (đặt reminded_at). */
  sent: z.boolean().optional(),
});
export type SpaApptRemindInput = z.infer<typeof SpaApptRemindInputSchema>;

// ---------- bộ lọc danh sách ----------

const boolFlag = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((v) => v === true || v === '1' || v === 'true');

const intFromQuery = (def: number, min: number, max: number) =>
  z
    .union([z.number(), z.string()])
    .optional()
    .transform((v) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= min ? Math.min(Math.floor(n), max) : def;
    });

/** Nhiều giá trị: nhận 'a,b' hoặc ['a','b']. */
const csvList = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((v) => {
    const raw = Array.isArray(v) ? v : String(v ?? '').split(',');
    return raw.map((s) => s.trim()).filter(Boolean);
  });

/** Bộ lọc của `GET /api/spa/appointments` (03-api-spec.md mục 2). */
export const SpaAppointmentListQuerySchema = z.object({
  /** Mốc đầu khoảng, ngày (YYYY-MM-DD) hoặc ISO đầy đủ. */
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  staff_id: z.string().trim().optional(),
  status: csvList,
  kind: csvList,
  customer_id: z.string().trim().optional(),
  /** Tìm theo mã lịch, tên hoặc số điện thoại khách. */
  q: z.string().trim().optional(),
  /** Chỉ lịch chưa có KTV nào — dải "khách tự đặt" ở đầu màn lịch. */
  unassigned: boolFlag,
  sort: z.enum(['start_asc', 'start_desc']).optional(),
  page: intFromQuery(1, 1, 100000),
  size: intFromQuery(50, 1, 500),
});
export type SpaAppointmentListQuery = z.input<typeof SpaAppointmentListQuerySchema>;
export type SpaAppointmentListQueryParsed = z.output<typeof SpaAppointmentListQuerySchema>;

/** Dịch vụ còn thiếu thời lượng — nguyên nhân khiến module lịch của hệ thống cũ chết. */
export const SpaServiceDurationIssueSchema = z.object({
  count: z.number().int(),
  /** Tối đa vài tên đầu để hiện trong banner cảnh báo. */
  names: z.array(z.string()),
});
export type SpaServiceDurationIssue = z.infer<typeof SpaServiceDurationIssueSchema>;

/** Khung phân trang của `GET /appointments`, kèm cảnh báo thời lượng dịch vụ. */
export interface SpaAppointmentListResult {
  items: SpaAppointment[];
  total: number;
  page: number;
  size: number;
  missing_duration: SpaServiceDurationIssue;
}

// ---------- màn lịch dạng cột theo KTV ----------

export const SpaBoardColumnSchema = z.object({
  staff_id: z.string(),
  staff_name: z.string(),
  staff_code: nullableText,
  items: z.array(SpaAppointmentSchema),
});
export type SpaBoardColumn = z.infer<typeof SpaBoardColumnSchema>;

/**
 * `GET /appointments/board?date=` — mỗi cột là một KTV, mỗi hàng là khung 30 phút.
 * `open_min`/`close_min` là phút tính từ 00:00 giờ Việt Nam, đã rút gọn quanh giờ làm
 * thật của ngày đó để lưới không trải suốt 06:00–23:00.
 */
export const SpaAppointmentBoardSchema = z.object({
  date: z.string(),
  open_min: z.number().int(),
  close_min: z.number().int(),
  slot_min: z.number().int(),
  columns: z.array(SpaBoardColumnSchema),
  /** Lịch khách tự đặt / chưa gán KTV — dải riêng ở đầu màn. */
  unassigned: z.array(SpaAppointmentSchema),
  total: z.number().int(),
  /** Số lịch theo từng trạng thái, cho dải chú giải phía trên lưới. */
  by_status: z.record(z.string(), z.number().int()),
  missing_duration: SpaServiceDurationIssueSchema,
  /** true khi quyền scope.appointment.own_only đang thu hẹp dữ liệu về một KTV. */
  scoped_to_self: z.boolean(),
});
export type SpaAppointmentBoard = z.infer<typeof SpaAppointmentBoardSchema>;

// ---------- khung giờ trống ----------

/** `GET /appointments/slots?service_ids=&date=` — service_ids nhận 'a,b' hoặc mảng. */
export const SpaSlotQuerySchema = z.object({
  service_ids: csvList,
  date: z.string().trim().min(1),
  /** Giới hạn ở một KTV; bỏ trống = mọi KTV nhận lịch được. */
  staff_id: z.string().trim().optional(),
  /** Bỏ qua lịch này khi kiểm chồng giờ — dùng khi đang sửa chính nó. */
  exclude_id: z.string().trim().optional(),
});
export type SpaSlotQuery = z.input<typeof SpaSlotQuerySchema>;
export type SpaSlotQueryParsed = z.output<typeof SpaSlotQuerySchema>;

export const SpaSlotSchema = z.object({
  start_at: z.string(),
  end_at: z.string(),
  free: z.boolean(),
});
export type SpaSlot = z.infer<typeof SpaSlotSchema>;

export const SpaStaffSlotsSchema = z.object({
  staff_id: z.string(),
  staff_name: z.string(),
  slots: z.array(SpaSlotSchema),
  free_count: z.number().int(),
});
export type SpaStaffSlots = z.infer<typeof SpaStaffSlotsSchema>;

export const SpaSlotResultSchema = z.object({
  date: z.string(),
  duration_min: z.number().int(),
  slot_min: z.number().int(),
  staff: z.array(SpaStaffSlotsSchema),
  missing_duration: SpaServiceDurationIssueSchema,
});
export type SpaSlotResult = z.infer<typeof SpaSlotResultSchema>;

// ---------- lịch chồng giờ ----------

/** Lịch đang chiếm giờ của KTV — thân của lỗi `409 staff_busy`. */
export const SpaApptClashSchema = z.object({
  appointment_id: z.string(),
  code: z.string(),
  staff_id: z.string(),
  staff_name: nullableText,
  start_at: z.string(),
  end_at: z.string(),
  customer_name: nullableText,
});
export type SpaApptClash = z.infer<typeof SpaApptClashSchema>;

/** Thân lỗi của module lịch hẹn: { error: { code, message, field?, clashes?, services? } }. */
export interface SpaApptErrorBody {
  error: {
    code: 'staff_busy' | 'service_duration' | 'not_found' | 'invalid' | 'conflict' | 'forbidden' | 'server';
    message: string;
    field?: string;
    /** 409 staff_busy: các lịch đang chồng giờ. */
    clashes?: SpaApptClash[];
    /** 422 service_duration: dịch vụ thiếu thời lượng, nêu đích danh. */
    services?: { id: string; code: string | null; name: string; duration_min: number }[];
  };
}

/** Kết quả tạo lịch: kỳ đầu + các kỳ lặp đã sinh, kèm kỳ bị bỏ vì trùng giờ KTV. */
export interface SpaAppointmentCreateResult {
  appointment: SpaAppointment;
  /** Các kỳ lặp sinh thêm (không gồm kỳ đầu). */
  repeats: SpaAppointment[];
  /** Kỳ bị bỏ vì KTV đã bận giờ đó — nêu để lễ tân xếp tay. */
  skipped: { start_at: string; reason: 'staff_busy' }[];
}

/** Kết quả `POST /appointments/:id/create-order`. */
export interface SpaApptOrderResult {
  appointment: SpaAppointment;
  order: { id: string; code: string; total: number; status: string };
}

// ---------- tiện ích thời gian dùng chung ----------

/** Phút tính từ 00:00 của một mốc ISO (đọc theo đúng giờ ghi trong chuỗi). */
export function spaApptMinuteOfDay(iso: string): number {
  const m = /T(\d{2}):(\d{2})/.exec(iso);
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
}

/** Phần ngày YYYY-MM-DD của một mốc ISO. */
export function spaApptDatePart(iso: string): string {
  return iso.slice(0, 10);
}

/** `540` → `09:00`. */
export function spaApptFormatMinute(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
