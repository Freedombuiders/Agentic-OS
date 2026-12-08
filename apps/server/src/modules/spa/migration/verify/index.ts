// Bước verify: đối soát 07-data-migration.md mục 4 + các số chủ giao (doanh thu 2026, công nợ, quỹ,
// khách nợ, thẻ còn buổi, kho âm) + 5 bất biến (04-business-rules.md mục 9).
// Mọi số đọc từ DB SQLite đã nạp, không đọc lại file thô. Đây là đối soát của lần nạp MySpa → SQLite (số cố định);
// lần chép SQLite → Postgres có đối soát riêng, so từng hàng (db/import-sqlite.ts), không dùng số cố định ở đây.
import type Database from 'better-sqlite3';
import { revenueReport } from '../../finance/repo.js';
import { spaCheckInvariants, type SpaInvariantReport } from '../../order/invariants.js';

type Db = Database.Database;

export interface VerifyRow {
  label: string;
  expected: string;
  actual: string;
  ok: boolean;
}
export interface VerifyReport {
  rows: VerifyRow[];
  invariants: SpaInvariantReport;
  ok: boolean;
}

const vnd = (n: number): string => `${n.toLocaleString('de-DE')}đ`;
const one = (db: Db, sql: string, ...args: unknown[]): number => Number((db.prepare(sql).get(...args) as { v: number } | undefined)?.v ?? 0);

