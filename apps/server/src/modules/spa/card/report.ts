// Lenxy SMP — báo cáo tình trạng da đầu theo buổi, phần dùng chung (kiểu, kiểm đầu vào). Truy vấn: report-pg.ts.
//
// Một buổi = một đơn trừ buổi 0đ. Báo cáo gắn vào đơn đó (UNIQUE order_id), nên check-in trừ hai dịch vụ cùng lúc
// vẫn chỉ có một báo cáo. Báo cáo không đụng tới số buổi hay tiền: sửa, thêm/xoá ảnh lúc nào cũng được,
// kể cả khi thẻ đã xong, để KTV bổ sung ảnh soi sau buổi.
import {
  SPA_SESSION_PHOTO_MAX,
  type SpaScalpZone,
  type SpaSessionMetricValue,
  type SpaSessionPhoto,
  type SpaSessionPhotoKind,
  type SpaSessionReport,
} from '@aios/shared';
import { SpaCardError } from './repo.js';
type Row = Record<string, unknown>;

export const sessionMediaUrl = (file: string): string => `/api/spa/session-media/${file}`;

const optNum = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
const optStr = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : String(v));

export function toPhoto(r: Row): SpaSessionPhoto {
  return {
    id: String(r.id),
    report_id: String(r.report_id),
    kind: r.kind as SpaSessionPhotoKind,
    zone: (r.zone ?? null) as SpaScalpZone | null,
    url: sessionMediaUrl(String(r.file)),
    mime: String(r.mime),
    size_bytes: Number(r.size_bytes),
    width: optNum(r.width),
    height: optNum(r.height),
    sort: Number(r.sort),
    created_at: String(r.created_at),
  };
}

/** Ghép hàng báo cáo + điểm + ảnh thành đối tượng trả về. Dùng chung cho hai backend. */
export function shapeReports(reports: Row[], metrics: Row[], photos: Row[]): SpaSessionReport[] {
  const m = new Map<string, SpaSessionMetricValue[]>();
  for (const r of metrics) {
    const id = String(r.report_id);
    const list = m.get(id) ?? [];
    list.push({ zone: r.zone as SpaSessionMetricValue['zone'], metric: r.metric as SpaSessionMetricValue['metric'], score: Number(r.score) });
    m.set(id, list);
  }
  const p = new Map<string, SpaSessionPhoto[]>();
  for (const r of photos) {
    const id = String(r.report_id);
    const list = p.get(id) ?? [];
    list.push(toPhoto(r));
    p.set(id, list);
  }
  return reports.map((r) => ({
    id: String(r.id),
    card_id: String(r.card_id),
    customer_id: String(r.customer_id),
    order_id: String(r.order_id),
    order_code: optStr(r.order_code),
    seq: optNum(r.seq),
    used_at: optStr(r.used_at),
    scan_code: optStr(r.scan_code),
    scan_score: optNum(r.scan_score),
    scan_type: optStr(r.scan_type),
    note: optStr(r.note),
    metrics: m.get(String(r.id)) ?? [],
    photos: p.get(String(r.id)) ?? [],
    created_at: String(r.created_at),
    created_by: optStr(r.created_by),
    updated_at: String(r.updated_at),
  }));
}

export const REPORT_CARD_404 = 'Không tìm thấy thẻ liệu trình.';
export const REPORT_VISIT_404 = 'Buổi này không thuộc thẻ liệu trình đang xem.';
export const REPORT_VISIT_VOIDED = 'Buổi này đã bị huỷ, không ghi báo cáo cho buổi đã huỷ.';

export const photoLimitError = (have: number, adding: number) =>
  new SpaCardError(`Mỗi buổi tối đa ${SPA_SESSION_PHOTO_MAX} ảnh (đang có ${have}, thêm ${adding}). Xoá bớt ảnh trước.`, 400);

/** Ảnh soi phải chọn vùng; ảnh thực tế thì vùng tuỳ ý. */
export function assertPhotoZone(kind: SpaSessionPhotoKind, zone: SpaScalpZone | null): void {
  if (kind === 'soi' && !zone) throw new SpaCardError('Ảnh soi phải chọn vùng (trán, đỉnh đầu, mặt trái hoặc mặt phải).', 400);
}

// ---------------------------------------------------------------------------
/** Nhật ký chỉ cần phần chữ và điểm; ảnh có nhật ký riêng. */
export const strip = (r: SpaSessionReport | undefined) =>
  r && { scan_code: r.scan_code, scan_score: r.scan_score, scan_type: r.scan_type, note: r.note, metrics: r.metrics };
