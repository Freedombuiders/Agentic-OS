// Lenxy SMP — báo cáo tình trạng da đầu theo buổi, bản Postgres. Cùng chữ ký với report.ts (SQLite).
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import {
  SPA_SESSION_PHOTO_MAX,
  type SpaScalpZone,
  type SpaSessionPhotoKind,
  type SpaSessionReport,
  type SpaSessionReportInput,
} from '@aios/shared';
import type { PgImpl } from '../db/bind.js';
import type { SpaExec } from '../db/pg.js';
import { auditPg } from '../db/shared-pg.js';
import { SpaCardError, notFound } from './repo.js';
import {
  REPORT_CARD_404,
  REPORT_VISIT_404,
  REPORT_VISIT_VOIDED,
  assertPhotoZone,
  photoLimitError,
  shapeReports,
  strip,
} from './report.js';
import type { ReportOps } from './report-store.js';
import type { SpaStoredImage } from '../catalog/images.js';

type Row = Record<string, unknown>;
const optStr = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : String(v));

async function loadReports(x: SpaExec, by: { cardId?: string; id?: string }): Promise<SpaSessionReport[]> {
  const where = by.id ? sql`r.id = ${by.id}` : sql`r.card_id = ${by.cardId!}`;
  const reports = (
    await sql<Row>`SELECT r.*, o.code AS order_code,
                          (SELECT MIN(u.seq) FROM spa_card_usage u WHERE u.order_id = r.order_id) AS seq,
                          (SELECT MIN(u.used_at) FROM spa_card_usage u WHERE u.order_id = r.order_id) AS used_at
                     FROM spa_session_report r LEFT JOIN spa_order o ON o.id = r.order_id
                    WHERE ${where}
                    ORDER BY used_at, r.created_at, r.id COLLATE "C"`.execute(x)
  ).rows;
  if (!reports.length) return [];
  const ids = reports.map((r) => String(r.id));
  const metrics = (
    await sql<Row>`SELECT * FROM spa_session_metric WHERE report_id = ANY(${ids}::text[])
                    ORDER BY report_id COLLATE "C", zone COLLATE "C", metric COLLATE "C"`.execute(x)
  ).rows;
  const photos = (
    await sql<Row>`SELECT * FROM spa_session_photo WHERE report_id = ANY(${ids}::text[])
                    ORDER BY report_id COLLATE "C", kind COLLATE "C", zone COLLATE "C", sort, created_at, id COLLATE "C"`.execute(x)
  ).rows;
  return shapeReports(reports, metrics, photos);
}

async function ensureCard(x: SpaExec, cardId: string): Promise<{ customer_id: string }> {
  const c = (await sql<Row>`SELECT customer_id FROM spa_card WHERE id = ${cardId}`.execute(x)).rows[0];
  if (!c) throw notFound(REPORT_CARD_404);
  return { customer_id: String(c.customer_id) };
}

async function ensureVisit(x: SpaExec, cardId: string, orderId: string): Promise<void> {
  const r = (
    await sql<Row>`SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE u.voided_at IS NULL) AS live
                     FROM spa_card_usage u JOIN spa_card_item i ON i.id = u.card_item_id
                    WHERE i.card_id = ${cardId} AND u.order_id = ${orderId}`.execute(x)
  ).rows[0]!;
  if (!Number(r.n)) throw notFound(REPORT_VISIT_404);
  if (!Number(r.live)) throw new SpaCardError(REPORT_VISIT_VOIDED, 409, 'conflict');
}

/**
 * Báo cáo của buổi; chưa có thì tạo rỗng. Hai người cùng tạo một lúc: ON CONFLICT để người sau dùng lại
 * báo cáo của người trước (cùng order_id), không ném lỗi trùng.
 */
async function ensureReport(x: SpaExec, cardId: string, orderId: string, actorId: string): Promise<{ id: string; existed: boolean }> {
  const cur = (await sql<Row>`SELECT id, card_id FROM spa_session_report WHERE order_id = ${orderId} FOR UPDATE`.execute(x)).rows[0];
  if (cur) {
    if (String(cur.card_id) !== cardId) throw notFound(REPORT_VISIT_404);
    return { id: String(cur.id), existed: true };
  }
  const { customer_id } = await ensureCard(x, cardId);
  await ensureVisit(x, cardId, orderId);
  await sql`INSERT INTO spa_session_report (id, card_id, customer_id, order_id, created_by, updated_by)
            VALUES (${randomUUID()}, ${cardId}, ${customer_id}, ${orderId}, ${actorId}, ${actorId})
            ON CONFLICT (order_id) DO NOTHING`.execute(x);
  const row = (await sql<Row>`SELECT id, card_id FROM spa_session_report WHERE order_id = ${orderId} FOR UPDATE`.execute(x)).rows[0]!;
  if (String(row.card_id) !== cardId) throw notFound(REPORT_VISIT_404);
  return { id: String(row.id), existed: false };
}

