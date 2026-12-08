// Bước load: ghi MigrationModel vào SQLite theo đúng thứ tự 07-data-migration.md mục 3.
//
// - Chạy lại được: id tất định (lg-…); bản ghi đã có id thì bỏ qua, KHÔNG ghi đè.
//   Trùng mã (code UNIQUE) với bản ghi khác id → SQLite ném lỗi và cả lần nạp rollback (không nuốt lỗi).
// - Tồn kho chỉ đi qua addMove (ref_kind = 'migration'), không ghi spa_stock.qty trực tiếp.
// - Cuối cùng đẩy các bộ đếm spa_seq qua mã lớn nhất đã nạp để mã mới không đụng mã cũ.
import type Database from 'better-sqlite3';
import { audit } from '../../audit.js';
import { nextCode, staffCode } from '../../ids.js';
import { addMove } from '../../stock/repo.js';
import { ensureOwnerStaff, OWNER_USER_ID } from '../../team/actor.js';
import type { MigrationModel } from '../transform/index.js';

type Db = Database.Database;

export const STEPS = [
  'refs', // 1  danh mục dùng chung
  'staff', // 2  nhân viên + nhóm quyền
  'catalog', // 3  dịch vụ, sản phẩm, kho + tồn
  'packages', // 4  combo liệu trình
  'customers', // 5  khách + hồ sơ y tế
  'orders', // 6  đơn + dòng đơn
  'cards', // 7  thẻ + dịch vụ trong thẻ
  'usages', // 8  lịch sử trừ buổi
  'payments', // 9  phiếu thanh toán + sổ quỹ
  'commission', // 10 hoa hồng: tính lại từ cấu hình, không bê số cũ
  'appointments', // 11 lịch hẹn
  'notes', // 12 ghi chú, ảnh
] as const;
export type Step = (typeof STEPS)[number];

export const BRANCH = 'br_main';
export const WAREHOUSE = 'wh_main';
const MIG_AT = '2026-12-08T00:00:00+07:00';

export interface LoadResult {
  step: Step;
  inserted: Record<string, number>;
  skipped: Record<string, number>;
  messages: string[];
}

/** INSERT nếu chưa có id. Trả true khi vừa ghi. */
function ins(db: Db, table: string, row: Record<string, unknown>, r: LoadResult, key = 'id'): boolean {
  const exists = db.prepare(`SELECT 1 FROM ${table} WHERE ${key} = ?`).get(row[key]);
  if (exists) {
    r.skipped[table] = (r.skipped[table] ?? 0) + 1;
    return false;
  }
  const cols = Object.keys(row);
  db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(
    ...cols.map((c) => row[c] ?? null),
  );
  r.inserted[table] = (r.inserted[table] ?? 0) + 1;
  return true;
}

