// Lenxy SMP — ảnh minh hoạ sản phẩm & dịch vụ, phần dùng chung (kiểu, kiểm đầu vào). Truy vấn: images-pg.ts.
// Bảng chỉ giữ tên file + thứ tự; file nằm ở data/spa-media (media.ts). Ảnh sort nhỏ nhất là ảnh bìa.
import { SPA_CATALOG_IMAGE_MAX, type SpaCatalogImage, type SpaCatalogImageKind } from '@aios/shared';
import { SpaCatalogError } from './repo.js';
type Row = Record<string, unknown>;

/** Một file đã lưu xuống đĩa, chờ ghi vào bảng. */
export interface SpaStoredImage {
  file: string;
  mime: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
}

export interface SpaCover {
  url: string;
  count: number;
}

export const mediaUrl = (file: string): string => `/api/spa/media/${file}`;

export function toImage(r: Row): SpaCatalogImage {
  return {
    id: String(r.id),
    owner_kind: r.owner_kind as SpaCatalogImageKind,
    owner_id: String(r.owner_id),
    url: mediaUrl(String(r.file)),
    mime: String(r.mime),
    size_bytes: Number(r.size_bytes),
    width: r.width === null || r.width === undefined ? null : Number(r.width),
    height: r.height === null || r.height === undefined ? null : Number(r.height),
    sort: Number(r.sort),
    created_at: String(r.created_at),
  };
}

/** Gộp số đếm + ảnh đầu của từng mục thành map cho route gắn vào danh sách. */
export function shapeCovers(rows: Row[]): Record<string, SpaCover> {
  const out: Record<string, SpaCover> = {};
  for (const r of rows) {
    const id = String(r.owner_id);
    const cur = out[id];
    if (cur) cur.count++;
    else out[id] = { url: mediaUrl(String(r.file)), count: 1 };
  }
  return out;
}

export const imageLimitError = (have: number, adding: number) =>
  new SpaCatalogError(
    'invalid',
    `Mỗi mục tối đa ${SPA_CATALOG_IMAGE_MAX} ảnh (đang có ${have}, thêm ${adding}). Xoá bớt ảnh cũ trước.`,
    400,
  );

export const notFound = (kind: SpaCatalogImageKind) =>
  new SpaCatalogError('not_found', kind === 'product' ? 'Không tìm thấy sản phẩm.' : 'Không tìm thấy dịch vụ.', 404);

/** Thứ tự mới phải đúng tập ảnh hiện có, không thiếu không thừa. */
export function assertSameSet(current: string[], ids: string[]): void {
  const a = [...current].sort().join('|');
  const b = [...new Set(ids)].sort().join('|');
  if (a !== b || ids.length !== current.length)
    throw new SpaCatalogError('invalid', 'Danh sách ảnh đã đổi, tải lại rồi sắp xếp lại.', 409);
}