async function listReports(x: SpaExec, cardId: string): Promise<SpaSessionReport[]> {
  await ensureCard(x, cardId);
  return loadReports(x, { cardId });
}

async function saveReport(
  x: SpaExec,
  cardId: string,
  orderId: string,
  input: SpaSessionReportInput,
  actorId: string,
  ip?: string,
): Promise<SpaSessionReport> {
  await ensureCard(x, cardId);
  const { id, existed } = await ensureReport(x, cardId, orderId, actorId);
  const before = existed ? (await loadReports(x, { id }))[0] : undefined;
  await sql`UPDATE spa_session_report
               SET scan_code = ${optStr(input.scan_code)}, scan_score = ${input.scan_score ?? null},
                   scan_type = ${optStr(input.scan_type)}, note = ${optStr(input.note)},
                   updated_at = now(), updated_by = ${actorId}
             WHERE id = ${id}`.execute(x);
  await sql`DELETE FROM spa_session_metric WHERE report_id = ${id}`.execute(x);
  for (const m of input.metrics) {
    await sql`INSERT INTO spa_session_metric (report_id, zone, metric, score) VALUES (${id}, ${m.zone}, ${m.metric}, ${m.score})`.execute(x);
  }
  const after = (await loadReports(x, { id }))[0]!;
  await auditPg(x, {
    entity: 'spa_session_report',
    entityId: id,
    action: existed ? 'update' : 'create',
    before: strip(before),
    after: strip(after),
    actorId,
    ip,
  });
  return after;
}

async function addReportPhotos(
  x: SpaExec,
  cardId: string,
  orderId: string,
  kind: SpaSessionPhotoKind,
  zone: SpaScalpZone | null,
  files: SpaStoredImage[],
  actorId: string,
  ip?: string,
): Promise<SpaSessionReport> {
  assertPhotoZone(kind, zone);
  // ensureReport khoá hàng báo cáo (FOR UPDATE): hai lượt tải cùng lúc xếp hàng, không cùng vượt giới hạn ảnh.
  const { id } = await ensureReport(x, cardId, orderId, actorId);
  const have = (await sql<Row>`SELECT COUNT(*) AS n, MAX(sort) AS s FROM spa_session_photo WHERE report_id = ${id}`.execute(x)).rows[0]!;
  if (Number(have.n) + files.length > SPA_SESSION_PHOTO_MAX) throw photoLimitError(Number(have.n), files.length);
  let sort = have.s === null || have.s === undefined ? 0 : Number(have.s) + 1;
  for (const f of files) {
    await sql`INSERT INTO spa_session_photo (id, report_id, kind, zone, file, mime, size_bytes, width, height, sort, created_by)
              VALUES (${randomUUID()}, ${id}, ${kind}, ${zone}, ${f.file}, ${f.mime}, ${f.size_bytes}, ${f.width}, ${f.height}, ${sort++}, ${actorId})`.execute(x);
  }
  await sql`UPDATE spa_session_report SET updated_at = now(), updated_by = ${actorId} WHERE id = ${id}`.execute(x);
  await auditPg(x, { entity: 'spa_session_photo', entityId: id, action: 'add', after: { kind, zone, files: files.map((f) => f.file) }, actorId, ip });
  return (await loadReports(x, { id }))[0]!;
}

async function deleteReportPhoto(
  x: SpaExec,
  cardId: string,
  photoId: string,
  actorId: string,
  ip?: string,
): Promise<{ file: string; report: SpaSessionReport }> {
  const r = (
    await sql<Row>`DELETE FROM spa_session_photo p USING spa_session_report r
                    WHERE p.id = ${photoId} AND r.id = p.report_id AND r.card_id = ${cardId}
                    RETURNING p.file, p.kind, p.zone, p.report_id`.execute(x)
  ).rows[0];
  if (!r) throw notFound('Không tìm thấy ảnh.');
  const reportId = String(r.report_id);
  await sql`UPDATE spa_session_report SET updated_at = now(), updated_by = ${actorId} WHERE id = ${reportId}`.execute(x);
  await auditPg(x, { entity: 'spa_session_photo', entityId: reportId, action: 'delete', before: { kind: r.kind, zone: r.zone, file: r.file }, actorId, ip });
  return { file: String(r.file), report: (await loadReports(x, { id: reportId }))[0]! };
}

export const reportPgImpl: PgImpl<ReportOps> = { listReports, saveReport, addReportPhotos, deleteReportPhoto };
