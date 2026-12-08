// Lenxy SMP — ảnh minh hoạ sản phẩm & dịch vụ, bản SQLite. Bản Postgres: images-pg.ts (cùng chữ ký).
// Bảng chỉ giữ tên file + thứ tự; file nằm ở data/spa-media (media.ts). Ảnh sort nhỏ nhất là ảnh bìa.
import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { SPA_CATALOG_IMAGE_MAX, type SpaCatalogImage, type SpaCatalogImageKind } from '@aios/shared';
import { audit } from '../audit.js';
import { SpaCatalogError } from './repo.js';

type Db = Database.Database;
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
const OWNER_TABLE: Record<SpaCatalogImageKind, string> = { product: 'spa_product', service: 'spa_service' };
const ENTITY: Record<SpaCatalogImageKind, string> = { product: 'product_image', service: 'service_image' };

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

function ensureOwner(db: Db, kind: SpaCatalogImageKind, ownerId: string): void {
  if (!db.prepare(`SELECT 1 FROM ${OWNER_TABLE[kind]} WHERE id = ?`).get(ownerId)) throw notFound(kind);
}

const rowsOf = (db: Db, kind: SpaCatalogImageKind, ownerId: string): Row[] =>
  db.prepare('SELECT * FROM spa_catalog_image WHERE owner_kind = ? AND owner_id = ? ORDER BY sort, created_at, id').all(kind, ownerId) as Row[];

export function listImages(db: Db, kind: SpaCatalogImageKind, ownerId: string): SpaCatalogImage[] {
  return rowsOf(db, kind, ownerId).map(toImage);
}

export function coverMap(db: Db, kind: SpaCatalogImageKind, ownerIds: string[]): Record<string, SpaCover> {
  // Test/lát cắt chạy riêng có thể chưa có bảng ảnh (migration 076): coi như chưa có ảnh nào.
  if (!ownerIds.length || !db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='spa_catalog_image'").get()) return {};
  const rows = db
    .prepare(
      `SELECT owner_id, file FROM spa_catalog_image
        WHERE owner_kind = ? AND owner_id IN (${ownerIds.map(() => '?').join(',')})
        ORDER BY owner_id, sort, created_at, id`,
    )
    .all(kind, ...ownerIds) as Row[];
  return shapeCovers(rows);
}

export function addImages(
  db: Db,
  kind: SpaCatalogImageKind,
  ownerId: string,
  files: SpaStoredImage[],
  actorId: string,
  ip?: string,
): SpaCatalogImage[] {
  return db.transaction(() => {
    ensureOwner(db, kind, ownerId);
    const have = rowsOf(db, kind, ownerId);
    if (have.length + files.length > SPA_CATALOG_IMAGE_MAX) throw imageLimitError(have.length, files.length);
    let sort = have.reduce((m, r) => Math.max(m, Number(r.sort)), -1) + 1;
    const now = new Date().toISOString();
    const ins = db.prepare(
      `INSERT INTO spa_catalog_image (id, owner_kind, owner_id, file, mime, size_bytes, width, height, sort, created_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const f of files) ins.run(randomUUID(), kind, ownerId, f.file, f.mime, f.size_bytes, f.width, f.height, sort++, now, actorId);
    audit(db, { entity: ENTITY[kind], entityId: ownerId, action: 'add', after: files.map((f) => f.file), actorId, ip });
    return listImages(db, kind, ownerId);
  })();
}

/** Xoá một ảnh; trả tên file để route xoá file trên đĩa sau khi ghi DB xong. */
export function deleteImage(
  db: Db,
  kind: SpaCatalogImageKind,
  ownerId: string,
  imageId: string,
  actorId: string,
  ip?: string,
): { file: string; items: SpaCatalogImage[] } {
  return db.transaction(() => {
    const r = db
      .prepare('SELECT file FROM spa_catalog_image WHERE id = ? AND owner_kind = ? AND owner_id = ?')
      .get(imageId, kind, ownerId) as Row | undefined;
    if (!r) throw new SpaCatalogError('not_found', 'Không tìm thấy ảnh.', 404);
    db.prepare('DELETE FROM spa_catalog_image WHERE id = ?').run(imageId);
    audit(db, { entity: ENTITY[kind], entityId: ownerId, action: 'delete', before: r.file, actorId, ip });
    return { file: String(r.file), items: listImages(db, kind, ownerId) };
  })();
}

export function reorderImages(
  db: Db,
  kind: SpaCatalogImageKind,
  ownerId: string,
  ids: string[],
  actorId: string,
  ip?: string,
): SpaCatalogImage[] {
  return db.transaction(() => {
    ensureOwner(db, kind, ownerId);
    assertSameSet(rowsOf(db, kind, ownerId).map((r) => String(r.id)), ids);
    const up = db.prepare('UPDATE spa_catalog_image SET sort = ? WHERE id = ?');
    ids.forEach((id, i) => up.run(i, id));
    audit(db, { entity: ENTITY[kind], entityId: ownerId, action: 'reorder', after: ids, actorId, ip });
    return listImages(db, kind, ownerId);
  })();
}
