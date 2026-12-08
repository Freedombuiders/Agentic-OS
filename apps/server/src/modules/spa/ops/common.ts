// Lenxy SMP — phần dùng chung của các truy vấn ĐỌC cho agent/MCP (agent-tools.ts, agent-tools-ops.ts):
// tham số zod, kiểu hàng, mốc ngày giờ Việt Nam và các bước "nắn" kết quả sau khi đọc.
// Bản SQLite (ops/repo.ts) và bản Postgres (ops/pg.ts) chỉ khác nhau ở câu SELECT; mọi phép tính sau SELECT
// đi qua đây để hai backend trả ĐÚNG một hình dạng DTO.
import { z } from 'zod';

/** Kết quả chung: luôn có `note` tiếng Việt để agent đọc ra ngữ cảnh thay vì đoán. */
export interface SpaAgentResult<T> {
  items: T[];
  count: number;
  note: string;
  /** true = thiếu bảng của lát cắt khác, số liệu chưa đầy đủ. */
  partial: boolean;
  missing: string[];
}

export const empty = <T>(missing: string[], what: string): SpaAgentResult<T> => ({
  items: [],
  count: 0,
  note: `Chưa đọc được ${what}: thiếu bảng ${missing.join(', ')}. Hãy nói rõ là chưa có dữ liệu, đừng đoán số.`,
  partial: true,
  missing,
});

export const todayIso = (): string => new Date().toISOString();

// ---------- mốc ngày giờ Việt Nam ----------

export const VN_MS = 7 * 3600_000;
const p2 = (n: number) => String(n).padStart(2, '0');
/** Ngày hôm nay theo giờ Việt Nam, dạng YYYY-MM-DD. */
export const vnToday = (now = new Date()): string => new Date(now.getTime() + VN_MS).toISOString().slice(0, 10);
export const addDays = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** Mốc so chuỗi của bản SQLite (giờ lưu là TEXT ISO +07:00). */
export const dayLo = (d: string) => `${d}T00:00:00`;
export const dayHi = (d: string) => `${d}T23:59:59+07:00`;
/** Bản Postgres: đầu ngày theo giờ Việt Nam, dùng làm cận của khoảng nửa mở [đầu ngày, đầu ngày kế). */
export const vnStart = (d: string) => `${d}T00:00:00+07:00`;
/** 'YYYY-MM-DDTHH:MM…' → số phút trong ngày (giờ ghi trong chuỗi, tức giờ VN). */
export const minuteOf = (iso: string): number => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));
const hhmm = (m: number) => `${p2(Math.floor(m / 60))}:${p2(m % 60)}`;
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');

export const STATUS_VI: Record<string, string> = {
  chua_xac_nhan: 'chưa xác nhận', xac_nhan: 'đã xác nhận', da_den: 'đã đến', khong_den: 'không đến', huy: 'huỷ', dat_online: 'đặt online chưa nhận',
};

// ======================================================================== agent-tools.ts

// ---------- 1. Khách cần chăm sóc ----------

export const spaCustomersNeedingCareParams = z.object({
  days: z.coerce.number().int().min(1).max(3650).default(60).describe('Chưa quay lại quá bao nhiêu ngày'),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  /** Khách chưa từng đến lần nào cũng tính là cần chăm sóc. */
  include_never: z.coerce.boolean().default(true),
});
export type SpaCustomersNeedingCareParams = z.infer<typeof spaCustomersNeedingCareParams>;

export interface SpaCareRow {
  customer_id: string;
  code: string;
  full_name: string;
  phone: string;
  last_visit_at: string | null;
  days_since_visit: number | null;
  last_service: string | null;
  total_spend: number;
  debt: number;
  active_cards: number;
}

export function careResult(p: SpaCustomersNeedingCareParams, rows: SpaCareRow[], hasLine: boolean): SpaAgentResult<SpaCareRow> {
  return {
    items: rows,
    count: rows.length,
    note: `Khách chưa quay lại từ ${p.days} ngày trở lên${p.include_never ? ' (kể cả khách chưa từng đến)' : ''}. last_service là dịch vụ gần nhất đã làm. Chỉ đọc: muốn mời khách thì soạn tin, không tự tạo đơn hay lịch.`,
    partial: !hasLine,
    missing: hasLine ? [] : ['spa_order_line'],
  };
}

