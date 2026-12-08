// Lenxy SMP — kho truy vấn cho thẻ liệu trình, gói liệu trình và ví trả trước.
// Nguyên tắc của lát cắt này: buổi trong thẻ là TIỀN KHÁCH ĐÃ TRẢ nhưng chưa nhận dịch vụ.
// Vì vậy: không xoá cứng bản ghi nào, mọi thao tác chạm số buổi đều nằm trong một transaction
// và đều ghi audit; trừ buổi sai là tranh chấp với khách, không phải lỗi hiển thị.
import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import type {
  SpaCard,
  SpaCardDetail,
  SpaCardItem,
  SpaCardList,
  SpaCardListQuery,
  SpaCardUnusedValue,
  SpaCardUsage,
  SpaCardUseInput,
  SpaCardUseResult,
  SpaPackage,
  SpaPackageInput,
  SpaPackagePatch,
  SpaPrepaidCard,
  SpaPrepaidCardInput,
  SpaPrepaidTxn,
  SpaPrepaidValue,
  SpaPrepaidValueInput,
} from '@aios/shared';
import { audit } from '../audit.js';
import { cardCode, nextCode, orderCode, pad } from '../ids.js';
import { consumeForService } from '../stock/repo.js';

type Db = Database.Database;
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
const uid = (): string => randomUUID();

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

function tableExists(db: Db, name: string): boolean {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?").get(name);
}

/**
 * Nhân viên thực hiện thao tác. Chỉ nhận id do middleware xác thực dựng ra;
 * đầu tiên khi AIOS chưa gắn middleware auth cho /api/spa — mọi bản ghi vẫn phải có người chịu trách nhiệm.
 */
export function resolveActor(db: Db, hinted?: string | null): string {
  const h = strOrNull(hinted);
  if (!h) throw new SpaCardError('Chưa xác định được nhân viên thực hiện.', 401);
  if (!db.prepare("SELECT 1 FROM spa_staff WHERE id = ? AND status = 'active'").get(h)) {
    throw new SpaCardError('Nhân viên thực hiện không tồn tại hoặc đã ngừng hoạt động.', 401);
  }
  return h;
}

// ---------------------------------------------------------------------------
// Gói liệu trình
// ---------------------------------------------------------------------------

const PACKAGE_COLS = `p.id, p.code, p.name, p.scope, p.face_value, p.discount, p.sale_price,
  p.validity_days, p.unlimited, p.session_gap_days, p.finish_within_days, p.note, p.status, p.created_at`;

function packageServices(db: Db, packageId: string) {
  return db
    .prepare(
      `SELECT ps.package_id, ps.service_id, ps.sessions, ps.unit_price, s.name AS service_name
       FROM spa_package_service ps
       LEFT JOIN spa_service s ON s.id = ps.service_id
       WHERE ps.package_id = ?
       ORDER BY s.name`,
    )
    .all(packageId) as SpaPackage['services'];
}
function packageProducts(db: Db, packageId: string) {
  return db
    .prepare(
      `SELECT pp.package_id, pp.product_id, pp.qty, pp.unit_price, pr.name AS product_name
       FROM spa_package_product pp
       LEFT JOIN spa_product pr ON pr.id = pp.product_id
       WHERE pp.package_id = ?
       ORDER BY pr.name`,
    )
    .all(packageId) as SpaPackage['products'];
}

export function getPackage(db: Db, id: string): SpaPackage {
  const row = db.prepare(`SELECT ${PACKAGE_COLS} FROM spa_package p WHERE p.id = ?`).get(id) as Row | undefined;
  if (!row) throw notFound('Không tìm thấy gói liệu trình.');
  const services = packageServices(db, id) ?? [];
  return {
    ...(row as unknown as SpaPackage),
    total_sessions: services.reduce((s, x) => s + x.sessions, 0),
    services,
    products: packageProducts(db, id) ?? [],
  };
}

export function listPackages(db: Db, q: { q?: string; status?: string } = {}): { items: SpaPackage[]; total: number } {
  const where: string[] = [];
  const args: unknown[] = [];
  if (q.status) {
    where.push('p.status = ?');
    args.push(q.status);
  }
  if (q.q) {
    where.push('(p.name LIKE ? OR p.code LIKE ?)');
    args.push(`%${q.q}%`, `%${q.q}%`);
  }
  const rows = db
    .prepare(
      `SELECT ${PACKAGE_COLS},
              (SELECT COALESCE(SUM(ps.sessions), 0) FROM spa_package_service ps WHERE ps.package_id = p.id) AS total_sessions
       FROM spa_package p
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY p.status, p.name`,
    )
    .all(...args) as unknown as SpaPackage[];
  return { items: rows, total: rows.length };
}

