// Lenxy SMP — báo cáo tình trạng da đầu theo buổi, bản SQLite. Bản Postgres: report-pg.ts (cùng chữ ký).
//
// Một buổi = một đơn trừ buổi 0đ. Báo cáo gắn vào đơn đó (UNIQUE order_id), nên check-in trừ hai dịch vụ cùng lúc
// vẫn chỉ có một báo cáo. Báo cáo không đụng tới số buổi hay tiền: sửa, thêm/xoá ảnh lúc nào cũng được,
// kể cả khi thẻ đã xong, để KTV bổ sung ảnh soi sau buổi.
import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import {
  SPA_SESSION_PHOTO_MAX,
  type SpaScalpZone,
  type SpaSessionMetricValue,
  type SpaSessionPhoto,
  type SpaSessionPhotoKind,
  type SpaSessionReport,
  type SpaSessionReportInput,
} from '@aios/shared';
import { audit } from '../audit.js';
import { SpaCardError, notFound } from './repo.js';
import type { SpaStoredImage } from '../catalog/images.js';

type Db = Database.Database;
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

const REPORT_SELECT = `
  SELECT r.*, o.code AS order_code,
         (SELECT MIN(u.seq) FROM spa_card_usage u WHERE u.order_id = r.order_id) AS seq,
         (SELECT MIN(u.used_at) FROM spa_card_usage u WHERE u.order_id = r.order_id) AS used_at
    FROM spa_session_report r LEFT JOIN spa_order o ON o.id = r.order_id`;

function loadReports(db: Db, where: string, ...args: unknown[]): SpaSessionReport[] {
  const reports = db.prepare(`${REPORT_SELECT} WHERE ${where} ORDER BY used_at, r.created_at, r.id`).all(...args) as Row[];
  if (!reports.length) return [];
  const ids = reports.map((r) => String(r.id));
  const ph = ids.map(() => '?').join(',');
  const metrics = db.prepare(`SELECT * FROM spa_session_metric WHERE report_id IN (${ph}) ORDER BY report_id, zone, metric`).all(...ids) as Row[];
  const photos = db
    .prepare(`SELECT * FROM spa_session_photo WHERE report_id IN (${ph}) ORDER BY report_id, kind, zone, sort, created_at, id`)
    .all(...ids) as Row[];
  return shapeReports(reports, metrics, photos);
}

function ensureCard(db: Db, cardId: string): { customer_id: string } {
  const c = db.prepare('SELECT customer_id FROM spa_card WHERE id = ?').get(cardId) as Row | undefined;
  if (!c) throw notFound(REPORT_CARD_404);
  return { customer_id: String(c.customer_id) };
}

/** Đơn phải là một lần trừ buổi của chính thẻ này và còn ít nhất một dòng chưa huỷ. */
function ensureVisit(db: Db, cardId: string, orderId: string): void {
  const r = db
    .prepare(
      `SELECT COUNT(*) AS n, SUM(CASE WHEN u.voided_at IS NULL THEN 1 ELSE 0 END) AS live
         FROM spa_card_usage u JOIN spa_card_item i ON i.id = u.card_item_id
        WHERE i.card_id = ? AND u.order_id = ?`,
    )
    .get(cardId, orderId) as Row;
  if (!Number(r.n)) throw notFound(REPORT_VISIT_404);
  if (!Number(r.live)) throw new SpaCardError(REPORT_VISIT_VOIDED, 409, 'conflict');
}

/** Báo cáo của buổi; chưa có thì tạo rỗng. Trả id. */
function ensureReport(db: Db, cardId: string, orderId: string, actorId: string): string {
  const cur = db.prepare('SELECT id, card_id FROM spa_session_report WHERE order_id = ?').get(orderId) as Row | undefined;
  if (cur) {
    if (String(cur.card_id) !== cardId) throw notFound(REPORT_VISIT_404);
    return String(cur.id);
  }
  const { customer_id } = ensureCard(db, cardId);
  ensureVisit(db, cardId, orderId);
  const id = randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO spa_session_report (id, card_id, customer_id, order_id, created_at, created_by, updated_at, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, cardId, customer_id, orderId, now, actorId, now, actorId);
  return id;
}

export function listReports(db: Db, cardId: string): SpaSessionReport[] {
  ensureCard(db, cardId);
  return loadReports(db, 'r.card_id = ?', cardId);
}

