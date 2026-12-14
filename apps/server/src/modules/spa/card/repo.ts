// Lenxy SMP — kho truy vấn cho thẻ liệu trình, gói liệu trình và ví trả trước.
// Nguyên tắc của lát cắt này: buổi trong thẻ là TIỀN KHÁCH ĐÃ TRẢ nhưng chưa nhận dịch vụ.
// Vì vậy: không xoá cứng bản ghi nào, mọi thao tác chạm số buổi đều nằm trong một transaction
// và đều ghi audit; trừ buổi sai là tranh chấp với khách, không phải lỗi hiển thị.
import type {
  SpaCard,
  SpaCardDetail,
  SpaCardUsage,
  SpaPackagePatch,
} from '@aios/shared';
import { pad } from '../ids.js';
type Row = Record<string, unknown>;

/** Lỗi nghiệp vụ có mã HTTP đi kèm. 409 = trừ buổi vượt trần, thẻ hết hạn, thẻ đã khoá. */
export class SpaCardError extends Error {
  constructor(
    message: string,
    public status: 400 | 401 | 403 | 404 | 409 = 400,
    public code: 'bad_request' | 'unauthorized' | 'not_found' | 'conflict' | 'forbidden' = 'bad_request',
  ) {
    super(message);
  }
}
export const notFound = (m: string) => new SpaCardError(m, 404, 'not_found');
export const conflict = (m: string) => new SpaCardError(m, 409, 'conflict');

/**
 * Thông báo "thẻ quá hạn". Route nhận ra lỗi này để đánh dấu thẻ 'expired' SAU khi transaction trừ buổi/tiêu ví
 * đã cuộn lại (bản Postgres chạy cả lệnh trong một transaction nên không tự giữ được lệnh UPDATE trạng thái).
 */
export const CARD_EXPIRED_MSG = 'Thẻ đã quá hạn sử dụng. Gia hạn thẻ trước khi trừ buổi.';
export const PREPAID_EXPIRED_MSG = 'Thẻ trả trước đã hết hạn.';

// ---------------------------------------------------------------------------
// Tiện ích chung
// ---------------------------------------------------------------------------

export const nowIso = (): string => new Date().toISOString();
/** Mã thẻ trả trước. ids.ts chỉ có mã thẻ liệu trình nên mã ví khai tại đây. */
export const prepaidCardCode = (n: number): string => `THE-TT-${pad(n, 4)}`;

export const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
export const int = (v: unknown): number => Math.round(num(v));
export const strOrNull = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
};

/** Mốc thời gian về số mili giây. Chịu cả 'YYYY-MM-DD', ISO và 'YYYY-MM-DD HH:MM:SS' của SQLite. */
export function ms(v: unknown): number | null {
  const s = strOrNull(v);
  if (!s) return null;
  const t = Date.parse(/\d{4}-\d{2}-\d{2} \d{2}:/.test(s) ? s.replace(' ', 'T') + 'Z' : s);
  return Number.isNaN(t) ? null : t;
}
export const DAY = 86_400_000;
/** Số ngày trọn vẹn giữa hai mốc, làm tròn xuống. */
function daysBetween(fromV: unknown, toV: unknown = nowIso()): number | null {
  const a = ms(fromV);
  const b = ms(toV);
  if (a === null || b === null) return null;
  return Math.floor((b - a) / DAY);
}
export function addDays(fromV: unknown, days: number): string | null {
  const a = ms(fromV);
  if (a === null) return null;
  return new Date(a + days * DAY).toISOString();
}
/** Thẻ đã quá hạn chưa. expires_at NULL = không giới hạn. */
export function isExpired(expiresAt: unknown, at: string = nowIso()): boolean {
  const e = ms(expiresAt);
  const t = ms(at);
  if (e === null || t === null) return false;
  return e < t;
}

// ---------------------------------------------------------------------------
// Gói liệu trình
// ---------------------------------------------------------------------------
export const PACKAGE_FIELDS: Array<keyof SpaPackagePatch> = [
  'name', 'code', 'scope', 'face_value', 'discount', 'sale_price', 'validity_days',
  'session_gap_days', 'finish_within_days', 'note', 'status',
];
// ---------------------------------------------------------------------------
// Phát hành thẻ từ đơn hàng
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Đọc thẻ
// ---------------------------------------------------------------------------

