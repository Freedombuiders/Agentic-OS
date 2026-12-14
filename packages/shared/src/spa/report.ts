// Lenxy SMP — báo cáo tình trạng da đầu theo từng buổi điều trị.
// Một buổi (một lần khách tới, một đơn trừ buổi 0đ) có tối đa một báo cáo: ảnh thực tế, ảnh soi 4 vùng
// và 5 chỉ số cho mỗi vùng, theo đúng cách máy soi da đầu của phòng khám chấm điểm.
// Bảng: spa_session_report, spa_session_metric, spa_session_photo (migrations/077_spa_session_report.sql).
import { z } from 'zod';

/** 4 vùng soi. Thứ tự này là thứ tự hiện trên màn. */
export const SPA_SCALP_ZONES = ['tran', 'dinh', 'trai', 'phai'] as const;
export const SpaScalpZone = z.enum(SPA_SCALP_ZONES);
export type SpaScalpZone = z.infer<typeof SpaScalpZone>;

/** 5 chỉ số, cùng tên với 5 tab trên báo cáo của máy soi. */
export const SPA_SCALP_METRICS = ['ba_nhon', 'nhay_cam', 'sac_to', 'rung_toc', 'lao_hoa'] as const;
export const SpaScalpMetric = z.enum(SPA_SCALP_METRICS);
export type SpaScalpMetric = z.infer<typeof SpaScalpMetric>;

/** Điểm 0–100, càng cao càng tốt (máy soi chấm như vậy: 90 = A). */
export const SpaScalpScore = z.number().int('Điểm phải là số nguyên.').min(0, 'Điểm từ 0 đến 100.').max(100, 'Điểm từ 0 đến 100.');

export type SpaScalpGrade = 'A' | 'B' | 'C' | 'D';

/**
 * Xếp hạng từ điểm. Ngưỡng suy ra từ báo cáo máy soi (A 84–90, B 65–76, C 53–58, D 40);
 * máy không công bố ngưỡng nên nếu thấy lệch so với máy thì sửa ở đây.
 */
export function spaScalpGrade(score: number): SpaScalpGrade {
  if (score >= 80) return 'A';
  if (score >= 60) return 'B';
  if (score >= 50) return 'C';
  return 'D';
}

export const SpaSessionMetricValue = z.object({
  zone: SpaScalpZone,
  metric: SpaScalpMetric,
  score: SpaScalpScore,
});
export type SpaSessionMetricValue = z.infer<typeof SpaSessionMetricValue>;

/** thuc_te = ảnh chụp bằng máy ảnh/điện thoại; soi = ảnh soi của máy soi, phải gắn với một vùng. */
export const SpaSessionPhotoKind = z.enum(['thuc_te', 'soi']);
export type SpaSessionPhotoKind = z.infer<typeof SpaSessionPhotoKind>;

export const SpaSessionPhoto = z.object({
  id: z.string(),
  report_id: z.string(),
  kind: SpaSessionPhotoKind,
  zone: SpaScalpZone.nullable(),
  /** Đọc qua /api/spa/session-media (cần quyền xem thẻ). */
  url: z.string(),
  mime: z.string(),
  size_bytes: z.number().int(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  sort: z.number().int(),
  created_at: z.string(),
});
export type SpaSessionPhoto = z.infer<typeof SpaSessionPhoto>;

export const SpaSessionReport = z.object({
  id: z.string(),
  card_id: z.string(),
  customer_id: z.string(),
  /** Đơn trừ buổi 0đ của lần tới đó; nhiều dịch vụ trừ cùng lần thì chung một đơn, chung một báo cáo. */
  order_id: z.string(),
  order_code: z.string().nullable().optional(),
  /** Buổi thứ mấy (seq nhỏ nhất trong các dòng trừ buổi của đơn). */
  seq: z.number().int().nullable().optional(),
  used_at: z.string().nullable().optional(),
  /** Mã báo cáo trên web máy soi (vd 115831497461955) để mở lại bản gốc. */
  scan_code: z.string().nullable(),
  /** Điểm tổng hợp máy soi chấm. */
  scan_score: SpaScalpScore.nullable(),
  /** Kiểu da đầu máy soi kết luận (vd DIBL-H). */
  scan_type: z.string().nullable(),
  note: z.string().nullable(),
  metrics: z.array(SpaSessionMetricValue),
  photos: z.array(SpaSessionPhoto),
  created_at: z.string(),
  created_by: z.string().nullable(),
  updated_at: z.string(),
});
export type SpaSessionReport = z.infer<typeof SpaSessionReport>;

/** PUT /cards/:id/visits/:orderId/report — ghi đè phần chữ và điểm; ảnh tải riêng. */
export const SpaSessionReportInput = z.object({
  scan_code: z.string().trim().max(64).nullish(),
  scan_score: SpaScalpScore.nullish(),
  scan_type: z.string().trim().max(32).nullish(),
  note: z.string().max(4000).nullish(),
  /** Đủ bộ điểm đang có; ô bỏ trống thì không gửi. Trùng (vùng, chỉ số) là lỗi. */
  metrics: z
    .array(SpaSessionMetricValue)
    .max(SPA_SCALP_ZONES.length * SPA_SCALP_METRICS.length)
    .refine((m) => new Set(m.map((x) => `${x.zone}:${x.metric}`)).size === m.length, 'Một vùng có một chỉ số bị nhập hai lần.'),
});
export type SpaSessionReportInput = z.infer<typeof SpaSessionReportInput>;

/** Tối đa ảnh một báo cáo và dung lượng một ảnh (byte). */
export const SPA_SESSION_PHOTO_MAX = 40;
export const SPA_SESSION_PHOTO_BYTES = 12 * 1024 * 1024;