export function createPackage(db: Db, input: SpaPackageInput, actorId: string): SpaPackage {
  const id = uid();
  const unlimited = input.unlimited ? 1 : 0;
  const run = db.transaction(() => {
    const code = strOrNull(input.code) ?? nextCode(db, 'package', (n) => `GOI-${pad(n, 4)}`);
    db.prepare(
      `INSERT INTO spa_package (id, code, name, scope, face_value, discount, sale_price, validity_days,
         unlimited, session_gap_days, finish_within_days, note, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      code,
      input.name.trim(),
      input.scope ?? null,
      int(input.face_value),
      int(input.discount ?? 0),
      int(input.sale_price),
      input.validity_days ?? null,
      unlimited,
      input.session_gap_days ?? null,
      input.finish_within_days ?? null,
      strOrNull(input.note),
      input.status ?? 'active',
    );
    writePackageChildren(db, id, input, unlimited === 1);
    audit(db, { entity: 'spa_package', entityId: id, action: 'create', after: { ...input, code }, actorId });
  });
  run();
  return getPackage(db, id);
}

/** Ghi lại danh sách dịch vụ/sản phẩm của gói. Gói unlimited luôn có sessions = 0. */
function writePackageChildren(db: Db, packageId: string, input: SpaPackageInput | SpaPackagePatch, unlimited: boolean): void {
  if (input.services) {
    db.prepare('DELETE FROM spa_package_service WHERE package_id = ?').run(packageId);
    const ins = db.prepare(
      'INSERT INTO spa_package_service (package_id, service_id, sessions, unit_price) VALUES (?, ?, ?, ?)',
    );
    for (const s of input.services) ins.run(packageId, s.service_id, unlimited ? 0 : int(s.sessions), int(s.unit_price));
  }
  if (input.products) {
    db.prepare('DELETE FROM spa_package_product WHERE package_id = ?').run(packageId);
    const ins = db.prepare(
      'INSERT INTO spa_package_product (package_id, product_id, qty, unit_price) VALUES (?, ?, ?, ?)',
    );
    for (const p of input.products) ins.run(packageId, p.product_id, int(p.qty), int(p.unit_price));
  }
}

export const PACKAGE_FIELDS: Array<keyof SpaPackagePatch> = [
  'name', 'code', 'scope', 'face_value', 'discount', 'sale_price', 'validity_days',
  'session_gap_days', 'finish_within_days', 'note', 'status',
];

export function updatePackage(db: Db, id: string, patch: SpaPackagePatch, actorId: string): SpaPackage {
  const before = getPackage(db, id);
  const run = db.transaction(() => {
    const sets: string[] = [];
    const args: unknown[] = [];
    for (const f of PACKAGE_FIELDS) {
      if (!(f in patch) || patch[f] === undefined) continue;
      sets.push(`${f} = ?`);
      const v = patch[f];
      args.push(typeof v === 'string' ? (f === 'note' || f === 'scope' ? strOrNull(v) : v.trim()) : (v ?? null));
    }
    if ('unlimited' in patch && patch.unlimited !== undefined) {
      sets.push('unlimited = ?');
      args.push(patch.unlimited ? 1 : 0);
    }
    if (sets.length) db.prepare(`UPDATE spa_package SET ${sets.join(', ')} WHERE id = ?`).run(...args, id);
    const unlimited = patch.unlimited !== undefined ? !!patch.unlimited : before.unlimited === 1;
    writePackageChildren(db, id, patch, unlimited);
    audit(db, { entity: 'spa_package', entityId: id, action: 'update', before, after: patch, actorId });
  });
  run();
  return getPackage(db, id);
}

// ---------------------------------------------------------------------------
// Phát hành thẻ từ đơn hàng
// ---------------------------------------------------------------------------

/**
 * Phát hành thẻ liệu trình cho mọi dòng `kind = 'goi_lieu_trinh'` của một đơn.
 * Lát cắt đơn hàng gọi hàm này khi đơn rời trạng thái `nhap`.
 * Gọi lại nhiều lần không sinh thẻ trùng: mỗi dòng gói chỉ sinh đúng một thẻ.
 * Trả về danh sách thẻ vừa phát hành (rỗng nếu đơn không bán gói nào).
 */
export function issueCardsForOrder(db: Db, orderId: string, actorId: string): SpaCard[] {
  const order = db.prepare('SELECT * FROM spa_order WHERE id = ?').get(orderId) as Row | undefined;
  if (!order) throw notFound('Không tìm thấy đơn hàng để phát hành thẻ.');
  if (order.status === 'nhap') throw conflict('Đơn còn là nháp, chưa phát hành thẻ được.');
  if (order.status === 'huy') throw conflict('Đơn đã huỷ, không phát hành thẻ.');
  const lines = db
    .prepare(
      `SELECT id, package_id, name_snapshot, amount FROM spa_order_line
       WHERE order_id = ? AND kind = 'goi_lieu_trinh' AND package_id IS NOT NULL
       ORDER BY rowid`,
    )
    .all(orderId) as Array<{ id: string; package_id: string; name_snapshot: string; amount: number }>;
  if (lines.length === 0) return [];
  // Chỉ chặn khách lẻ khi đơn thật sự có dòng gói: đơn khách lẻ mua sản phẩm/dịch vụ là bình thường.
  const customerId = strOrNull(order.customer_id);
  if (!customerId) throw conflict('Đơn bán gói liệu trình phải gắn khách hàng, không bán cho khách lẻ.');

  const issuedIds: string[] = [];
  const run = db.transaction(() => {
    // Đếm số thẻ đã phát hành theo từng gói để gọi lại hàm không sinh thẻ trùng.
    const already = new Map<string, number>();
    for (const r of db
      .prepare('SELECT package_id, COUNT(*) AS n FROM spa_card WHERE order_id = ? GROUP BY package_id')
      .all(orderId) as Array<{ package_id: string; n: number }>) {
      already.set(r.package_id, r.n);
    }
    const seen = new Map<string, number>();

    for (const line of lines) {
      const idx = seen.get(line.package_id) ?? 0;
      seen.set(line.package_id, idx + 1);
      if (idx < (already.get(line.package_id) ?? 0)) continue; // dòng này đã có thẻ

      const pkg = db.prepare('SELECT * FROM spa_package WHERE id = ?').get(line.package_id) as Row | undefined;
      if (!pkg) throw notFound(`Không tìm thấy gói liệu trình của dòng đơn "${line.name_snapshot}".`);

      const issuedAt = strOrNull(order.ordered_at) ?? strOrNull(order.created_at) ?? nowIso();
      const validity = pkg.validity_days === null || pkg.validity_days === undefined ? null : int(pkg.validity_days);
      const expiresAt = validity && validity > 0 ? addDays(issuedAt, validity) : null;
      const cardId = uid();
      const code = nextCode(db, 'card', cardCode);
      db.prepare(
        `INSERT INTO spa_card (id, code, customer_id, package_id, order_id, value, paid, expires_at, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
      ).run(
        cardId,
        code,
        customerId,
        line.package_id,
        orderId,
        int(line.amount),
        // Thẻ chỉ coi là đã thu đủ khi đơn đã thanh toán; đơn ghi nợ để paid = 0 cho khỏi lệch công nợ.
        order.status === 'da_thanh_toan' ? int(line.amount) : 0,
        expiresAt,
        issuedAt,
      );

      const unlimited = int(pkg.unlimited) === 1;
      const svcs = db
        .prepare('SELECT service_id, sessions FROM spa_package_service WHERE package_id = ?')
        .all(line.package_id) as Array<{ service_id: string; sessions: number }>;
      const insItem = db.prepare(
        'INSERT INTO spa_card_item (id, card_id, service_id, total, used) VALUES (?, ?, ?, ?, 0)',
      );
      for (const s of svcs) insItem.run(uid(), cardId, s.service_id, unlimited ? 0 : int(s.sessions));

      audit(db, {
        entity: 'spa_card',
        entityId: cardId,
        action: 'issue',
        after: { code, order_id: orderId, package_id: line.package_id, value: int(line.amount), items: svcs.length, unlimited },
        actorId,
      });
      issuedIds.push(cardId);
    }
  });
  run();
  return issuedIds.map((id) => getCard(db, id));
}