// ---------- 2. Thẻ còn buổi chưa đặt lịch ----------

export const spaCardsWithRemainingParams = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  /** Chỉ lấy thẻ không có lịch hẹn nào từ hôm nay trở đi. */
  only_unscheduled: z.coerce.boolean().default(true),
  min_remaining: z.coerce.number().int().min(1).default(1),
});
export type SpaCardsWithRemainingParams = z.infer<typeof spaCardsWithRemainingParams>;

export interface SpaCardRemainingRow {
  card_id: string;
  code: string;
  customer_id: string;
  customer_name: string | null;
  phone: string | null;
  package_name: string | null;
  total_sessions: number;
  used_sessions: number;
  remaining: number;
  value: number;
  paid: number;
  /** Tiền đã thu nhưng chưa trả bằng dịch vụ (ước theo tỉ lệ buổi còn lại). */
  unused_value: number;
  expires_at: string | null;
  next_appointment_at: string | null;
}

export function cardsRemainingResult(
  p: SpaCardsWithRemainingParams,
  rows: Omit<SpaCardRemainingRow, 'unused_value'>[],
  hasAppt: boolean,
): SpaAgentResult<SpaCardRemainingRow> {
  const items: SpaCardRemainingRow[] = rows.map((r) => ({
    ...r,
    unused_value: r.total_sessions > 0 ? Math.round((r.paid * r.remaining) / r.total_sessions) : 0,
  }));
  return {
    items,
    count: items.length,
    note: `Thẻ liệu trình đang chạy, còn ít nhất ${p.min_remaining} buổi${p.only_unscheduled ? ' và chưa có lịch hẹn nào từ hôm nay trở đi' : ''}. unused_value là tiền đã thu nhưng chưa trả bằng dịch vụ (ước theo tỉ lệ buổi còn lại). Chỉ đọc: KHÔNG được trừ buổi.`,
    partial: !hasAppt,
    missing: hasAppt ? [] : ['spa_appointment'],
  };
}

// ---------- 3. Công nợ đang mở ----------

export const spaOpenDebtsParams = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  min_amount: z.coerce.number().int().min(0).default(1).describe('Chỉ lấy đơn còn nợ từ mức này trở lên (VND)'),
  older_than_days: z.coerce.number().int().min(0).default(0).describe('Chỉ lấy đơn bán cách đây quá bao nhiêu ngày'),
});
export type SpaOpenDebtsParams = z.infer<typeof spaOpenDebtsParams>;

export interface SpaOpenDebtRow {
  order_id: string;
  order_code: string;
  customer_id: string | null;
  customer_name: string | null;
  phone: string | null;
  total: number;
  paid: number;
  debt: number;
  status: string;
  ordered_at: string;
  days_open: number;
}

export type SpaOpenDebtsResult = SpaAgentResult<SpaOpenDebtRow> & { total_debt: number };

export function openDebtsResult(rows: SpaOpenDebtRow[], totalDebt: number): SpaOpenDebtsResult {
  return {
    items: rows,
    count: rows.length,
    total_debt: totalDebt,
    note: 'Đơn còn nợ, cũ nhất trước. total_debt là tổng nợ của toàn bộ đơn khớp bộ lọc, không chỉ phần đang hiện. Chỉ đọc: KHÔNG được ghi nhận thanh toán.',
    partial: false,
    missing: [],
  };
}

// ---------- 4. Doanh thu theo kỳ ----------

export const spaRevenueSummaryParams = z.object({
  from: z.string().optional().describe('Từ ngày, dạng YYYY-MM-DD; bỏ trống = đầu tháng này'),
  to: z.string().optional().describe('Đến ngày, dạng YYYY-MM-DD; bỏ trống = hôm nay'),
});
export type SpaRevenueSummaryParams = z.infer<typeof spaRevenueSummaryParams>;

export interface SpaRevenueSummary {
  period: { from: string; to: string };
  orders: { count: number; total: number; paid: number; debt: number };
  by_method: Record<string, number>;
  cash: { in: number; out: number };
  summary: { in: number; out: number; profit: number };
  by_month: { month: string; gross: number }[];
  note: string;
  partial: boolean;
  missing: string[];
}