/** Mục 4 của tài liệu + số chủ giao khi giao việc (08/12/2026). Lệch dòng nào là không được cắt chuyển. */
export function verify(db: Db): VerifyReport {
  const rows: VerifyRow[] = [];
  const eq = (label: string, expected: number | string, actual: number | string, fmt: (x: number) => string = String): void => {
    const e = typeof expected === 'number' ? fmt(expected) : expected;
    const a = typeof actual === 'number' ? fmt(actual) : actual;
    rows.push({ label, expected: e, actual: a, ok: e === a });
  };
  const LEG = 'legacy_id IS NOT NULL';

  // Số lượng (chỉ bản ghi đang có ở hệ thống cũ; bản đã xoá nạp kèm để giữ khoá ngoại thì không đếm).
  eq('Số khách hàng', 29, one(db, `SELECT COUNT(*) v FROM spa_customer WHERE ${LEG} AND deleted_at IS NULL`));
  eq('Số đơn hàng', 104, one(db, `SELECT COUNT(*) v FROM spa_order WHERE ${LEG}`));
  eq('Số thẻ liệu trình', 19, one(db, `SELECT COUNT(*) v FROM spa_card WHERE ${LEG}`));
  eq('Số combo liệu trình', 44, one(db, `SELECT COUNT(*) v FROM spa_package WHERE ${LEG} AND COALESCE(note, '') NOT LIKE 'di trú: combo đã xoá%'`));
  eq('Số dịch vụ', 27, one(db, `SELECT COUNT(*) v FROM spa_service WHERE ${LEG} AND COALESCE(description, '') NOT LIKE 'di trú: dịch vụ đã xoá%'`));
  eq('Số sản phẩm', 23, one(db, `SELECT COUNT(*) v FROM spa_product WHERE ${LEG}`));
  eq('Số lịch hẹn', 24, one(db, `SELECT COUNT(*) v FROM spa_appointment WHERE ${LEG}`));
  eq('Số nhân viên', 2, one(db, `SELECT COUNT(*) v FROM spa_staff WHERE ${LEG}`));

  // Tiền năm 2026.
  const y = revenueReport(db, '2026-01-01', '2026-12-31');
  eq('Tổng doanh số 2026', 329_452_000, one(db, "SELECT COALESCE(SUM(total),0) v FROM spa_order WHERE status <> 'huy' AND substr(ordered_at,1,10) BETWEEN '2026-01-01' AND '2026-12-31'"), vnd);
  eq('Tổng thực thu 2026', 255_272_000, y.orders.paid, vnd);
  eq('Tổng ghi nợ 2026', 74_180_000, y.orders.debt, vnd);
  eq('Phương thức khác 2026', 178_830_000, y.by_method.khac, vnd);

  const ord = (code: string): { total: number; paid: number; debt: number } =>
    (db.prepare('SELECT total, paid, debt FROM spa_order WHERE code = ?').get(code) as { total: number; paid: number; debt: number } | undefined) ?? { total: -1, paid: -1, debt: -1 };
  const o124 = ord('ĐH-124');
  eq('ĐH-124 tổng / thanh toán / công nợ', '58.030.000đ / 25.000.000đ / 33.030.000đ', `${vnd(o124.total)} / ${vnd(o124.paid)} / ${vnd(o124.debt)}`);
  eq('Công nợ ĐH-113', 35_000_000, ord('ĐH-113').debt, vnd);
  eq('Công nợ ĐH-118', 6_150_000, ord('ĐH-118').debt, vnd);

  // Quỹ: cùng công thức với finance/repo.ts listCash (đầu kỳ = Σ thu − Σ chi trước ngày đầu kỳ).
  const fund = (before: string): number =>
    one(db, "SELECT COALESCE(SUM(CASE kind WHEN 'thu' THEN amount ELSE -amount END),0) v FROM spa_cash_entry WHERE substr(entry_at,1,10) < ?", before);
  eq('Quỹ đầu kỳ 01/12/2026', 868_089_500, fund('2026-12-01'), vnd);
  eq('Quỹ cuối kỳ 31/12/2026', 893_089_500, fund('2027-01-01'), vnd);

  const k5 = db
    .prepare("SELECT COALESCE(SUM(o.total),0) s, COUNT(*) n FROM spa_order o JOIN spa_customer c ON c.id = o.customer_id WHERE c.code = 'KH-00005' AND o.status <> 'huy'")
    .get() as { s: number; n: number };
  eq('Tổng chi tiêu KH-00005', '62.214.000đ · 12 lượt', `${vnd(k5.s)} · ${k5.n} lượt`);

  const card = (code: string): { used: number; total: number; each: string } => {
    const items = db
      .prepare('SELECT i.used, i.total FROM spa_card_item i JOIN spa_card c ON c.id = i.card_id WHERE c.code = ? ORDER BY i.legacy_code')
      .all(code) as { used: number; total: number }[];
    return { used: items.reduce((a, i) => a + i.used, 0), total: items.reduce((a, i) => a + i.total, 0), each: items.map((i) => `${i.used}/${i.total}`).join(', ') };
  };
  const c41 = card('THE-LT-41');
  eq('Buổi đã dùng THE-LT-41', '15/15 (5/5, 5/5, 5/5)', `${c41.used}/${c41.total} (${c41.each})`);
  const c63 = card('THE-LT-63');
  eq('Buổi đã dùng THE-LT-63', '19/60', `${c63.used}/${c63.total}`);
  const c52 = card('THE-LT-52');
  eq('Buổi đã dùng THE-LT-52', '37/40', `${c52.used}/${c52.total}`);
  eq('Thẻ trả trước', '0 thẻ, 1 mệnh giá', `${one(db, 'SELECT COUNT(*) v FROM spa_prepaid_card')} thẻ, ${one(db, "SELECT COUNT(*) v FROM spa_prepaid_value WHERE status = 'active'")} mệnh giá`);

  // Số chủ giao thêm.
  eq('Khách còn nợ (đơn ghi nợ, có hồ sơ khách)', 3, one(db, "SELECT COUNT(DISTINCT customer_id) v FROM spa_order WHERE status = 'ghi_no' AND customer_id IS NOT NULL"));
  eq('Thẻ còn buổi (đã dùng một phần)', 4, one(db, `SELECT COUNT(*) v FROM (SELECT c.id FROM spa_card c JOIN spa_card_item i ON i.card_id = c.id
      WHERE c.${LEG} GROUP BY c.id HAVING SUM(i.total) > 0 AND SUM(i.used) > 0 AND SUM(i.used) < SUM(i.total))`));
  const neg = db.prepare('SELECT COUNT(*) n, COALESCE(SUM(qty),0) s FROM spa_stock WHERE qty < 0').get() as { n: number; s: number };
  eq('Mã tồn kho âm / tổng', '13 mã / -57', `${neg.n} mã / ${neg.s}`);
  eq('Tồn = đầu kỳ + Σ phát sinh (chỉ qua sổ cái)', 0, one(db, `SELECT COUNT(*) v FROM spa_stock s WHERE ABS(s.qty - s.opening_qty -
      (SELECT COALESCE(SUM(qty),0) FROM spa_stock_move m WHERE m.warehouse_id = s.warehouse_id AND m.product_id = s.product_id)) > 1e-9`));

  const invariants = spaCheckInvariants(db);
  eq('Bất biến 1–5: số vi phạm', 0, invariants.violations.length);
  eq('Bất biến bị bỏ qua', 0, invariants.skipped.length);

  return { rows, invariants, ok: rows.every((r) => r.ok) };
}

export function formatVerify(rep: VerifyReport): string {
  const w = Math.max(...rep.rows.map((r) => r.label.length));
  const lines = rep.rows.map((r) => `${r.ok ? 'KHỚP' : 'LỆCH'}  ${r.label.padEnd(w)}  phải ra ${r.expected}${r.ok ? '' : `  ← thực tế ${r.actual}`}`);
  for (const v of rep.invariants.violations.slice(0, 50)) lines.push(`      vi phạm bất biến ${v.rule}: ${v.entity} ${v.entityId} — ${v.message}`);
  lines.push(rep.ok ? '\n=> Đối soát KHỚP toàn bộ.' : `\n=> CÓ ${rep.rows.filter((r) => !r.ok).length} dòng LỆCH. Không được cắt chuyển.`);
  return lines.join('\n');
}