// ---------------------------------------------------------------------------
// Đọc thẻ
// ---------------------------------------------------------------------------

const CARD_SELECT = `
  SELECT c.id, c.code, c.customer_id, c.package_id, c.order_id, c.value, c.paid, c.expires_at,
         c.status, c.note, c.created_at,
         cu.full_name AS customer_name, cu.phone AS customer_phone,
         p.name AS package_name, p.unlimited AS unlimited,
         p.session_gap_days, p.finish_within_days,
         o.code AS order_code,
         (SELECT COALESCE(SUM(i.total), 0) FROM spa_card_item i WHERE i.card_id = c.id) AS total_sessions,
         (SELECT COALESCE(SUM(i.used), 0)  FROM spa_card_item i WHERE i.card_id = c.id) AS used_sessions,
         (SELECT COUNT(*) FROM spa_card_item i WHERE i.card_id = c.id AND i.total = 0) AS open_items,
         (SELECT MAX(u.used_at) FROM spa_card_usage u
            JOIN spa_card_item i ON i.id = u.card_item_id
           WHERE i.card_id = c.id AND u.voided_at IS NULL) AS last_used_at
    FROM spa_card c
    LEFT JOIN spa_customer cu ON cu.id = c.customer_id
    LEFT JOIN spa_package  p  ON p.id  = c.package_id
    LEFT JOIN spa_order    o  ON o.id  = c.order_id`;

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

