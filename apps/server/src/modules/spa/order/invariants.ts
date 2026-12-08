// Lenxy SMP — 5 bất biến ở 04-business-rules.md mục 9, viết thành hàm kiểm chạy được trên
// toàn bộ dữ liệu. Dùng trong test (money.test.ts) và gọi lại được sau mỗi lần di trú hoặc
// mỗi đêm. Bất biến nào phụ thuộc bảng của lát cắt khác thì bỏ qua khi bảng chưa tồn tại,
// để lát cắt bán hàng tự kiểm được phần của mình.
import type Database from 'better-sqlite3';
import { spaComputeTotals } from '@aios/shared';
import { tableExists } from './cards.js';

export interface SpaInvariantViolation {
  /** 1..5 theo đúng số thứ tự trong tài liệu. */
  rule: 1 | 2 | 3 | 4 | 5;
  entity: string;
  entityId: string;
  message: string;
}

export interface SpaInvariantReport {
  violations: SpaInvariantViolation[];
  /** Bất biến bị bỏ qua vì bảng của lát cắt khác chưa có. */
  skipped: { rule: 3 | 4; reason: string }[];
}

/** Chạy cả 5 bất biến. Trả danh sách rỗng là dữ liệu sạch. */
export function spaCheckInvariants(db: Database.Database): SpaInvariantReport {
  const violations: SpaInvariantViolation[] = [];
  const skipped: { rule: 3 | 4; reason: string }[] = [];

  // (1) spa_order.total luôn bằng công thức mục 1 tính lại từ các dòng.
  // (2) spa_order.paid luôn bằng Σ spa_payment.amount của đơn đó.
  const orders = db
    .prepare(
      `SELECT id, code, subtotal, discount, service_charge, vat, total, paid, debt,
              discount_amount, discount_percent, service_charge_percent, vat_percent, status
         FROM spa_order`,
    )
    .all() as Record<string, number | string | null>[];
  const linesOf = db.prepare('SELECT kind, unit_price, qty, discount, amount FROM spa_order_line WHERE order_id = ? ORDER BY sort');
  const paysOf = db.prepare('SELECT COALESCE(SUM(amount), 0) AS s FROM spa_payment WHERE order_id = ?');

  for (const o of orders) {
    const id = String(o.id);
    const lines = linesOf.all(id) as { kind: string; unit_price: number; qty: number; discount: number; amount: number }[];
    const paid = (paysOf.get(id) as { s: number }).s;

    const t = spaComputeTotals({
      lines: lines.map((l) => ({ kind: l.kind as never, unit_price: l.unit_price, qty: l.qty, discount: l.discount })),
      discount_amount: Number(o.discount_amount ?? 0),
      discount_percent: Number(o.discount_percent ?? 0),
      service_charge_percent: Number(o.service_charge_percent ?? 0),
      vat_percent: Number(o.vat_percent ?? 0),
      payments: [{ amount: paid }],
    });

    lines.forEach((l, i) => {
      if (l.amount !== t.lineAmounts[i])
        violations.push({ rule: 1, entity: 'spa_order_line', entityId: id, message: `Dòng ${i + 1}: amount ${l.amount} ≠ ${t.lineAmounts[i]}` });
    });
    if (Number(o.subtotal) !== t.subtotal)
      violations.push({ rule: 1, entity: 'spa_order', entityId: id, message: `subtotal ${o.subtotal} ≠ ${t.subtotal}` });
    if (Number(o.discount) !== t.discount)
      violations.push({ rule: 1, entity: 'spa_order', entityId: id, message: `discount ${o.discount} ≠ ${t.discount}` });
    if (Number(o.service_charge) !== t.service_charge)
      violations.push({ rule: 1, entity: 'spa_order', entityId: id, message: `service_charge ${o.service_charge} ≠ ${t.service_charge}` });
    if (Number(o.vat) !== t.vat) violations.push({ rule: 1, entity: 'spa_order', entityId: id, message: `vat ${o.vat} ≠ ${t.vat}` });
    if (Number(o.total) !== t.total)
      violations.push({ rule: 1, entity: 'spa_order', entityId: id, message: `total ${o.total} ≠ ${t.total}` });

    if (Number(o.paid) !== paid)
      violations.push({ rule: 2, entity: 'spa_order', entityId: id, message: `paid ${o.paid} ≠ Σ phiếu thu ${paid}` });
    if (Number(o.debt) !== Math.max(Number(o.total) - paid, 0))
      violations.push({ rule: 2, entity: 'spa_order', entityId: id, message: `debt ${o.debt} ≠ max(total − paid, 0)` });
  }

  // (3) spa_card_item.used luôn bằng số spa_card_usage chưa voided_at của item đó.
  if (tableExists(db, 'spa_card_item') && tableExists(db, 'spa_card_usage')) {
    const rows = db
      .prepare(
        `SELECT i.id AS id, i.used AS used,
                (SELECT COUNT(*) FROM spa_card_usage u WHERE u.card_item_id = i.id AND u.voided_at IS NULL) AS live
           FROM spa_card_item i`,
      )
      .all() as { id: string; used: number; live: number }[];
    for (const r of rows)
      if (r.used !== r.live)
        violations.push({ rule: 3, entity: 'spa_card_item', entityId: r.id, message: `used ${r.used} ≠ số buổi còn hiệu lực ${r.live}` });
  } else {
    skipped.push({ rule: 3, reason: 'spa_card_item / spa_card_usage chưa tồn tại (lát cắt thẻ liệu trình chưa chạy).' });
  }

  // (4) spa_stock.qty luôn bằng opening_qty + Σ spa_stock_move.qty.
  if (tableExists(db, 'spa_stock') && tableExists(db, 'spa_stock_move')) {
    // spa_stock có khoá chính ghép (warehouse_id, product_id) nên định danh bằng cặp đó.
    const rows = db
      .prepare(
        `SELECT s.warehouse_id AS wh, s.product_id AS prod, s.qty AS qty, COALESCE(s.opening_qty, 0) AS opening,
                (SELECT COALESCE(SUM(m.qty), 0) FROM spa_stock_move m
                  WHERE m.product_id = s.product_id AND m.warehouse_id = s.warehouse_id) AS moved
           FROM spa_stock s`,
      )
      .all() as { wh: string; prod: string; qty: number; opening: number; moved: number }[];
    for (const r of rows)
      if (Math.abs(r.qty - (r.opening + r.moved)) > 1e-9)
        violations.push({
          rule: 4,
          entity: 'spa_stock',
          entityId: `${r.wh}/${r.prod}`,
          message: `qty ${r.qty} ≠ tồn đầu ${r.opening} + biến động ${r.moved}`,
        });
  } else {
    skipped.push({ rule: 4, reason: 'spa_stock / spa_stock_move chưa tồn tại (lát cắt kho chưa chạy).' });
  }

  // (5) Không bản ghi tiền hay buổi nào bị xoá cứng; chỉ huỷ có dấu vết.
  const dangling = db
    .prepare(
      `SELECT p.id AS id FROM spa_payment p
        WHERE p.reverses_payment_id IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM spa_payment x WHERE x.id = p.reverses_payment_id)`,
    )
    .all() as { id: string }[];
  for (const d of dangling)
    violations.push({ rule: 5, entity: 'spa_payment', entityId: d.id, message: 'Phiếu đối ứng trỏ tới một phiếu thu đã biến mất.' });

  const cancelledNoTrace = db
    .prepare("SELECT id FROM spa_order WHERE status = 'huy' AND (cancelled_at IS NULL OR cancel_reason IS NULL)")
    .all() as { id: string }[];
  for (const o of cancelledNoTrace)
    violations.push({ rule: 5, entity: 'spa_order', entityId: o.id, message: 'Đơn bị huỷ nhưng thiếu dấu vết (cancelled_at / cancel_reason).' });

  const orphanLines = db
    .prepare('SELECT l.id AS id FROM spa_order_line l WHERE NOT EXISTS (SELECT 1 FROM spa_order o WHERE o.id = l.order_id)')
    .all() as { id: string }[];
  for (const l of orphanLines)
    violations.push({ rule: 5, entity: 'spa_order_line', entityId: l.id, message: 'Dòng đơn mồ côi: đơn đã bị xoá cứng.' });

  if (tableExists(db, 'spa_card_usage')) {
    const badVoid = db
      .prepare('SELECT id FROM spa_card_usage WHERE voided_at IS NOT NULL AND (voided_by IS NULL OR void_reason IS NULL)')
      .all() as { id: string }[];
    for (const u of badVoid)
      violations.push({ rule: 5, entity: 'spa_card_usage', entityId: u.id, message: 'Buổi bị huỷ nhưng thiếu người huỷ hoặc lý do.' });
  }

  return { violations, skipped };
}
