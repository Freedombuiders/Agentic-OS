// Lenxy SMP — truy vấn SQLite cho lát cắt Khách hàng.
// Mẫu bám theo apps/server/src/crm/repo.ts: prepared statement trần, không ORM,
// hàm ghi nhiều bảng chạy trong một transaction.
//
// LƯU Ý QUAN TRỌNG — bảng của lát cắt khác:
// Công nợ, tổng chi tiêu, thẻ đang chạy, lịch hẹn, hành trình đều phải đọc spa_order,
// spa_payment, spa_card, spa_card_item, spa_card_usage, spa_appointment, spa_prepaid_card.
// Những bảng đó do các lát cắt khác tạo ở migration SAU 061, nên lúc chạy có thể chưa tồn tại.
// Vì vậy mọi truy vấn chạm vào chúng đều đi qua hasTable(): chưa có bảng thì trả 0 / mảng rỗng
// chứ không ném lỗi, và overview đánh dấu `partial: true` để web biết số đang là tạm.
import {
  spaNormPhone,
  type SpaCustomerTodo,
  type SpaTag,
} from '@aios/shared';
type Row = Record<string, unknown>;

/** Lỗi nghiệp vụ trả về đúng khuôn { error: { code, message, field? } } của 03-api-spec.md. */
export class SpaError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: 400 | 403 | 404 | 409 | 422 = 400,
    public field?: string,
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

/** Người thao tác ghi vào nhật ký: id nhân viên / id phiên / 'system', kèm IP. */
export interface SpaActorRef {
  actorId: string;
  ip?: string;
}

/** Mốc "chưa quay lại": quá ngần này ngày không đến thì hiện việc "Mời quay lại". */
export const SPA_REVISIT_DAYS = 90;

/** Bỏ dấu + chữ thường để tìm kiếm tiếng Việt không phụ thuộc dấu. */
export function norm(s: string): string {
  return (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

// ---------- ánh xạ cột ----------

/** Các cột người dùng được ghi. Mã (code) và dấu thời gian do server giữ. */
export const WRITABLE = [
  'code2', 'full_name', 'phone', 'email', 'gender', 'birthday', 'job', 'facebook',
  'nationality', 'id_number', 'tax_code', 'address', 'province', 'district', 'ward',
  'branch_id', 'group_id', 'source_id', 'referrer_code', 'owner_staff_id', 'contact_staff_id',
  'bank_holder', 'bank_name', 'bank_account', 'note',
] as const;

/** Chuỗi rỗng ở ô tuỳ chọn lưu thành NULL cho sạch dữ liệu. */
function cell(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

function cols(body: Record<string, unknown>): Row {
  const out: Row = {};
  for (const k of WRITABLE) {
    if (!(k in body) || body[k] === undefined) continue;
    out[k] = cell(body[k]);
  }
  const rawPhone = out.phone;
  if (typeof rawPhone === 'string') out.phone = spaNormPhone(rawPhone);
  if (out.full_name === null) throw new SpaError('invalid', 'Chưa nhập tên khách.', 400, 'full_name');
  return out;
}

/** Cùng luật làm sạch cột cho mọi backend (SQLite cũ và Postgres) — xem customer/store.ts. */
export const customerWritableColumns = cols;

// ---------- nhãn ----------
// ---------- đọc hồ sơ ----------
// ---------- danh sách ----------

export function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = Date.parse(iso.length <= 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
}

/** Việc cần làm của một khách: ưu tiên tiền trước, rồi mới tới chăm sóc. */
export function todoOf(debt: number, lastVisitAt: string | null, createdAt: string): SpaCustomerTodo {
  if (debt > 0) return 'thu_no';
  // Chưa từng mua thì tính từ ngày tạo hồ sơ, để khách mới không bị gắn nhãn sai.
  const d = daysSince(lastVisitAt ?? createdAt);
  if (d !== null && d >= SPA_REVISIT_DAYS) return 'moi_quay_lai';
  return 'chua_toi_han';
}

// ---------- tạo / sửa ----------
// ---------- hồ sơ 360 ----------
// ---------- hành trình ----------
// ---------- hồ sơ y tế ----------

export const MEDICAL_FIELDS = ['conditions', 'allergies', 'current_need', 'consult_guidance', 'consult_target', 'symptoms', 'extra'] as const;
// ---------- ảnh trước/sau ----------
// ---------- gộp hồ sơ trùng ----------

/** Bảng có cột customer_id cần chuyển sang hồ sơ giữ lại khi gộp. */
export const MERGE_TABLES = ['spa_order', 'spa_appointment', 'spa_card', 'spa_prepaid_card', 'spa_photo'] as const;
// ---------- danh mục dùng cho bộ lọc / form ----------

export interface SpaCustomerMeta {
  groups: { id: string; name: string; sort: number }[];
  sources: { id: string; name: string; sort: number }[];
  tags: SpaTag[];
  staff: { id: string; full_name: string; code: string }[];
  revisit_days: number;
}
