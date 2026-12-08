// Lenxy SMP — ảnh minh hoạ sản phẩm & dịch vụ, bản Postgres. Cùng chữ ký với images.ts (SQLite).
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { SPA_CATALOG_IMAGE_MAX, type SpaCatalogImage, type SpaCatalogImageKind } from '@aios/shared';
import type { PgImpl } from '../db/bind.js';
import type { SpaExec } from '../db/pg.js';
import { auditPg } from '../db/shared-pg.js';
import { SpaCatalogError } from './repo.js';
import {
  assertSameSet,
  imageLimitError,
  notFound,
  shapeCovers,
  toImage,
  type SpaCover,
  type SpaStoredImage,
} from './images.js';
import type { ImageOps } from './images-store.js';

type Row = Record<string, unknown>;
const ENTITY: Record<SpaCatalogImageKind, string> = { product: 'product_image', service: 'service_image' };

async function ensureOwner(x: SpaExec, kind: SpaCatalogImageKind, ownerId: string): Promise<void> {
  const q =
    kind === 'product'
      ? sql`SELECT 1 AS ok FROM spa_product WHERE id = ${ownerId} FOR UPDATE`
      : sql`SELECT 1 AS ok FROM spa_service WHERE id = ${ownerId} FOR UPDATE`;
  // FOR UPDATE: hai lượt tải ảnh cùng lúc cho một mục xếp hàng, không cùng vượt giới hạn số ảnh.
  if (!(await q.execute(x)).rows.length) throw notFound(kind);
}

async function rowsOf(x: SpaExec, kind: SpaCatalogImageKind, ownerId: string): Promise<Row[]> {
  return (
    await sql<Row>`SELECT * FROM spa_catalog_image WHERE owner_kind = ${kind} AND owner_id = ${ownerId}
                    ORDER BY sort, created_at, id COLLATE "C"`.execute(x)
  ).rows;
}

async function listImages(x: SpaExec, kind: SpaCatalogImageKind, ownerId: string): Promise<SpaCatalogImage[]> {
  return (await rowsOf(x, kind, ownerId)).map(toImage);
}

async function coverMap(x: SpaExec, kind: SpaCatalogImageKind, ownerIds: string[]): Promise<Record<string, SpaCover>> {
  if (!ownerIds.length) return {};
  const rows = (
    await sql<Row>`SELECT owner_id, file FROM spa_catalog_image
                    WHERE owner_kind = ${kind} AND owner_id = ANY(${ownerIds}::text[])
                    ORDER BY owner_id COLLATE "C", sort, created_at, id COLLATE "C"`.execute(x)
  ).rows;
  return shapeCovers(rows);
}

async function addImages(
  x: SpaExec,
  kind: SpaCatalogImageKind,
  ownerId: string,
  files: SpaStoredImage[],
  actorId: string,
  ip?: string,
): Promise<SpaCatalogImage[]> {
  await ensureOwner(x, kind, ownerId);
  const have = await rowsOf(x, kind, ownerId);
  if (have.length + files.length > SPA_CATALOG_IMAGE_MAX) throw imageLimitError(have.length, files.length);
  let sort = have.reduce((m, r) => Math.max(m, Number(r.sort)), -1) + 1;
  for (const f of files) {
    await sql`INSERT INTO spa_catalog_image (id, owner_kind, owner_id, file, mime, size_bytes, width, height, sort, created_by)
              VALUES (${randomUUID()}, ${kind}, ${ownerId}, ${f.file}, ${f.mime}, ${f.size_bytes}, ${f.width}, ${f.height}, ${sort++}, ${actorId})`.execute(x);
  }
  await auditPg(x, { entity: ENTITY[kind], entityId: ownerId, action: 'add', after: files.map((f) => f.file), actorId, ip });
  return listImages(x, kind, ownerId);
}

async function deleteImage(
  x: SpaExec,
  kind: SpaCatalogImageKind,
  ownerId: string,
  imageId: string,
  actorId: string,
  ip?: string,
): Promise<{ file: string; items: SpaCatalogImage[] }> {
  const r = (
    await sql<Row>`DELETE FROM spa_catalog_image WHERE id = ${imageId} AND owner_kind = ${kind} AND owner_id = ${ownerId}
                    RETURNING file`.execute(x)
  ).rows[0];
  if (!r) throw new SpaCatalogError('not_found', 'Không tìm thấy ảnh.', 404);
  await auditPg(x, { entity: ENTITY[kind], entityId: ownerId, action: 'delete', before: r.file, actorId, ip });
  return { file: String(r.file), items: await listImages(x, kind, ownerId) };
}

async function reorderImages(
  x: SpaExec,
  kind: SpaCatalogImageKind,
  ownerId: string,
  ids: string[],
  actorId: string,
  ip?: string,
): Promise<SpaCatalogImage[]> {
  await ensureOwner(x, kind, ownerId);
  assertSameSet((await rowsOf(x, kind, ownerId)).map((r) => String(r.id)), ids);
  for (const [i, id] of ids.entries()) await sql`UPDATE spa_catalog_image SET sort = ${i} WHERE id = ${id}`.execute(x);
  await auditPg(x, { entity: ENTITY[kind], entityId: ownerId, action: 'reorder', after: ids, actorId, ip });
  return listImages(x, kind, ownerId);
}

export const imagesPgImpl: PgImpl<ImageOps> = { listImages, coverMap, addImages, deleteImage, reorderImages };