/** Bảng nối khoá kép: INSERT OR IGNORE (trùng khoá = đã nạp ở lần trước). */
function insPair(db: Db, table: string, row: Record<string, unknown>, r: LoadResult): void {
  const cols = Object.keys(row);
  const info = db.prepare(`INSERT OR IGNORE INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...cols.map((c) => row[c] ?? null));
  const bucket = info.changes ? r.inserted : r.skipped;
  bucket[table] = (bucket[table] ?? 0) + 1;
}

function idByName(db: Db, table: string, name: string | null, prefix: string, r: LoadResult): string | null {
  if (!name) return null;
  const found = db.prepare(`SELECT id FROM ${table} WHERE name = ?`).get(name) as { id: string } | undefined;
  if (found) return found.id;
  const id = `${prefix}-${Buffer.from(name).toString('hex').slice(0, 24)}`;
  ins(db, table, { id, name }, r);
  r.messages.push(`Tạo mới ${table} "${name}" (chưa có trong danh mục gốc).`);
  return id;
}

/** Tên người lập ở hệ thống cũ → spa_staff.id. Admin không phải nhân viên (vd chủ tài khoản) → hồ sơ chủ máy. */
function staffResolver(db: Db, m: MigrationModel): (name: string) => string {
  const owner = ensureOwnerStaff(db);
  const byName = new Map(m.staff.map((s) => [s.fullName, s.id]));
  return (name: string) => {
    const id = byName.get(name) ?? owner;
    if (!db.prepare('SELECT 1 FROM spa_staff WHERE id = ?').get(id)) throw new Error(`Người lập "${name}" chưa có trong spa_staff — chạy bước staff trước.`);
    return id;
  };
}

/** Đẩy bộ đếm qua giá trị lớn nhất đã có (không bao giờ lùi). */
function bumpSeq(db: Db, name: string, maxUsed: number): void {
  db.prepare('INSERT OR IGNORE INTO spa_seq (name, next) VALUES (?, 1)').run(name);
  db.prepare('UPDATE spa_seq SET next = MAX(next, ?) WHERE name = ?').run(maxUsed + 1, name);
}
const maxNum = (codes: string[]): number => codes.reduce((a, c) => Math.max(a, Number(/(\d+)$/.exec(c)?.[1] ?? 0)), 0);

export function bumpAllSeq(db: Db, m: MigrationModel): void {
  bumpSeq(db, 'customer', maxNum(m.customers.map((c) => c.code)));
  bumpSeq(db, 'order', maxNum(m.orders.map((o) => o.code)));
  bumpSeq(db, 'payment', maxNum(m.orders.flatMap((o) => o.payments.map((p) => p.code))));
  bumpSeq(db, 'card', maxNum(m.cards.map((c) => c.code)));
  bumpSeq(db, 'service', maxNum(m.services.map((s) => s.code)));
  bumpSeq(db, 'product', maxNum(m.products.map((p) => p.code)));
  bumpSeq(db, 'staff', maxNum(m.staff.map((s) => s.code)));
  bumpSeq(db, 'package', maxNum(m.packages.map((p) => p.code)));
  // Mọi phiếu PT- (tự sinh khi bán lẫn lập tay) dùng chung bộ đếm cash_in; PC- dùng cash_out (ids.ts cashEntryCode).
  bumpSeq(db, 'cash_in', maxNum(m.cash.filter((c) => c.code.startsWith('PT-')).map((c) => c.code)));
  bumpSeq(db, 'cash_out', maxNum(m.cash.filter((c) => c.code.startsWith('PC-')).map((c) => c.code)));
}

export function loadStep(db: Db, m: MigrationModel, step: Step): LoadResult {
  const r: LoadResult = { step, inserted: {}, skipped: {}, messages: [] };
  const owner = (): string => ensureOwnerStaff(db);

  switch (step) {
    case 'refs': {
      for (const t of ['spa_branch', 'spa_warehouse', 'spa_cash_category', 'spa_prepaid_value']) {
        const n = (db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n;
        if (!n) throw new Error(`${t} trống: migration seed 060–066 chưa chạy.`);
      }
      if (!db.prepare('SELECT 1 FROM spa_branch WHERE id = ?').get(BRANCH)) throw new Error(`Thiếu chi nhánh ${BRANCH}.`);
      if (!db.prepare('SELECT 1 FROM spa_warehouse WHERE id = ?').get(WAREHOUSE)) throw new Error(`Thiếu kho ${WAREHOUSE}.`);
      for (const s of m.services) idByName(db, 'spa_service_category', s.categoryName, 'svc_cat_lg', r);
      for (const p of m.products) idByName(db, 'spa_product_category', p.categoryName, 'prd_cat_lg', r);
      for (const p of m.products) idByName(db, 'spa_brand', p.brandName, 'brand_lg', r);
      break;
    }

    case 'staff': {
      // Bộ đếm phải qua mã cũ TRƯỚC khi tạo hồ sơ chủ máy, nếu không chủ máy lấy mất NV-00001.
      bumpSeq(db, 'staff', maxNum(m.staff.map((s) => s.code)));
      const legacyCodes = new Set(m.staff.map((s) => s.code));
      const clash = db
        .prepare(`SELECT id, code FROM spa_staff WHERE user_id = ? AND legacy_id IS NULL`)
        .get(OWNER_USER_ID) as { id: string; code: string } | undefined;
      if (clash && legacyCodes.has(clash.code)) {
        const code = nextCode(db, 'staff', staffCode);
        db.prepare('UPDATE spa_staff SET code = ? WHERE id = ?').run(code, clash.id);
        audit(db, { entity: 'spa_staff', entityId: clash.id, action: 'migration_recode', before: { code: clash.code }, after: { code }, actorId: clash.id });
        r.messages.push(`Hồ sơ chủ máy đổi mã ${clash.code} → ${code} để nhường mã cho nhân viên cũ.`);
      }
      owner();
      for (const s of m.staff) {
        const fresh = ins(db, 'spa_staff', {
          id: s.id, code: s.code, full_name: s.fullName, phone: s.phone, email: s.email, branch_id: BRANCH,
          // Không di trú mật khẩu; chủ bật đăng nhập ở màn Đội ngũ khi đã kiểm email.
          can_login: 0, bookable: 1, status: s.status, joined_at: s.joinedAt, legacy_id: s.legacyId,
        }, r);
        if (fresh) for (const role of s.roles) insPair(db, 'spa_staff_role', { staff_id: s.id, role_id: role }, r);
      }
      break;
    }

    case 'catalog': {
      for (const s of m.services) {
        ins(db, 'spa_service', {
          id: s.id, code: s.code, code2: s.code2, name: s.name,
          category_id: idByName(db, 'spa_service_category', s.categoryName, 'svc_cat_lg', r),
          price: s.price, sale_price: s.salePrice, duration_min: s.durationMin, needs_duration: s.needsDuration,
          description: s.description, status: s.status, legacy_id: s.legacyId,
        }, r);
      }
      for (const p of m.products) {
        ins(db, 'spa_product', {
          id: p.id, code: p.code, sku: p.sku, name: p.name, kind: 'ban',
          brand_id: idByName(db, 'spa_brand', p.brandName, 'brand_lg', r),
          category_id: idByName(db, 'spa_product_category', p.categoryName, 'prd_cat_lg', r),
          cost_price: null, price: p.price, sale_price: p.salePrice, base_unit: p.baseUnit, sub_unit: p.subUnit, sub_ratio: p.subRatio,
          status: p.status, legacy_id: p.legacyId,
        }, r);
      }
      const actor = owner();
      for (const s of m.stock) {
        const refId = `migration:${s.productId}`;
        const has = db.prepare("SELECT 1 FROM spa_stock_move WHERE ref_kind = 'migration' AND ref_id = ?").get(refId);
        if (has) {
          r.skipped.spa_stock_move = (r.skipped.spa_stock_move ?? 0) + 1;
          continue;
        }
        if (s.qty === 0) {
          db.prepare('INSERT OR IGNORE INTO spa_stock (warehouse_id, product_id, opening_qty, qty) VALUES (?, ?, 0, 0)').run(WAREHOUSE, s.productId);
          continue;
        }
        addMove(db, {
          warehouseId: WAREHOUSE, productId: s.productId, qty: s.qty, unit: s.unit, refKind: 'migration', refId,
          note: s.qty < 0
            ? 'di trú: tồn âm chép nguyên từ hệ thống cũ (chưa từng có phiếu nhập) — CẦN ĐẾM KHO và lập phiếu kiểm kê'
            : 'di trú: tồn chép từ hệ thống cũ — cần đếm kho đối chiếu',
          actorId: actor,
        });
        r.inserted.spa_stock_move = (r.inserted.spa_stock_move ?? 0) + 1;
      }
      break;
    }

    case 'packages': {
      for (const p of m.packages) {
        const fresh = ins(db, 'spa_package', {
          id: p.id, code: p.code, name: p.name, scope: p.scope, face_value: p.faceValue, discount: p.discount, sale_price: p.salePrice,
          validity_days: null, unlimited: p.unlimited, note: p.note, status: p.status, legacy_id: p.legacyId,
        }, r);
        if (!fresh) continue;
        for (const s of p.services)
          insPair(db, 'spa_package_service', { package_id: p.id, service_id: s.serviceId, sessions: s.sessions, unit_price: s.unitPrice }, r);
        for (const x of p.products)
          insPair(db, 'spa_package_product', { package_id: p.id, product_id: x.productId, qty: x.qty, unit_price: x.unitPrice }, r);
      }
      break;
    }

    case 'customers': {
      for (const c of m.customers) {
        const fresh = ins(db, 'spa_customer', {
          id: c.id, code: c.code, code2: c.code2, full_name: c.fullName, phone: c.phone, email: c.email, gender: c.gender,
          birthday: c.birthday, job: c.job, facebook: c.facebook, id_number: c.idNumber, tax_code: c.taxCode, address: c.address,
          province: c.province, branch_id: BRANCH,
          group_id: c.groupName ? idByName(db, 'spa_customer_group', c.groupName, 'cg_lg', r) : null,
          source_id: c.sourceName ? idByName(db, 'spa_customer_source', c.sourceName, 'cs_lg', r) : null,
          referrer_code: c.referrerCode, bank_holder: c.bankHolder, bank_name: c.bankName, bank_account: c.bankAccount,
          note: c.note, legacy_id: c.legacyId, created_at: c.createdAt, updated_at: c.createdAt,
          deleted_at: c.deleted ? MIG_AT : null,
        }, r);
        if (fresh && c.medical) ins(db, 'spa_medical_record', { customer_id: c.id, ...c.medical }, r, 'customer_id');
      }
      break;
    }

    case 'orders': {
      const who = staffResolver(db, m);
      for (const o of m.orders) {
        const fresh = ins(db, 'spa_order', {
          id: o.id, code: o.code, customer_id: o.customerId, walkin_name: o.walkinName, walkin_phone: o.walkinPhone, branch_id: BRANCH,
          kind: o.kind, subtotal: o.subtotal, discount: o.discount, service_charge: 0, vat: 0, total: o.total, paid: o.paid, debt: o.debt,
          discount_amount: o.discountAmount, discount_percent: o.discountPercent, service_charge_percent: 0, vat_percent: 0,
          status: o.status, note: o.note, created_by: who(o.createdByName), ordered_at: o.orderedAt, created_at: o.createdAt,
          legacy_id: o.legacyId,
        }, r);
        if (!fresh) continue;
        for (const l of o.lines)
          ins(db, 'spa_order_line', {
            id: l.id, order_id: o.id, kind: l.kind, service_id: l.serviceId, product_id: l.productId, package_id: l.packageId,
            card_item_id: l.cardItemId, name_snapshot: l.nameSnapshot, unit_price: l.unitPrice, qty: l.qty, discount: l.discount,
            amount: l.amount, note: l.note, sort: l.sort,
          }, r);
      }
      break;
    }

    case 'cards': {
      for (const c of m.cards) {
        const fresh = ins(db, 'spa_card', {
          id: c.id, code: c.code, customer_id: c.customerId, package_id: c.packageId, order_id: c.orderId, value: c.value, paid: c.paid,
          expires_at: c.expiresAt, status: c.status, legacy_id: c.legacyId, created_at: c.createdAt,
        }, r);
        if (!fresh) continue;
        for (const it of c.items)
          ins(db, 'spa_card_item', { id: it.id, card_id: c.id, service_id: it.serviceId, total: it.total, used: it.used, legacy_code: it.legacyId }, r);
      }
      break;
    }

    case 'usages': {
      for (const u of m.usages)
        ins(db, 'spa_card_usage', { id: u.id, card_item_id: u.cardItemId, order_id: u.orderId, staff_id: null, seq: u.seq, note: u.note, used_at: u.usedAt }, r);
      break;
    }

    case 'payments': {
      const who = staffResolver(db, m);
      const byPay = new Map(m.cash.map((c) => [c.paymentId, c]));
      for (const o of m.orders) {
        for (const p of o.payments) {
          ins(db, 'spa_payment', {
            id: p.id, code: p.code, order_id: o.id, card_id: null, method: p.method, amount: p.amount, paid_at: p.paidAt,
            created_by: who(o.createdByName), note: p.note, created_at: p.paidAt, legacy_id: p.legacyId,
          }, r);
          const c = byPay.get(p.id);
          if (!c) throw new Error(`Phiếu ${p.code} không có dòng sổ quỹ.`);
          ins(db, 'spa_cash_entry', {
            id: c.id, code: c.code, kind: 'thu', category_id: 'cc_sales', amount: c.amount, method: c.method,
            partner_name: c.partnerName, partner_phone: c.partnerPhone, payment_id: c.paymentId, reason: c.reason, branch_id: BRANCH,
            created_by: who(c.createdByName), entry_at: c.entryAt, created_at: c.entryAt,
          }, r);
        }
      }
      break;
    }

    case 'commission':
      r.messages.push('Bỏ qua: hoa hồng tính lại từ cấu hình (07-data-migration.md mục 3 bước 10); chưa có quy tắc nào.');
      break;

    case 'appointments': {
      const who = staffResolver(db, m);
      for (const a of m.appointments) {
        const fresh = ins(db, 'spa_appointment', {
          id: a.id, code: a.code, customer_id: a.customerId, walkin_name: a.walkinName, walkin_phone: a.walkinPhone, branch_id: BRANCH,
          kind: a.kind, start_at: a.startAt, end_at: a.endAt, status: a.status, source: 'nhan_vien', note: a.note,
          created_by: who(a.createdByName), created_at: a.createdAt, updated_at: a.createdAt, legacy_id: a.legacyId,
        }, r);
        if (!fresh) continue;
        for (const s of a.serviceIds) insPair(db, 'spa_appointment_service', { appointment_id: a.id, service_id: s }, r);
        for (const s of a.staffIds) insPair(db, 'spa_appointment_staff', { appointment_id: a.id, staff_id: s }, r);
      }
      break;
    }

    case 'notes':
      r.messages.push('Bỏ qua: hệ thống cũ không có ghi chú khách; ảnh trước/sau không lấy được qua GET.');
      break;
  }
  return r;
}

/**
 * Nạp các bước [from..to] trong MỘT transaction. dryRun = chạy hết rồi rollback.
 * `afterLoad` chạy trong transaction (vd đối soát), để dry-run cũng đối soát được.
 */
export function runLoad<T>(
  db: Db,
  m: MigrationModel,
  steps: readonly Step[],
  opts: { dryRun: boolean; afterLoad?: (db: Db) => T },
): { results: LoadResult[]; after: T | undefined } {
  if (m.blockers.length) throw new Error(`Còn ${m.blockers.length} chỗ lệch phải dừng:\n- ${m.blockers.join('\n- ')}`);
  const ROLLBACK = Symbol('dry-run');
  let out: { results: LoadResult[]; after: T | undefined } = { results: [], after: undefined };
  try {
    db.transaction(() => {
      const results = steps.map((s) => loadStep(db, m, s));
      bumpAllSeq(db, m);
      const actorId = ensureOwnerStaff(db);
      audit(db, {
        entity: 'spa_migration', entityId: 'lenxysmp.myspa.vn', action: opts.dryRun ? 'dry_run' : 'import',
        after: { steps, inserted: results.map((x) => ({ step: x.step, ...x.inserted })) }, actorId,
      });
      out = { results, after: opts.afterLoad?.(db) };
      if (opts.dryRun) throw ROLLBACK;
    })();
  } catch (e) {
    if (e !== ROLLBACK) throw e;
  }
  return out;
}