/** Kỳ mặc định: đầu tháng này → hôm nay (theo ngày UTC như bản cũ). */
export function revenuePeriod(p: SpaRevenueSummaryParams): { from: string; to: string } {
  const today = todayIso().slice(0, 10);
  return { from: p.from || `${today.slice(0, 7)}-01`, to: p.to || today };
}

export function revenueBase(from: string, to: string): SpaRevenueSummary {
  return {
    period: { from, to },
    orders: { count: 0, total: 0, paid: 0, debt: 0 },
    by_method: {},
    cash: { in: 0, out: 0 },
    summary: { in: 0, out: 0, profit: 0 },
    by_month: [],
    note: '',
    partial: false,
    missing: [],
  };
}

/** Điền summary + note sau khi đã có orders/by_method/cash/by_month. */
export function revenueFinish(base: SpaRevenueSummary, missing: string[]): SpaRevenueSummary {
  const o = base.orders;
  const { from, to } = base.period;
  base.summary = { in: o.paid + base.cash.in, out: base.cash.out, profit: o.paid + base.cash.in - base.cash.out };
  base.missing = missing;
  base.partial = missing.length > 0;
  base.note = [
    `Kỳ ${from} → ${to}.`,
    'orders.paid là thực thu của đơn trong kỳ; orders.debt là phần còn nợ.',
    'by_method cộng theo giờ thu tiền nên có thể lệch orders.paid khi khách trả cho đơn kỳ trước.',
    missing.length ? `Thiếu bảng ${missing.join(', ')} nên phần tương ứng đang để 0.` : '',
    'Chỉ đọc: KHÔNG được tạo phiếu thu chi.',
  ]
    .filter(Boolean)
    .join(' ');
  return base;
}

// ======================================================================== agent-tools-ops.ts

// ---------- 5. Lịch trong ngày ----------

export const spaAppointmentsDayParams = z.object({
  date: day.optional().describe('Ngày cần xem, YYYY-MM-DD; bỏ trống = hôm nay'),
  staff_id: z.string().optional().describe('Chỉ lấy lịch của một KTV'),
});

export interface SpaApptDayRow {
  appointment_id: string;
  code: string;
  start_at: string;
  end_at: string;
  status: string;
  status_label: string;
  source: string;
  customer_id: string | null;
  customer_name: string | null;
  phone: string | null;
  services: string | null;
  staff: string | null;
  reminded: boolean;
  note: string | null;
}

export type SpaApptDayRaw = Omit<SpaApptDayRow, 'status_label' | 'reminded'> & { reminded: number | boolean };

export interface SpaAppointmentsDayResult extends SpaAgentResult<SpaApptDayRow> {
  date: string;
  by_status: Record<string, number>;
  by_staff: { staff: string; appointments: number; minutes: number }[];
}

export function appointmentsDayResult(date: string, rows: SpaApptDayRaw[], missing: string[]): SpaAppointmentsDayResult {
  const items: SpaApptDayRow[] = rows.map((r) => ({ ...r, reminded: !!r.reminded, status_label: STATUS_VI[r.status] ?? r.status }));
  const by_status: Record<string, number> = {};
  for (const r of items) by_status[r.status] = (by_status[r.status] ?? 0) + 1;
  const load = new Map<string, { staff: string; appointments: number; minutes: number }>();
  for (const r of items) {
    if (r.status === 'huy' || r.status === 'khong_den') continue;
    const mins = Math.max(0, minuteOf(r.end_at) - minuteOf(r.start_at));
    for (const name of (r.staff ?? 'Chưa gán KTV').split(', ')) {
      const cur = load.get(name) ?? { staff: name, appointments: 0, minutes: 0 };
      cur.appointments += 1;
      cur.minutes += mins;
      load.set(name, cur);
    }
  }
  return {
    date,
    items,
    count: items.length,
    by_status,
    by_staff: [...load.values()].sort((a, b) => b.minutes - a.minutes),
    note: `Lịch ngày ${date}. status 'dat_online' là khách tự đặt chưa ai nhận; 'chua_xac_nhan' cần gọi xác nhận. reminded = đã gửi nhắc. by_staff tính phút bận (bỏ lịch huỷ/không đến). Chỉ đọc: không tự đổi trạng thái hay đặt lịch.`,
    partial: missing.length > 0,
    missing,
  };
}