/** Thẻ không đếm được buổi: gói unlimited, hoặc mọi dịch vụ trong thẻ để total = 0. */
function isUnlimitedRow(r: Row): boolean {
  return int(r.unlimited) === 1 || int(r.open_items) > 0 || int(r.total_sessions) === 0;
}

export function toCard(r: Row): SpaCard {
  const totalSessions = int(r.total_sessions);
  const usedSessions = int(r.used_sessions);
  const unlimited = isUnlimitedRow(r);
  const remaining = unlimited ? null : Math.max(totalSessions - usedSessions, 0);
  return {
    id: String(r.id),
    code: String(r.code),
    customer_id: String(r.customer_id),
    customer_name: strOrNull(r.customer_name),
    customer_phone: strOrNull(r.customer_phone),
    package_id: String(r.package_id),
    package_name: strOrNull(r.package_name),
    order_id: strOrNull(r.order_id),
    order_code: strOrNull(r.order_code),
    value: int(r.value),
    paid: int(r.paid),
    expires_at: strOrNull(r.expires_at),
    status: String(r.status) as SpaCard['status'],
    note: strOrNull(r.note),
    created_at: String(r.created_at),
    unlimited: unlimited ? 1 : 0,
    total_sessions: totalSessions,
    used_sessions: usedSessions,
    remaining_sessions: remaining,
    // Thẻ unlimited KHÔNG quy đổi ra tiền được: trả null chứ không trả 0.
    unused_value: remaining === null || totalSessions === 0 ? null : Math.round((int(r.value) * remaining) / totalSessions),
    age_days: daysBetween(r.created_at) ?? 0,
    days_since_last_use: r.last_used_at ? daysBetween(r.last_used_at) : null,
    session_gap_days: r.session_gap_days === null || r.session_gap_days === undefined ? null : int(r.session_gap_days),
    finish_within_days:
      r.finish_within_days === null || r.finish_within_days === undefined ? null : int(r.finish_within_days),
  };
}

/**
 * Điểm rủi ro để xếp bảng thẻ: tiền đang treo nhân với độ dài thời gian treo.
 * Thẻ bán hôm qua 50 triệu chưa đáng lo bằng thẻ 10 triệu treo hai năm, nên tuổi thẻ
 * phải có mặt trong công thức. Thẻ unlimited không quy đổi được nên lấy nguyên giá trị thẻ
 * CHỈ để xếp chỗ, không bao giờ cộng vào tổng tiền treo.
 */
export function riskScore(c: SpaCard): number {
  const pending = c.unused_value ?? (c.unlimited === 1 ? c.value : 0);
  const age = c.age_days ?? 0;
  return pending * (1 + age / 30);
}

/** Nhịp buổi thực tế: mua xong bao lâu mới làm buổi đầu, giãn cách trung bình, tổng thời gian dùng. */
export function rhythmOf(card: SpaCard, usages: SpaCardUsage[]): SpaCardDetail['rhythm'] {
  const live = usages.filter((u) => !u.voided_at);
  const times = live.map((u) => ms(u.used_at)).filter((t): t is number => t !== null).sort((a, b) => a - b);
  const first = times[0] ?? null;
  const last = times[times.length - 1] ?? null;
  const createdMs = ms(card.created_at);
  const daysToFirst = first !== null && createdMs !== null ? Math.max(Math.floor((first - createdMs) / DAY), 0) : null;
  const spanDays = times.length >= 2 && first !== null && last !== null ? Math.floor((last - first) / DAY) : null;
  const avgGap = times.length >= 2 && spanDays !== null ? Math.round((spanDays / (times.length - 1)) * 10) / 10 : null;
  const remaining = card.remaining_sessions;
  const perGap = avgGap && avgGap > 0 ? avgGap : (card.session_gap_days ?? null);
  const projected = remaining !== null && remaining !== undefined && remaining > 0 && perGap ? Math.round(remaining * perGap) : null;
  return {
    days_to_first: daysToFirst,
    avg_gap_days: avgGap,
    span_days: spanDays,
    planned_gap_days: card.session_gap_days ?? null,
    projected_days_left: projected,
  };
}

// ---------------------------------------------------------------------------
// Trừ buổi — thao tác nguy hiểm nhất của module
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Thẻ trả trước (ví khách)
// ---------------------------------------------------------------------------