export function saveReport(db: Db, cardId: string, orderId: string, input: SpaSessionReportInput, actorId: string, ip?: string): SpaSessionReport {
  return db.transaction(() => {
    ensureCard(db, cardId);
    const existed = !!db.prepare('SELECT 1 FROM spa_session_report WHERE order_id = ?').get(orderId);
    const id = ensureReport(db, cardId, orderId, actorId);
    const before = existed ? loadReports(db, 'r.id = ?', id)[0] : undefined;
    db.prepare(
      `UPDATE spa_session_report SET scan_code = ?, scan_score = ?, scan_type = ?, note = ?, updated_at = ?, updated_by = ? WHERE id = ?`,
    ).run(optStr(input.scan_code), input.scan_score ?? null, optStr(input.scan_type), optStr(input.note), new Date().toISOString(), actorId, id);
    db.prepare('DELETE FROM spa_session_metric WHERE report_id = ?').run(id);
    const ins = db.prepare('INSERT INTO spa_session_metric (report_id, zone, metric, score) VALUES (?, ?, ?, ?)');
    for (const m of input.metrics) ins.run(id, m.zone, m.metric, m.score);
    const after = loadReports(db, 'r.id = ?', id)[0]!;
    audit(db, {
      entity: 'spa_session_report',
      entityId: id,
      action: existed ? 'update' : 'create',
      before: strip(before),
      after: strip(after),
      actorId,
      ip,
    });
    return after;
  })();
}

/** Nhật ký chỉ cần phần chữ và điểm; ảnh có nhật ký riêng. */
export const strip = (r: SpaSessionReport | undefined) =>
  r && { scan_code: r.scan_code, scan_score: r.scan_score, scan_type: r.scan_type, note: r.note, metrics: r.metrics };

export function addReportPhotos(
  db: Db,
  cardId: string,
  orderId: string,
  kind: SpaSessionPhotoKind,
  zone: SpaScalpZone | null,
  files: SpaStoredImage[],
  actorId: string,
  ip?: string,
): SpaSessionReport {
  assertPhotoZone(kind, zone);
  return db.transaction(() => {
    const id = ensureReport(db, cardId, orderId, actorId);
    const have = db.prepare('SELECT COUNT(*) AS n, MAX(sort) AS s FROM spa_session_photo WHERE report_id = ?').get(id) as Row;
    if (Number(have.n) + files.length > SPA_SESSION_PHOTO_MAX) throw photoLimitError(Number(have.n), files.length);
    let sort = have.s === null || have.s === undefined ? 0 : Number(have.s) + 1;
    const now = new Date().toISOString();
    const ins = db.prepare(
      `INSERT INTO spa_session_photo (id, report_id, kind, zone, file, mime, size_bytes, width, height, sort, created_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const f of files) ins.run(randomUUID(), id, kind, zone, f.file, f.mime, f.size_bytes, f.width, f.height, sort++, now, actorId);
    db.prepare('UPDATE spa_session_report SET updated_at = ?, updated_by = ? WHERE id = ?').run(now, actorId, id);
    audit(db, { entity: 'spa_session_photo', entityId: id, action: 'add', after: { kind, zone, files: files.map((f) => f.file) }, actorId, ip });
    return loadReports(db, 'r.id = ?', id)[0]!;
  })();
}

/** Xoá một ảnh; trả tên file để route xoá file trên đĩa sau khi ghi DB xong. */
export function deleteReportPhoto(
  db: Db,
  cardId: string,
  photoId: string,
  actorId: string,
  ip?: string,
): { file: string; report: SpaSessionReport } {
  return db.transaction(() => {
    const r = db
      .prepare(
        `SELECT p.file, p.kind, p.zone, p.report_id FROM spa_session_photo p JOIN spa_session_report r ON r.id = p.report_id
          WHERE p.id = ? AND r.card_id = ?`,
      )
      .get(photoId, cardId) as Row | undefined;
    if (!r) throw notFound('Không tìm thấy ảnh.');
    db.prepare('DELETE FROM spa_session_photo WHERE id = ?').run(photoId);
    const now = new Date().toISOString();
    db.prepare('UPDATE spa_session_report SET updated_at = ?, updated_by = ? WHERE id = ?').run(now, actorId, r.report_id);
    audit(db, { entity: 'spa_session_photo', entityId: String(r.report_id), action: 'delete', before: { kind: r.kind, zone: r.zone, file: r.file }, actorId, ip });
    return { file: String(r.file), report: loadReports(db, 'r.id = ?', String(r.report_id))[0]! };
  })();
}