// ---------- 6. Giờ trống ----------

export const spaFreeSlotsParams = z.object({
  date: day.optional().describe('Ngày, YYYY-MM-DD; bỏ trống = hôm nay'),
  open: z.string().regex(/^\d{2}:\d{2}$/).default('09:00').describe('Giờ mở cửa'),
  close: z.string().regex(/^\d{2}:\d{2}$/).default('20:00').describe('Giờ đóng cửa'),
  min_minutes: z.coerce.number().int().min(15).max(600).default(60).describe('Chỉ lấy khoảng trống dài ít nhất bấy nhiêu phút'),
});
export type SpaFreeSlotsParams = z.infer<typeof spaFreeSlotsParams>;

export interface SpaFreeSlotRow {
  staff_id: string;
  staff: string;
  slots: { from: string; to: string; minutes: number }[];
  free_minutes: number;
}

export type SpaFreeSlotsResult = SpaAgentResult<SpaFreeSlotRow> & { date: string };

export function freeSlotsResult(
  p: SpaFreeSlotsParams,
  date: string,
  staff: { id: string; name: string }[],
  busy: { staff_id: string; start_at: string; end_at: string }[],
): SpaFreeSlotsResult {
  const open = minuteOf(`0000-00-00T${p.open}`);
  const close = minuteOf(`0000-00-00T${p.close}`);
  // Hôm nay thì không gợi ý giờ đã qua.
  const nowVn = new Date(Date.now() + VN_MS);
  const floor = date === vnToday() ? Math.max(open, nowVn.getUTCHours() * 60 + nowVn.getUTCMinutes()) : open;
  const items: SpaFreeSlotRow[] = staff.map((s) => {
    const mine = busy.filter((b) => b.staff_id === s.id).map((b) => [minuteOf(b.start_at), minuteOf(b.end_at)] as const);
    const slots: SpaFreeSlotRow['slots'] = [];
    let cur = floor;
    for (const [a, b] of mine) {
      if (a - cur >= p.min_minutes) slots.push({ from: hhmm(cur), to: hhmm(a), minutes: a - cur });
      cur = Math.max(cur, b);
    }
    if (close - cur >= p.min_minutes) slots.push({ from: hhmm(cur), to: hhmm(close), minutes: close - cur });
    return { staff_id: s.id, staff: s.name, slots, free_minutes: slots.reduce((n, x) => n + x.minutes, 0) };
  });
  return {
    date,
    items,
    count: items.length,
    note: `Khoảng trống ≥ ${p.min_minutes} phút của từng KTV nhận lịch, ngày ${date}, giờ mở ${p.open}–${p.close}. Đây là gợi ý để mời khách; muốn giữ chỗ thì báo lễ tân đặt lịch, bot không tự đặt.`,
    partial: false,
    missing: [],
  };
}

// ---------- 7. Chăm sóc sau buổi ----------

export const spaAftercareDueParams = z.object({
  days: z.coerce.number().int().min(1).max(60).default(10).describe('Lấy các buổi đã làm trong bấy nhiêu ngày gần đây'),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});
export type SpaAftercareDueParams = z.infer<typeof spaAftercareDueParams>;

export interface SpaAftercareRow {
  customer_id: string;
  customer_name: string | null;
  phone: string | null;
  card_code: string;
  service: string | null;
  session_no: number;
  sessions_total: number;
  used_at: string;
  days_since: number;
  /** Mốc chăm sóc rơi vào hôm nay: 'ngay-1' | 'ngay-3' | 'ngay-7' | null. */
  touchpoint: string | null;
  /** Ngày nên làm buổi kế (theo session_gap_days của gói); null = gói không đặt giãn cách hoặc đã hết buổi. */
  next_session_due: string | null;
  next_appointment_at: string | null;
}

export type SpaAftercareRaw = Omit<SpaAftercareRow, 'days_since' | 'touchpoint' | 'next_session_due'> & { used: number; gap: number | null };