export function getCard(db: Db, id: string): SpaCard {
  const row = db.prepare(`${CARD_SELECT} WHERE c.id = ?`).get(id) as Row | undefined;
  if (!row) throw notFound('Không tìm thấy thẻ liệu trình.');
  return toCard(row);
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

export function listCards(db: Db, q: SpaCardListQuery = {}): SpaCardList {
  const where: string[] = [];
  const args: unknown[] = [];
  if (q.customer_id) {
    where.push('c.customer_id = ?');
    args.push(q.customer_id);
  }
  if (q.status) {
    where.push('c.status = ?');
    args.push(q.status);
  }
  if (q.q) {
    where.push('(c.code LIKE ? OR cu.full_name LIKE ? OR cu.phone LIKE ? OR p.name LIKE ?)');
    args.push(`%${q.q}%`, `%${q.q}%`, `%${q.q}%`, `%${q.q}%`);
  }
  const rows = db.prepare(`${CARD_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}`).all(...args) as Row[];
  let items = rows.map(toCard);

  if (q.remaining === 'con') items = items.filter((c) => c.remaining_sessions == null || c.remaining_sessions > 0);
  if (q.remaining === 'het') items = items.filter((c) => c.remaining_sessions != null && c.remaining_sessions === 0);

  const sort = q.sort ?? 'risk';
  items.sort((a, b) => {
    if (sort === 'created') return (ms(b.created_at) ?? 0) - (ms(a.created_at) ?? 0);
    if (sort === 'value') return b.value - a.value;
    if (sort === 'age') return (b.age_days ?? 0) - (a.age_days ?? 0);
    const d = riskScore(b) - riskScore(a);
    return d !== 0 ? d : (ms(b.created_at) ?? 0) - (ms(a.created_at) ?? 0);
  });

  const unusedTotal = items.reduce((s, c) => s + (c.status === 'active' ? (c.unused_value ?? 0) : 0), 0);
  const unlimitedCount = items.filter((c) => c.unlimited === 1).length;
  const total = items.length;
  const page = q.page ?? 1;
  const size = q.size ?? 50;
  return {
    items: items.slice((page - 1) * size, (page - 1) * size + size),
    total,
    page,
    size,
    unused_value_total: unusedTotal,
    unlimited_count: unlimitedCount,
  };
}

export function cardItems(db: Db, cardId: string): SpaCardItem[] {
  const rows = db
    .prepare(
      `SELECT i.id, i.card_id, i.service_id, i.total, i.used, i.legacy_code, s.name AS service_name
         FROM spa_card_item i
         LEFT JOIN spa_service s ON s.id = i.service_id
        WHERE i.card_id = ?
        ORDER BY s.name, i.rowid`,
    )
    .all(cardId) as Row[];
  return rows.map((r) => ({
    id: String(r.id),
    card_id: String(r.card_id),
    service_id: String(r.service_id),
    service_name: strOrNull(r.service_name) ?? undefined,
    total: int(r.total),
    used: int(r.used),
    remaining: int(r.total) === 0 ? null : Math.max(int(r.total) - int(r.used), 0),
    legacy_code: strOrNull(r.legacy_code),
  }));
}

/** Lịch sử buổi của thẻ, cũ → mới, kèm "cách buổi trước bao nhiêu ngày" (chỉ đếm buổi chưa huỷ). */
export function cardUsages(db: Db, cardId: string): SpaCardUsage[] {
  const rows = db
    .prepare(
      `SELECT u.id, u.card_item_id, u.order_id, u.staff_id, u.seq, u.note, u.used_at,
              u.voided_at, u.voided_by, u.void_reason,
              s.name AS service_name, st.full_name AS staff_name, o.code AS order_code
         FROM spa_card_usage u
         JOIN spa_card_item i ON i.id = u.card_item_id
         LEFT JOIN spa_service s ON s.id = i.service_id
         LEFT JOIN spa_staff   st ON st.id = u.staff_id
         LEFT JOIN spa_order   o  ON o.id  = u.order_id
        WHERE i.card_id = ?
        ORDER BY u.used_at, u.seq`,
    )
    .all(cardId) as Row[];
  let prev: number | null = null;
  return rows.map((r) => {
    const t = ms(r.used_at);
    const voided = strOrNull(r.voided_at);
    const gap = !voided && prev !== null && t !== null ? Math.floor((t - prev) / DAY) : null;
    if (!voided && t !== null) prev = t;
    return {
      id: String(r.id),
      card_item_id: String(r.card_item_id),
      order_id: String(r.order_id),
      staff_id: strOrNull(r.staff_id),
      staff_name: strOrNull(r.staff_name),
      service_name: strOrNull(r.service_name),
      order_code: strOrNull(r.order_code),
      seq: int(r.seq),
      note: strOrNull(r.note),
      used_at: String(r.used_at),
      voided_at: voided,
      voided_by: strOrNull(r.voided_by),
      void_reason: strOrNull(r.void_reason),
      gap_days: gap,
    };
  });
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

export function cardDetail(db: Db, id: string): SpaCardDetail {
  const card = getCard(db, id);
  const usages = cardUsages(db, id);
  return { ...card, items: cardItems(db, id), usages, rhythm: rhythmOf(card, usages) };
}

// ---------------------------------------------------------------------------
// Trừ buổi — thao tác nguy hiểm nhất của module
// ---------------------------------------------------------------------------

/** Thẻ dùng hết buổi chưa. Thẻ unlimited không bao giờ "hết". */
function allSessionsUsed(db: Db, cardId: string): boolean {
  const rows = db.prepare('SELECT total, used FROM spa_card_item WHERE card_id = ?').all(cardId) as Array<{
    total: number;
    used: number;
  }>;
  if (rows.length === 0) return false;
  if (rows.some((r) => int(r.total) === 0)) return false; // có dịch vụ unlimited
  return rows.every((r) => int(r.used) >= int(r.total));
}

/**
 * Trừ buổi. Một lần gọi luôn sinh đủ 3 loại bản ghi trong CÙNG một transaction:
 * 1 đơn `tru_buoi` 0đ, 1 dòng đơn cho mỗi buổi, 1 `spa_card_usage` cho mỗi buổi.
 * Vi phạm điều kiện (thẻ khoá, hết hạn, vượt trần buổi) → 409, không ghi gì cả.
 */
export function useCard(db: Db, cardId: string, input: SpaCardUseInput, actorId: string): SpaCardUseResult {
  const usedAt = strOrNull(input.used_at) ?? nowIso();
  let result!: SpaCardUseResult;

  // Đánh dấu hết hạn TRƯỚC transaction trừ buổi: nếu làm bên trong, lệnh UPDATE bị cuộn lại
  // cùng lỗi 409 và thẻ quá hạn mãi mãi vẫn hiện "active".
  const pre = db.prepare('SELECT status, expires_at FROM spa_card WHERE id = ?').get(cardId) as Row | undefined;
  if (pre && pre.status === 'active' && isExpired(pre.expires_at, usedAt)) {
    db.transaction(() => {
      db.prepare("UPDATE spa_card SET status = 'expired' WHERE id = ?").run(cardId);
      audit(db, { entity: 'spa_card', entityId: cardId, action: 'expire', before: { status: 'active' }, after: { status: 'expired' }, actorId });
    })();
    throw conflict(CARD_EXPIRED_MSG);
  }

  const run = db.transaction(() => {
    const card = db.prepare('SELECT * FROM spa_card WHERE id = ?').get(cardId) as Row | undefined;
    if (!card) throw notFound('Không tìm thấy thẻ liệu trình.');
    if (card.status !== 'active') throw conflict(`Thẻ đang ở trạng thái "${String(card.status)}", không trừ buổi được.`);
    if (isExpired(card.expires_at, usedAt)) throw conflict(CARD_EXPIRED_MSG);

    // Đếm trước số buổi cần trừ cho từng dịch vụ: một request có thể trừ cùng dịch vụ nhiều lần.
    const want = new Map<string, number>();
    for (const it of input.items) want.set(it.card_item_id, (want.get(it.card_item_id) ?? 0) + 1);

    const itemById = new Map<
      string,
      { id: string; total: number; used: number; maxSeq: number; service_id: string; service_name: string | null }
    >();
    for (const [itemId, n] of want) {
      // maxSeq = số thứ tự buổi lớn nhất đã cấp cho item, KỂ CẢ buổi đã huỷ (mục 6.4): buổi mới luôn mang số
      // tiếp theo, không trùng số của buổi đã huỷ. Đọc trong transaction ghi (SQLite ghi tuần tự).
      const row = db
        .prepare(
          `SELECT i.id, i.total, i.used, i.service_id, s.name AS service_name,
                  (SELECT COALESCE(MAX(u.seq), 0) FROM spa_card_usage u WHERE u.card_item_id = i.id) AS max_seq
             FROM spa_card_item i LEFT JOIN spa_service s ON s.id = i.service_id
            WHERE i.id = ? AND i.card_id = ?`,
        )
        .get(itemId, cardId) as Row | undefined;
      if (!row) throw notFound('Dịch vụ cần trừ buổi không thuộc thẻ này.');
      const total = int(row.total);
      const used = int(row.used);
      // total = 0 là gói unlimited: không có trần, bỏ qua kiểm tra.
      if (total !== 0 && used + n > total) {
        throw conflict(
          `Dịch vụ "${strOrNull(row.service_name) ?? 'không rõ'}" chỉ còn ${Math.max(total - used, 0)} buổi, không trừ được ${n} buổi.`,
        );
      }
      itemById.set(itemId, {
        id: itemId,
        total,
        used,
        maxSeq: int(row.max_seq),
        service_id: String(row.service_id),
        service_name: strOrNull(row.service_name),
      });
    }

    // (1) Đơn trừ buổi: 0đ, đã thanh toán — để mọi buổi đều có chứng từ đối ứng.
    const orderId = uid();
    const oCode = nextCode(db, 'order', orderCode);
    db.prepare(
      `INSERT INTO spa_order (id, code, customer_id, branch_id, kind, subtotal, discount, service_charge, vat,
         total, paid, debt, status, note, created_by, ordered_at)
       VALUES (?, ?, ?, (SELECT branch_id FROM spa_customer WHERE id = ?), 'tru_buoi', 0, 0, 0, 0, 0, 0, 0,
         'da_thanh_toan', ?, ?, ?)`,
    ).run(orderId, oCode, card.customer_id, card.customer_id, `Trừ buổi thẻ ${String(card.code)}`, actorId, usedAt);

    const insLine = db.prepare(
      `INSERT INTO spa_order_line (id, order_id, kind, service_id, card_item_id, name_snapshot,
         unit_price, qty, discount, amount, staff_id, note)
       VALUES (?, ?, 'tru_buoi', ?, ?, ?, 0, 1, 0, 0, ?, ?)`,
    );
    const insUsage = db.prepare(
      `INSERT INTO spa_card_usage (id, card_item_id, order_id, staff_id, seq, note, used_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const bumpUsed = db.prepare('UPDATE spa_card_item SET used = used + 1 WHERE id = ?');

    const usages: SpaCardUseResult['usages'] = [];
    const lastSeq = new Map<string, number>();
    const usedNow = new Map<string, number>();
    for (const it of input.items) {
      const item = itemById.get(it.card_item_id)!;
      // seq = MAX(seq) của item (kể cả buổi đã huỷ) + 1; used là số buổi còn hiệu lực, hai số tách nhau.
      const seq = (lastSeq.get(item.id) ?? item.maxSeq) + 1;
      lastSeq.set(item.id, seq);
      const used = (usedNow.get(item.id) ?? item.used) + 1;
      usedNow.set(item.id, used);

      // (2) dòng đơn trỏ đúng card_item và ghi KTV thực hiện
      insLine.run(uid(), orderId, item.service_id, item.id, item.service_name ?? 'Buổi liệu trình', it.staff_id, strOrNull(it.note));
      // (3) bản ghi buổi + tăng used
      const usageId = uid();
      insUsage.run(usageId, item.id, orderId, it.staff_id, seq, strOrNull(it.note), usedAt);
      bumpUsed.run(item.id);

      // (4) trừ kho vật tư tiêu hao theo định mức của dịch vụ (04-business-rules.md mục 3.2).
      // Hàm nằm ở lát cắt kho vì nó ghi spa_stock_move; chạy trong transaction đang mở của hàm này,
      // idempotent theo (refType, refId) nên gọi lại không trừ kho hai lần, và trả 0 lặng lẽ khi
      // dịch vụ chưa khai định mức. Lỗi ghi sổ thật vẫn ném ra để cả lượt trừ buổi được cuộn lại.
      consumeForService(db as never, {
        serviceId: item.service_id,
        qty: 1,
        refType: 'service_usage',
        refId: usageId,
        actorId,
      });

      usages.push({ id: usageId, card_item_id: item.id, seq });
      audit(db, {
        entity: 'spa_card_usage',
        entityId: usageId,
        action: 'use',
        before: { card_item_id: item.id, used: used - 1 },
        after: { card_item_id: item.id, used, seq, order_id: orderId, staff_id: it.staff_id },
        actorId,
      });
    }

    // Dùng hết buổi thì thẻ chuyển 'done'. Thẻ unlimited không bao giờ rơi vào nhánh này.
    let status = String(card.status) as SpaCard['status'];
    if (allSessionsUsed(db, cardId)) {
      db.prepare("UPDATE spa_card SET status = 'done' WHERE id = ?").run(cardId);
      status = 'done';
      audit(db, { entity: 'spa_card', entityId: cardId, action: 'done', before: { status: 'active' }, after: { status: 'done' }, actorId });
    }

    // Lịch hẹn (nếu có) gắn luôn đơn trừ buổi để hành trình khách không đứt đoạn.
    if (strOrNull(input.appointment_id) && tableExists(db, 'spa_appointment')) {
      db.prepare('UPDATE spa_appointment SET order_id = ? WHERE id = ?').run(orderId, input.appointment_id);
    }

    result = { order_id: orderId, order_code: oCode, usages, card_status: status };
  });
  run();
  return result;
}

/**
 * Đánh dấu thẻ 'expired' nếu đang 'active' mà đã quá hạn tại mốc `at` (mặc định bây giờ). Trả true nếu vừa đổi.
 * Route gọi hàm này SAU khi useCard ném CARD_EXPIRED_MSG: bản SQLite đã tự đánh dấu trước (hàm thành no-op),
 * bản Postgres thì lệnh UPDATE trong useCard bị cuộn lại cùng lỗi nên phải ghi lại bằng transaction riêng.
 */
export function markCardExpiredIfDue(db: Db, cardId: string, at: string | null, actorId: string): boolean {
  const when = strOrNull(at) ?? nowIso();
  return db.transaction(() => {
    const pre = db.prepare('SELECT status, expires_at FROM spa_card WHERE id = ?').get(cardId) as Row | undefined;
    if (!pre || pre.status !== 'active' || !isExpired(pre.expires_at, when)) return false;
    db.prepare("UPDATE spa_card SET status = 'expired' WHERE id = ?").run(cardId);
    audit(db, { entity: 'spa_card', entityId: cardId, action: 'expire', before: { status: 'active' }, after: { status: 'expired' }, actorId });
    return true;
  })();
}

/**
 * Huỷ một buổi đã trừ: KHÔNG xoá bản ghi. Ghi voided_at/voided_by/void_reason, giảm `used`,
 * và huỷ đơn trừ buổi tương ứng khi đơn đó không còn buổi nào sống.
 */
export function voidUsage(db: Db, cardId: string, usageId: string, reason: string, actorId: string): SpaCardUsage {
  const run = db.transaction(() => {
    const u = db
      .prepare(
        `SELECT u.*, i.card_id, i.used AS item_used FROM spa_card_usage u
           JOIN spa_card_item i ON i.id = u.card_item_id
          WHERE u.id = ? AND i.card_id = ?`,
      )
      .get(usageId, cardId) as Row | undefined;
    if (!u) throw notFound('Không tìm thấy buổi cần huỷ trên thẻ này.');
    if (strOrNull(u.voided_at)) throw conflict('Buổi này đã được huỷ trước đó.');

    const at = nowIso();
    db.prepare('UPDATE spa_card_usage SET voided_at = ?, voided_by = ?, void_reason = ? WHERE id = ?').run(
      at, actorId, reason.trim(), usageId,
    );
    // used không bao giờ xuống dưới 0 — bất biến: used = số usage chưa voided_at.
    db.prepare('UPDATE spa_card_item SET used = MAX(used - 1, 0) WHERE id = ?').run(String(u.card_item_id));

    // Đơn trừ buổi chỉ còn toàn buổi đã huỷ → huỷ luôn đơn, không xoá.
    const liveInOrder = db
      .prepare('SELECT COUNT(*) AS n FROM spa_card_usage WHERE order_id = ? AND voided_at IS NULL')
      .get(String(u.order_id)) as { n: number };
    if (int(liveInOrder.n) === 0) {
      // Huỷ phải để dấu vết như mọi lần huỷ đơn khác (bất biến 5): ai, lúc nào, vì sao.
      db.prepare(
        "UPDATE spa_order SET status = 'huy', cancelled_at = ?, cancelled_by = ?, cancel_reason = ?, updated_at = ? WHERE id = ?",
      ).run(at, actorId, `Huỷ buổi liệu trình: ${reason.trim()}`, at, String(u.order_id));
      audit(db, { entity: 'spa_order', entityId: String(u.order_id), action: 'void', after: { status: 'huy', reason: reason.trim() }, actorId });
    }

    // Thẻ đã 'done' mà được trả lại một buổi thì quay về 'active' (máy trạng thái mục 8).
    const card = db.prepare('SELECT status FROM spa_card WHERE id = ?').get(cardId) as { status: string } | undefined;
    if (card?.status === 'done') {
      db.prepare("UPDATE spa_card SET status = 'active' WHERE id = ?").run(cardId);
      audit(db, { entity: 'spa_card', entityId: cardId, action: 'reopen', before: { status: 'done' }, after: { status: 'active' }, actorId });
    }

    audit(db, {
      entity: 'spa_card_usage',
      entityId: usageId,
      action: 'void',
      before: { voided_at: null, used: int(u.item_used) },
      after: { voided_at: at, void_reason: reason.trim(), used: Math.max(int(u.item_used) - 1, 0) },
      actorId,
    });
  });
  run();
  const found = cardUsages(db, cardId).find((x) => x.id === usageId);
  if (!found) throw notFound('Không tìm thấy buổi vừa huỷ.');
  return found;
}

/** Gia hạn thẻ. Thẻ đã hết hạn mà gia hạn sang mốc tương lai thì sống lại thành 'active'. */
export function extendCard(db: Db, cardId: string, expiresAt: string | null, reason: string | null, actorId: string): SpaCard {
  const run = db.transaction(() => {
    const card = db.prepare('SELECT * FROM spa_card WHERE id = ?').get(cardId) as Row | undefined;
    if (!card) throw notFound('Không tìm thấy thẻ liệu trình.');
    if (card.status === 'revoked') throw conflict('Thẻ đã thu hồi, không gia hạn được.');
    const next = strOrNull(expiresAt);
    db.prepare('UPDATE spa_card SET expires_at = ? WHERE id = ?').run(next, cardId);
    if (card.status === 'expired' && !isExpired(next)) {
      db.prepare("UPDATE spa_card SET status = 'active' WHERE id = ?").run(cardId);
    }
    audit(db, {
      entity: 'spa_card',
      entityId: cardId,
      action: 'extend',
      before: { expires_at: strOrNull(card.expires_at), status: card.status },
      after: { expires_at: next, reason: strOrNull(reason) },
      actorId,
    });
  });
  run();
  return getCard(db, cardId);
}

/** Thu hồi thẻ. Buổi đã dùng giữ nguyên, buổi còn lại không dùng được nữa. */
export function revokeCard(db: Db, cardId: string, reason: string, actorId: string): SpaCard {
  const run = db.transaction(() => {
    const card = db.prepare('SELECT * FROM spa_card WHERE id = ?').get(cardId) as Row | undefined;
    if (!card) throw notFound('Không tìm thấy thẻ liệu trình.');
    if (card.status === 'revoked') throw conflict('Thẻ đã được thu hồi trước đó.');
    db.prepare("UPDATE spa_card SET status = 'revoked' WHERE id = ?").run(cardId);
    audit(db, {
      entity: 'spa_card',
      entityId: cardId,
      action: 'revoke',
      before: { status: card.status },
      after: { status: 'revoked', reason: reason.trim() },
      actorId,
    });
  });
  run();
  return getCard(db, cardId);
}

/**
 * Tiền đã thu nhưng chưa trả dịch vụ = Σ value × (buổi còn lại / tổng buổi) của thẻ `active`.
 * Thẻ unlimited không có mẫu số nên KHÔNG quy đổi được: tách thành khối riêng kèm lý do,
 * tuyệt đối không cộng 0 vào tổng (làm vậy là báo cáo nói dối rằng nợ dịch vụ đã hết).
 */
export function unusedValue(db: Db): SpaCardUnusedValue {
  const rows = db.prepare(`${CARD_SELECT} WHERE c.status = 'active'`).all() as Row[];
  const cards = rows.map(toCard);
  const counted = cards.filter((c) => c.unused_value !== null && (c.remaining_sessions ?? 0) > 0);
  const unlimited = cards.filter((c) => c.unlimited === 1);
  return {
    total: counted.reduce((s, c) => s + (c.unused_value ?? 0), 0),
    card_count: counted.length,
    session_count: counted.reduce((s, c) => s + (c.remaining_sessions ?? 0), 0),
    unlimited: {
      card_count: unlimited.length,
      value: unlimited.reduce((s, c) => s + c.value, 0),
      reason: 'Thẻ không giới hạn buổi nên không có tổng buổi để quy đổi tiền còn treo. Theo dõi riêng theo thời gian dùng.',
    },
    by_card: cards
      .filter((c) => c.unused_value === null || (c.remaining_sessions ?? 0) > 0)
      .sort((a, b) => riskScore(b) - riskScore(a))
      .map((c) => ({
        card_id: c.id,
        code: c.code,
        customer_id: c.customer_id,
        customer_name: c.customer_name ?? null,
        value: c.value,
        unused_value: c.unused_value ?? null,
        remaining_sessions: c.remaining_sessions ?? null,
        total_sessions: c.total_sessions ?? 0,
        age_days: c.age_days ?? 0,
      })),
  };
}

// ---------------------------------------------------------------------------
// Thẻ trả trước (ví khách)
// ---------------------------------------------------------------------------

export function listPrepaidValues(db: Db): SpaPrepaidValue[] {
  return db
    .prepare('SELECT id, name, face_value, sale_price, validity_days, status FROM spa_prepaid_value ORDER BY face_value')
    .all() as unknown as SpaPrepaidValue[];
}

export function createPrepaidValue(db: Db, input: SpaPrepaidValueInput, actorId: string): SpaPrepaidValue {
  const id = uid();
  db.prepare(
    `INSERT INTO spa_prepaid_value (id, name, face_value, sale_price, validity_days, status)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, input.name.trim(), int(input.face_value), int(input.sale_price), input.validity_days ?? null, input.status ?? 'active');
  audit(db, { entity: 'spa_prepaid_value', entityId: id, action: 'create', after: input, actorId });
  return listPrepaidValues(db).find((v) => v.id === id)!;
}

export function updatePrepaidValue(db: Db, id: string, patch: Partial<SpaPrepaidValueInput>, actorId: string): SpaPrepaidValue {
  const before = listPrepaidValues(db).find((v) => v.id === id);
  if (!before) throw notFound('Không tìm thấy mệnh giá thẻ trả trước.');
  const sets: string[] = [];
  const args: unknown[] = [];
  for (const f of ['name', 'face_value', 'sale_price', 'validity_days', 'status'] as const) {
    if (!(f in patch) || patch[f] === undefined) continue;
    sets.push(`${f} = ?`);
    const v = patch[f];
    args.push(typeof v === 'string' ? v.trim() : (v ?? null));
  }
  if (sets.length) db.prepare(`UPDATE spa_prepaid_value SET ${sets.join(', ')} WHERE id = ?`).run(...args, id);
  audit(db, { entity: 'spa_prepaid_value', entityId: id, action: 'update', before, after: patch, actorId });
  return listPrepaidValues(db).find((v) => v.id === id)!;
}

const PREPAID_SELECT = `
  SELECT pc.id, pc.code, pc.customer_id, pc.value_id, pc.order_id, pc.face_value, pc.paid,
         pc.balance, pc.expires_at, pc.status, pc.created_at,
         cu.full_name AS customer_name, pv.name AS value_name
    FROM spa_prepaid_card pc
    LEFT JOIN spa_customer cu ON cu.id = pc.customer_id
    LEFT JOIN spa_prepaid_value pv ON pv.id = pc.value_id`;

export function listPrepaidCards(db: Db, q: { customer_id?: string; status?: string } = {}): SpaPrepaidCard[] {
  const where: string[] = [];
  const args: unknown[] = [];
  if (q.customer_id) {
    where.push('pc.customer_id = ?');
    args.push(q.customer_id);
  }
  if (q.status) {
    where.push('pc.status = ?');
    args.push(q.status);
  }
  return db
    .prepare(`${PREPAID_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY pc.created_at DESC`)
    .all(...args) as unknown as SpaPrepaidCard[];
}

export function getPrepaidCard(db: Db, id: string): SpaPrepaidCard {
  const row = db.prepare(`${PREPAID_SELECT} WHERE pc.id = ?`).get(id) as SpaPrepaidCard | undefined;
  if (!row) throw notFound('Không tìm thấy thẻ trả trước.');
  return row;
}

/** Bán một thẻ trả trước: nạp đúng mệnh giá vào ví và ghi một giao dịch dương mở sổ. */
export function sellPrepaidCard(db: Db, input: SpaPrepaidCardInput, actorId: string): SpaPrepaidCard {
  const id = uid();
  const run = db.transaction(() => {
    const value = db.prepare('SELECT * FROM spa_prepaid_value WHERE id = ?').get(input.value_id) as Row | undefined;
    if (!value) throw notFound('Không tìm thấy mệnh giá thẻ trả trước.');
    if (value.status !== 'active') throw conflict('Mệnh giá này đã ngừng bán.');
    if (!db.prepare('SELECT 1 FROM spa_customer WHERE id = ?').get(input.customer_id)) {
      throw notFound('Không tìm thấy khách hàng.');
    }
    const faceValue = int(value.face_value);
    const paid = input.paid === undefined ? int(value.sale_price) : int(input.paid);
    const validity = value.validity_days === null || value.validity_days === undefined ? null : int(value.validity_days);
    const createdAt = nowIso();
    const code = nextCode(db, 'prepaid_card', prepaidCardCode);
    db.prepare(
      `INSERT INTO spa_prepaid_card (id, code, customer_id, value_id, order_id, face_value, paid, balance,
         expires_at, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
    ).run(
      id, code, input.customer_id, input.value_id, strOrNull(input.order_id), faceValue, paid, faceValue,
      validity && validity > 0 ? addDays(createdAt, validity) : null, createdAt,
    );
    db.prepare(
      `INSERT INTO spa_prepaid_txn (id, card_id, amount, order_id, note, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(uid(), id, faceValue, strOrNull(input.order_id), 'Nạp khi bán thẻ', actorId, createdAt);
    audit(db, { entity: 'spa_prepaid_card', entityId: id, action: 'sell', after: { code, face_value: faceValue, paid }, actorId });
  });
  run();
  return getPrepaidCard(db, id);
}

/** Sổ ví, cũ → mới, kèm số dư sau từng giao dịch. */
export function prepaidTxns(db: Db, cardId: string): SpaPrepaidTxn[] {
  getPrepaidCard(db, cardId); // 404 nếu không có thẻ
  const rows = db
    .prepare(
      `SELECT t.id, t.card_id, t.amount, t.order_id, t.note, t.created_by, t.created_at, o.code AS order_code
         FROM spa_prepaid_txn t
         LEFT JOIN spa_order o ON o.id = t.order_id
        WHERE t.card_id = ?
        ORDER BY t.created_at, t.rowid`,
    )
    .all(cardId) as Row[];
  let bal = 0;
  return rows.map((r) => {
    bal += int(r.amount);
    return {
      id: String(r.id),
      card_id: String(r.card_id),
      amount: int(r.amount),
      order_id: strOrNull(r.order_id),
      order_code: strOrNull(r.order_code),
      note: strOrNull(r.note),
      created_by: strOrNull(r.created_by),
      created_at: String(r.created_at),
      balance_after: bal,
    };
  });
}

/**
 * Dùng ví trả tiền cho một đơn: một `spa_prepaid_txn` ÂM và trừ `balance`.
 * Số dư không bao giờ âm — tiêu quá số dư là 409, không phải cho nợ ví.
 * CHỈ lát cắt đơn hàng gọi hàm này (order/repo.ts insertPayment), trong cùng transaction ghi `spa_payment`
 * method = 'tk_tra_truoc' (04-business-rules.md mục 4). Không có route/store op nào tiêu ví mà không kèm phiếu thu:
 * endpoint POST /prepaid-cards/:id/spend cũ (chỉ ghi sổ ví) đã bỏ — mục 6.2.
 */
export function spendPrepaid(
  db: Db,
  cardId: string,
  amount: number,
  orderId: string | null,
  actorId: string,
  note = 'Dùng ví trả đơn',
): { card: SpaPrepaidCard; txn_id: string } {
  const spend = int(amount);
  if (spend <= 0) throw new SpaCardError('Số tiền dùng ví phải lớn hơn 0.', 400);
  let txnId = '';
  // Như useCard: đánh dấu hết hạn ngoài transaction để lệnh UPDATE không bị cuộn lại cùng lỗi 409.
  const pre = db.prepare('SELECT status, expires_at FROM spa_prepaid_card WHERE id = ?').get(cardId) as Row | undefined;
  if (pre && pre.status === 'active' && isExpired(pre.expires_at)) {
    db.prepare("UPDATE spa_prepaid_card SET status = 'expired' WHERE id = ?").run(cardId);
    throw conflict(PREPAID_EXPIRED_MSG);
  }
  const run = db.transaction(() => {
    const card = db.prepare('SELECT * FROM spa_prepaid_card WHERE id = ?').get(cardId) as Row | undefined;
    if (!card) throw notFound('Không tìm thấy thẻ trả trước.');
    if (card.status !== 'active') throw conflict(`Thẻ trả trước đang "${String(card.status)}", không dùng được.`);
    if (isExpired(card.expires_at)) throw conflict(PREPAID_EXPIRED_MSG);
    const balance = int(card.balance);
    if (spend > balance) throw conflict(`Số dư ví chỉ còn ${balance}đ, không trả được ${spend}đ.`);
    txnId = uid();
    db.prepare(
      `INSERT INTO spa_prepaid_txn (id, card_id, amount, order_id, note, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(txnId, cardId, -spend, orderId, note, actorId, nowIso());
    const left = balance - spend;
    db.prepare('UPDATE spa_prepaid_card SET balance = ?, status = ? WHERE id = ?').run(
      left, left === 0 ? 'used_up' : 'active', cardId,
    );
    audit(db, {
      entity: 'spa_prepaid_card',
      entityId: cardId,
      action: 'spend',
      before: { balance },
      after: { balance: left, amount: -spend, order_id: orderId },
      actorId,
    });
  });
  run();
  return { card: getPrepaidCard(db, cardId), txn_id: txnId };
}

/**
 * Cộng tiền lại vào ví: một `spa_prepaid_txn` DƯƠNG và tăng `balance` — khi đối ứng / hoàn một phiếu thu
 * 'tk_tra_truoc' đã trừ ví (mục 6.2). Ví 'used_up' có lại tiền thì về 'active'; ví hết hạn / thu hồi giữ trạng thái
 * (lát cắt đơn hàng đã chặn hoàn về ví thu hồi; đối ứng thì luôn trả ví về như cũ). CHỈ lát cắt đơn hàng gọi, trong
 * transaction ghi phiếu thu.
 */
export function creditPrepaid(
  db: Db,
  cardId: string,
  amount: number,
  orderId: string | null,
  actorId: string,
  note: string,
): { card: SpaPrepaidCard; txn_id: string } {
  const add = int(amount);
  if (add <= 0) throw new SpaCardError('Số tiền cộng lại ví phải lớn hơn 0.', 400);
  const txnId = uid();
  db.transaction(() => {
    const card = db.prepare('SELECT balance, status FROM spa_prepaid_card WHERE id = ?').get(cardId) as Row | undefined;
    if (!card) throw notFound('Không tìm thấy thẻ trả trước.');
    const balance = int(card.balance);
    const left = balance + add;
    const status = card.status === 'used_up' ? 'active' : String(card.status);
    db.prepare(
      `INSERT INTO spa_prepaid_txn (id, card_id, amount, order_id, note, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(txnId, cardId, add, orderId, note, actorId, nowIso());
    db.prepare('UPDATE spa_prepaid_card SET balance = ?, status = ? WHERE id = ?').run(left, status, cardId);
    audit(db, {
      entity: 'spa_prepaid_card',
      entityId: cardId,
      action: 'credit',
      before: { balance, status: card.status },
      after: { balance: left, status, amount: add, order_id: orderId },
      actorId,
    });
  })();
  return { card: getPrepaidCard(db, cardId), txn_id: txnId };
}

/** Như markCardExpiredIfDue nhưng cho ví trả trước (bản cũ không ghi audit cho việc này — giữ nguyên). */
export function markPrepaidExpiredIfDue(db: Db, cardId: string): boolean {
  const pre = db.prepare('SELECT status, expires_at FROM spa_prepaid_card WHERE id = ?').get(cardId) as Row | undefined;
  if (!pre || pre.status !== 'active' || !isExpired(pre.expires_at)) return false;
  db.prepare("UPDATE spa_prepaid_card SET status = 'expired' WHERE id = ?").run(cardId);
  return true;
}