export function aftercareResult(p: SpaAftercareDueParams, today: string, rows: SpaAftercareRaw[], hasPkg: boolean, hasAppt: boolean): SpaAgentResult<SpaAftercareRow> {
  const items: SpaAftercareRow[] = rows.map(({ used, gap, ...r }) => {
    const usedDay = r.used_at.slice(0, 10);
    const days_since = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${usedDay}T00:00:00Z`)) / 864e5);
    const touchpoint = days_since === 1 ? 'ngay-1' : days_since === 3 ? 'ngay-3' : days_since === 7 ? 'ngay-7' : null;
    const next_session_due = gap && used < r.sessions_total ? addDays(usedDay, gap) : null;
    return { ...r, days_since, touchpoint, next_session_due };
  });
  return {
    items,
    count: items.length,
    note: `Buổi gần nhất của từng dịch vụ trong thẻ, làm trong ${p.days} ngày qua. touchpoint cho biết hôm nay là mốc hỏi thăm ngày 1/3/7. next_session_due là ngày nên làm buổi kế theo giãn cách của gói; có next_appointment_at thì khách đã có lịch. Chỉ đọc: không trừ buổi, không đặt lịch.`,
    partial: !hasPkg || !hasAppt,
    missing: [!hasPkg && 'spa_package', !hasAppt && 'spa_appointment'].filter(Boolean) as string[],
  };
}

// ---------- 8. Kho: tồn thấp + vật tư cần cho lịch sắp tới ----------

export const spaLowStockParams = z.object({
  threshold: z.coerce.number().min(0).default(5).describe('Cảnh báo khi tồn (đơn vị gốc) từ mức này trở xuống'),
  forecast_days: z.coerce.number().int().min(1).max(30).default(7).describe('Tính vật tư cần cho lịch trong bấy nhiêu ngày tới'),
});
export type SpaLowStockParams = z.infer<typeof spaLowStockParams>;

export interface SpaLowStockRow {
  product_id: string;
  code: string;
  name: string;
  kind: string;
  unit: string;
  qty: number;
  /** Vật tư cần cho lịch sắp tới theo định mức dịch vụ (0 nếu không thuộc định mức nào). */
  needed: number;
  shortage: number;
  negative: boolean;
}

export function lowStockResult(
  p: SpaLowStockParams,
  stock: Omit<SpaLowStockRow, 'needed' | 'shortage' | 'negative'>[],
  need: Map<string, number>,
  canForecast: boolean,
): SpaAgentResult<SpaLowStockRow> {
  const items = stock
    .map((r) => {
      const needed = need.get(r.product_id) ?? 0;
      return { ...r, needed, shortage: Math.max(0, needed - r.qty), negative: r.qty < 0 };
    })
    .filter((r) => r.negative || r.qty <= p.threshold || r.shortage > 0)
    .sort((a, b) => Number(b.negative) - Number(a.negative) || b.shortage - a.shortage || a.qty - b.qty);
  return {
    items,
    count: items.length,
    note: `Sản phẩm tồn ≤ ${p.threshold}, tồn âm, hoặc không đủ cho lịch ${p.forecast_days} ngày tới (needed tính theo định mức vật tư, cùng đơn vị với định mức). Tồn âm nghĩa là xuất dùng mà chưa có phiếu nhập. Chỉ đọc: chỉ đề xuất danh sách nhập, không tạo phiếu.`,
    partial: !canForecast,
    missing: canForecast ? [] : ['spa_service_consumable'],
  };
}

// ---------- 9. Soát dữ liệu ----------

export const spaDataQualityParams = z.object({
  days: z.coerce.number().int().min(1).max(365).default(7).describe('Soát dữ liệu phát sinh trong bấy nhiêu ngày gần đây (mặc định 7)'),
  max_refs: z.coerce.number().int().min(1).max(500).default(200).describe('Số mã tối đa liệt kê cho mỗi loại lỗi'),
});
export type SpaDataQualityParams = z.infer<typeof spaDataQualityParams>;

export interface SpaDataIssue {
  kind: string;
  label: string;
  count: number;
  /** Mã để người sửa tìm, đủ hết trừ khi vượt max_refs (khi đó truncated = true). */
  samples: string[];
  truncated: boolean;
  fix: string;
}

export interface SpaPaymentMethodRate {
  /** Số phiếu thu trong kỳ, không tính phiếu đối ứng và phiếu đã bị đối ứng. */
  total: number;
  specific: number;
  /** % phiếu thu có phương thức cụ thể; null khi kỳ này chưa có phiếu thu. Mục tiêu v1: ≥ 95. */
  rate: number | null;
  meets_target: boolean | null;
}

export type SpaDataQualityResult = SpaAgentResult<SpaDataIssue> & { days: number; payment_method_rate: SpaPaymentMethodRate | null };

/** Định nghĩa từng loại lỗi dữ liệu (nhãn + cách sửa). SQL nằm ở repo/pg theo cùng `kind`. */
export const DATA_ISSUE_KINDS = [
  { kind: 'payment-khac', tables: ['spa_payment'], label: 'Phiếu thu ghi "Phương thức khác"', fix: 'Mở đơn, sửa phương thức thanh toán cho đúng (tiền mặt, chuyển khoản…).' },
  { kind: 'service-duration', tables: ['spa_service'], label: 'Dịch vụ chưa có thời lượng thật', fix: 'Vào Dịch vụ, nhập thời lượng để xếp lịch tự động.' },
  { kind: 'arrived-no-order', tables: ['spa_appointment'], label: 'Khách đã đến nhưng lịch chưa gắn đơn', fix: 'Mở lịch, tạo đơn hoặc trừ buổi cho khách.' },
  { kind: 'online-unhandled', tables: ['spa_appointment'], label: 'Lịch khách tự đặt online chưa ai nhận', fix: 'Gọi khách xác nhận rồi đổi trạng thái lịch.' },
  { kind: 'past-unconfirmed', tables: ['spa_appointment'], label: 'Lịch đã qua giờ mà vẫn "chưa xác nhận"', fix: 'Đổi sang đã đến, không đến hoặc huỷ.' },
  { kind: 'stock-negative', tables: ['spa_stock', 'spa_product'], label: 'Tồn kho âm', fix: 'Lập phiếu nhập còn thiếu hoặc phiếu kiểm kê.' },
  { kind: 'customer-no-source', tables: ['spa_customer'], label: 'Khách mới chưa ghi nguồn', fix: 'Mở hồ sơ, chọn nguồn khách (để biết kênh nào ra khách).' },
  { kind: 'usage-no-staff', tables: ['spa_card_usage'], label: 'Buổi đã trừ mà chưa ghi KTV', fix: 'Mở đơn trừ buổi, gán KTV thực hiện.' },
] as const;

export function dataIssue(p: SpaDataQualityParams, def: (typeof DATA_ISSUE_KINDS)[number], refs: string[]): SpaDataIssue | null {
  if (!refs.length) return null;
  return { kind: def.kind, label: def.label, count: refs.length, samples: refs.slice(0, p.max_refs), truncated: refs.length > p.max_refs, fix: def.fix };
}

export function paymentRate(total: number, specificRaw: number | null): SpaPaymentMethodRate {
  const specific = specificRaw ?? 0;
  const rate = total ? Math.round((specific / total) * 1000) / 10 : null;
  return { total, specific, rate, meets_target: rate === null ? null : rate >= 95 };
}

export function dataQualityResult(p: SpaDataQualityParams, out: SpaDataIssue[], missing: string[], rate: SpaPaymentMethodRate | null): SpaDataQualityResult {
  return {
    days: p.days,
    payment_method_rate: rate,
    items: out,
    count: out.reduce((n, x) => n + x.count, 0),
    note: `Lỗi dữ liệu phát sinh trong ${p.days} ngày gần đây (riêng dịch vụ, tồn âm và lịch online là toàn bộ, không theo ngày). samples là đủ mã cần sửa, trừ loại có truncated = true. payment_method_rate là tỉ lệ phiếu thu có phương thức cụ thể trong kỳ, mục tiêu ≥ 95%. Chỉ đọc: liệt kê và giao người sửa, không tự sửa.`,
    partial: missing.length > 0,
    missing,
  };
}

// ---------- 10. Nguồn khách → doanh thu ----------

export const spaCustomerSourcesParams = z.object({
  from: day.optional().describe('Từ ngày; bỏ trống = 90 ngày trước'),
  to: day.optional().describe('Đến ngày; bỏ trống = hôm nay'),
});
export type SpaCustomerSourcesParams = z.infer<typeof spaCustomerSourcesParams>;

export interface SpaSourceRow {
  source: string;
  new_customers: number;
  buying_customers: number;
  orders: number;
  revenue: number;
  paid: number;
}

export type SpaCustomerSourcesResult = SpaAgentResult<SpaSourceRow> & { period: { from: string; to: string } };

export function sourcesPeriod(p: SpaCustomerSourcesParams): { from: string; to: string } {
  const to = p.to || vnToday();
  return { from: p.from || addDays(to, -90), to };
}

export function sourcesResult(from: string, to: string, rows: SpaSourceRow[], hasSrc: boolean): SpaCustomerSourcesResult {
  return {
    period: { from, to },
    items: rows,
    count: rows.length,
    note: `Kỳ ${from} → ${to}. new_customers là khách tạo hồ sơ trong kỳ; revenue/paid là đơn bán (không tính đơn trừ buổi) của khách thuộc nguồn đó trong kỳ. Muốn ra chi phí/khách hay ROAS thì lấy chi phí quảng cáo từ công cụ marketing rồi chia, nói rõ nguồn số. "Chưa ghi nguồn" lớn nghĩa là lễ tân chưa nhập nguồn.`,
    partial: !hasSrc,
    missing: hasSrc ? [] : ['spa_customer_source'],
  };
}

// ---------- 11. KPI từng KTV / nhân viên ----------

export const spaStaffKpiParams = z.object({
  from: day.optional().describe('Từ ngày; bỏ trống = đầu tháng này'),
  to: day.optional().describe('Đến ngày; bỏ trống = hôm nay'),
});
export type SpaStaffKpiParams = z.infer<typeof spaStaffKpiParams>;

export interface SpaStaffKpiRow {
  staff_id: string;
  staff: string;
  line_revenue: number;
  lines: number;
  sessions_done: number;
  appointments: number;
  no_shows: number;
  commission: number;
}

export type SpaStaffKpiResult = SpaAgentResult<SpaStaffKpiRow> & { period: { from: string; to: string } };

export function kpiPeriod(p: SpaStaffKpiParams): { from: string; to: string } {
  const to = p.to || vnToday();
  return { from: p.from || `${to.slice(0, 7)}-01`, to };
}

export function staffKpiResult(from: string, to: string, rows: SpaStaffKpiRow[]): SpaStaffKpiResult {
  const items = rows.filter((r) => r.line_revenue || r.lines || r.sessions_done || r.appointments || r.commission);
  return {
    period: { from, to },
    items,
    count: items.length,
    note: `Kỳ ${from} → ${to}. line_revenue là thành tiền các dòng đơn gắn tên người đó; sessions_done là số buổi đã trừ do người đó làm; commission là hoa hồng tính theo đơn (chưa chắc đã chi). Đây là số nội bộ: chỉ đưa cho chủ/quản lý, không đăng ở nhóm chung.`,
    partial: false,
    missing: [] as string[],
  };
}

// ---------- 12. Bảng giá dịch vụ & gói ----------

export const spaServiceCatalogParams = z.object({
  q: z.string().trim().max(100).optional().describe('Lọc theo tên'),
});
export type SpaServiceCatalogParams = z.infer<typeof spaServiceCatalogParams>;

export interface SpaServiceCatalogResult extends SpaAgentResult<unknown> {
  services: unknown[];
  packages: unknown[];
}

export function serviceCatalogResult(services: unknown[], packages: unknown[], hasPkg: boolean): SpaServiceCatalogResult {
  return {
    services,
    packages,
    items: [] as unknown[],
    count: services.length + packages.length,
    note: 'Bảng giá đang bán: dịch vụ (price là giá niêm yết, sale_price là giá khuyến mãi nếu có; duration_min null = chưa nhập thời lượng) và gói liệu trình (sale_price là giá bán, session_gap_days là số ngày giữa hai buổi). Chỉ được báo đúng giá ở đây; giảm giá thêm phải chuyển người.',
    partial: !hasPkg,
    missing: hasPkg ? [] : ['spa_package'],
  };
}
