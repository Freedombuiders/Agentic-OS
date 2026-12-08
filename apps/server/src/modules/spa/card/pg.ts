// Lenxy SMP — thẻ liệu trình, gói liệu trình và ví trả trước trên Postgres.
// CÙNG hợp đồng với repo.ts (SQLite): cùng tên hàm, cùng tham số (đầu là `x: SpaExec`), cùng DTO, cùng SpaCardError.
// Mọi hàm chạy trong transaction của store (bindPg → inSpaTx); audit ghi bằng auditPg trong CÙNG transaction.
//
// ĐỒNG THỜI (docs/lenxy-smp/11-backend-postgres-s3.md mục 5). Thứ tự khoá cố định của module:
//   spa_order → spa_payment → spa_card → spa_card_item (theo id) → spa_prepaid_card → spa_stock → spa_stock_doc → spa_staff
//   - Trừ buổi: khoá spa_card rồi các spa_card_item (sắp theo id) FOR UPDATE trước khi kiểm trần; tăng `used` bằng
//     UPDATE có điều kiện (used < total) + kiểm hàng trả về — hai lượt dùng buổi cuối chỉ một lượt thành công.
//   - Huỷ buổi: khoá đơn trừ buổi → thẻ → item → buổi; đánh dấu huỷ có điều kiện voided_at IS NULL (đúng một lần).
//   - Tiêu ví: UPDATE … SET balance = balance - n WHERE balance >= n … RETURNING (nguyên tử, không đọc-rồi-SET).
//
// Khác SQLite không tránh được: "đánh dấu thẻ hết hạn rồi báo 409" — ở đây lệnh UPDATE sẽ cuộn lại cùng lỗi, nên
// hàm chỉ ném CARD_EXPIRED_MSG / PREPAID_EXPIRED_MSG; route gọi markCardExpiredIfDue / markPrepaidExpiredIfDue sau đó.
import { randomUUID } from 'node:crypto';
import { sql, type RawBuilder } from 'kysely';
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
import { cardCode, orderCode, pad } from '../ids.js';
import { nextCodePg, type SpaExec } from '../db/pg.js';
import { auditPg } from '../db/shared-pg.js';
import type { PgImpl } from '../db/bind.js';
import { consumeForService } from '../stock/pg.js';
import {
  CARD_EXPIRED_MSG,
  DAY,
  PACKAGE_FIELDS,
  PREPAID_EXPIRED_MSG,
  SpaCardError,
  addDays,
  conflict,
  int,
  isExpired,
  ms,
  notFound,
  nowIso,
  prepaidCardCode,
  rhythmOf,
  riskScore,
  strOrNull,
  toCard,
} from './repo.js';
import type { CardOps } from './store.js';

type Row = Record<string, unknown>;
const uid = (): string => randomUUID();

async function all<T = Row>(x: SpaExec, q: RawBuilder<T>): Promise<T[]> {
  return (await q.execute(x)).rows;
}
async function first<T = Row>(x: SpaExec, q: RawBuilder<T>): Promise<T | undefined> {
  return (await q.execute(x)).rows[0];
}
const affected = (r: { numAffectedRows?: bigint }): number => Number(r.numAffectedRows ?? 0);

export async function resolveActor(x: SpaExec, hinted?: string | null): Promise<string> {
  const h = strOrNull(hinted);
  if (!h) throw new SpaCardError('Chưa xác định được nhân viên thực hiện.', 401);
  if (!(await first(x, sql`SELECT 1 AS ok FROM spa_staff WHERE id = ${h} AND status = 'active'`))) {
    throw new SpaCardError('Nhân viên thực hiện không tồn tại hoặc đã ngừng hoạt động.', 401);
  }
  return h;
}

// ---------------------------------------------------------------------------
// Gói liệu trình
// ---------------------------------------------------------------------------

// unlimited là boolean trên Postgres; DTO giữ 0/1 như SQLite.
const PACKAGE_COLS = sql`p.id, p.code, p.name, p.scope, p.face_value, p.discount, p.sale_price,
  p.validity_days, p.unlimited::int AS unlimited, p.session_gap_days, p.finish_within_days, p.note, p.status, p.created_at`;

async function packageServices(x: SpaExec, packageId: string): Promise<SpaPackage['services']> {
  return all(
    x,
    sql<NonNullable<SpaPackage['services']>[number]>`
      SELECT ps.package_id, ps.service_id, ps.sessions, ps.unit_price, s.name AS service_name
        FROM spa_package_service ps
        LEFT JOIN spa_service s ON s.id = ps.service_id
       WHERE ps.package_id = ${packageId}
       ORDER BY s.name COLLATE "C" NULLS FIRST, ps.service_id`,
  );
}
async function packageProducts(x: SpaExec, packageId: string): Promise<SpaPackage['products']> {
  return all(
    x,
    sql<NonNullable<SpaPackage['products']>[number]>`
      SELECT pp.package_id, pp.product_id, pp.qty, pp.unit_price, pr.name AS product_name
        FROM spa_package_product pp
        LEFT JOIN spa_product pr ON pr.id = pp.product_id
       WHERE pp.package_id = ${packageId}
       ORDER BY pr.name COLLATE "C" NULLS FIRST, pp.product_id`,
  );
}

export async function getPackage(x: SpaExec, id: string): Promise<SpaPackage> {
  const row = await first(x, sql<Row>`SELECT ${PACKAGE_COLS} FROM spa_package p WHERE p.id = ${id}`);
  if (!row) throw notFound('Không tìm thấy gói liệu trình.');
  const services = (await packageServices(x, id)) ?? [];
  return {
    ...(row as unknown as SpaPackage),
    total_sessions: services.reduce((s, v) => s + v.sessions, 0),
    services,
    products: (await packageProducts(x, id)) ?? [],
  };
}

export async function listPackages(x: SpaExec, q: { q?: string; status?: string } = {}): Promise<{ items: SpaPackage[]; total: number }> {
  const conds: RawBuilder<unknown>[] = [];
  if (q.status) conds.push(sql`p.status = ${q.status}`);
  if (q.q) conds.push(sql`(p.name ILIKE ${`%${q.q}%`} OR p.code ILIKE ${`%${q.q}%`})`);
  const where = conds.length ? sql`WHERE ${sql.join(conds, sql` AND `)}` : sql``;
  const rows = await all(
    x,
    sql<Row>`SELECT ${PACKAGE_COLS},
                    (SELECT COALESCE(SUM(ps.sessions), 0) FROM spa_package_service ps WHERE ps.package_id = p.id) AS total_sessions
               FROM spa_package p
               ${where}
              ORDER BY p.status COLLATE "C", p.name COLLATE "C"`,
  );
  return { items: rows as unknown as SpaPackage[], total: rows.length };
}

async function writePackageChildren(x: SpaExec, packageId: string, input: SpaPackageInput | SpaPackagePatch, unlimited: boolean): Promise<void> {
  if (input.services) {
    await sql`DELETE FROM spa_package_service WHERE package_id = ${packageId}`.execute(x);
    for (const s of input.services) {
      await sql`INSERT INTO spa_package_service (package_id, service_id, sessions, unit_price)
                VALUES (${packageId}, ${s.service_id}, ${unlimited ? 0 : int(s.sessions)}, ${int(s.unit_price)})`.execute(x);
    }
  }
  if (input.products) {
    await sql`DELETE FROM spa_package_product WHERE package_id = ${packageId}`.execute(x);
    for (const p of input.products) {
      await sql`INSERT INTO spa_package_product (package_id, product_id, qty, unit_price)
                VALUES (${packageId}, ${p.product_id}, ${int(p.qty)}, ${int(p.unit_price)})`.execute(x);
    }
  }
}

export async function createPackage(x: SpaExec, input: SpaPackageInput, actorId: string): Promise<SpaPackage> {
  const id = uid();
  const unlimited = !!input.unlimited;
  const code = strOrNull(input.code) ?? (await nextCodePg(x, 'package', (n) => `GOI-${pad(n, 4)}`));
  await sql`INSERT INTO spa_package (id, code, name, scope, face_value, discount, sale_price, validity_days,
              unlimited, session_gap_days, finish_within_days, note, status)
            VALUES (${id}, ${code}, ${input.name.trim()}, ${input.scope ?? null}, ${int(input.face_value)}, ${int(input.discount ?? 0)},
                    ${int(input.sale_price)}, ${input.validity_days ?? null}, ${unlimited}, ${input.session_gap_days ?? null},
                    ${input.finish_within_days ?? null}, ${strOrNull(input.note)}, ${input.status ?? 'active'})`.execute(x);
  await writePackageChildren(x, id, input, unlimited);
  await auditPg(x, { entity: 'spa_package', entityId: id, action: 'create', after: { ...input, code }, actorId });
  return getPackage(x, id);
}

export async function updatePackage(x: SpaExec, id: string, patch: SpaPackagePatch, actorId: string): Promise<SpaPackage> {
  const before = await getPackage(x, id);
  const sets: RawBuilder<unknown>[] = [];
  for (const f of PACKAGE_FIELDS) {
    if (!(f in patch) || patch[f] === undefined) continue;
    const v = patch[f];
    const val = typeof v === 'string' ? (f === 'note' || f === 'scope' ? strOrNull(v) : v.trim()) : (v ?? null);
    sets.push(sql`${sql.ref(f)} = ${val}`);
  }
  if ('unlimited' in patch && patch.unlimited !== undefined) sets.push(sql`unlimited = ${!!patch.unlimited}`);
  if (sets.length) await sql`UPDATE spa_package SET ${sql.join(sets)} WHERE id = ${id}`.execute(x);
  const unlimited = patch.unlimited !== undefined ? !!patch.unlimited : before.unlimited === 1;
  await writePackageChildren(x, id, patch, unlimited);
  await auditPg(x, { entity: 'spa_package', entityId: id, action: 'update', before, after: patch, actorId });
  return getPackage(x, id);
}

// ---------------------------------------------------------------------------
// Phát hành thẻ từ đơn hàng
// ---------------------------------------------------------------------------

/**
 * Bản Postgres của issueCardsForOrder — lát cắt đơn hàng gọi trong transaction của họ (truyền `x` là trx).
 * Khoá hàng spa_order trước khi đếm thẻ đã phát hành: hai lần gọi đồng thời không sinh thẻ trùng.
 */
export async function issueCardsForOrder(x: SpaExec, orderId: string, actorId: string): Promise<SpaCard[]> {
  const order = await first(
    x,
    sql<Row>`SELECT id, status, customer_id, ordered_at, created_at FROM spa_order WHERE id = ${orderId} FOR UPDATE`,
  );
  if (!order) throw notFound('Không tìm thấy đơn hàng để phát hành thẻ.');
  if (order.status === 'nhap') throw conflict('Đơn còn là nháp, chưa phát hành thẻ được.');
  if (order.status === 'huy') throw conflict('Đơn đã huỷ, không phát hành thẻ.');
  // SQLite xếp theo rowid (thứ tự chèn). Postgres: sort rồi cột ord (thứ tự chèn).
  const lines = await all(
    x,
    sql<{ id: string; package_id: string; name_snapshot: string; amount: number }>`
      SELECT id, package_id, name_snapshot, amount FROM spa_order_line
       WHERE order_id = ${orderId} AND kind = 'goi_lieu_trinh' AND package_id IS NOT NULL
       ORDER BY sort, ord`,
  );
  if (lines.length === 0) return [];
  const customerId = strOrNull(order.customer_id);
  if (!customerId) throw conflict('Đơn bán gói liệu trình phải gắn khách hàng, không bán cho khách lẻ.');

  const already = new Map<string, number>();
  for (const r of await all(
    x,
    sql<{ package_id: string; n: number }>`SELECT package_id, COUNT(*) AS n FROM spa_card WHERE order_id = ${orderId} GROUP BY package_id`,
  )) {
    already.set(r.package_id, int(r.n));
  }
  const seen = new Map<string, number>();
  const issuedIds: string[] = [];

  for (const line of lines) {
    const idx = seen.get(line.package_id) ?? 0;
    seen.set(line.package_id, idx + 1);
    if (idx < (already.get(line.package_id) ?? 0)) continue;

    const pkg = await first(x, sql<Row>`SELECT validity_days, unlimited FROM spa_package WHERE id = ${line.package_id}`);
    if (!pkg) throw notFound(`Không tìm thấy gói liệu trình của dòng đơn "${line.name_snapshot}".`);

    const issuedAt = strOrNull(order.ordered_at) ?? strOrNull(order.created_at) ?? nowIso();
    const validity = pkg.validity_days === null || pkg.validity_days === undefined ? null : int(pkg.validity_days);
    const expiresAt = validity && validity > 0 ? addDays(issuedAt, validity) : null;
    const cardId = uid();
    const code = await nextCodePg(x, 'card', cardCode);
    await sql`INSERT INTO spa_card (id, code, customer_id, package_id, order_id, value, paid, expires_at, status, created_at)
              VALUES (${cardId}, ${code}, ${customerId}, ${line.package_id}, ${orderId}, ${int(line.amount)},
                      ${order.status === 'da_thanh_toan' ? int(line.amount) : 0}, ${expiresAt}, 'active', ${issuedAt})`.execute(x);

    const unlimited = pkg.unlimited === true || int(pkg.unlimited) === 1;
    const svcs = await all(
      x,
      sql<{ service_id: string; sessions: number }>`SELECT service_id, sessions FROM spa_package_service WHERE package_id = ${line.package_id} ORDER BY ord`,
    );
    for (const s of svcs) {
      await sql`INSERT INTO spa_card_item (id, card_id, service_id, total, used)
                VALUES (${uid()}, ${cardId}, ${s.service_id}, ${unlimited ? 0 : int(s.sessions)}, 0)`.execute(x);
    }
    await auditPg(x, {
      entity: 'spa_card',
      entityId: cardId,
      action: 'issue',
      after: { code, order_id: orderId, package_id: line.package_id, value: int(line.amount), items: svcs.length, unlimited },
      actorId,
    });
    issuedIds.push(cardId);
  }
  const out: SpaCard[] = [];
  for (const id of issuedIds) out.push(await getCard(x, id));
  return out;
}

// ---------------------------------------------------------------------------
// Đọc thẻ
// ---------------------------------------------------------------------------

const CARD_SELECT = sql`
  SELECT c.id, c.code, c.customer_id, c.package_id, c.order_id, c.value, c.paid, c.expires_at,
         c.status, c.note, c.created_at,
         cu.full_name AS customer_name, cu.phone AS customer_phone,
         p.name AS package_name, p.unlimited::int AS unlimited,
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

export async function getCard(x: SpaExec, id: string): Promise<SpaCard> {
  const row = await first(x, sql<Row>`${CARD_SELECT} WHERE c.id = ${id}`);
  if (!row) throw notFound('Không tìm thấy thẻ liệu trình.');
  return toCard(row);
}

export async function listCards(x: SpaExec, q: SpaCardListQuery = {}): Promise<SpaCardList> {
  const conds: RawBuilder<unknown>[] = [];
  if (q.customer_id) conds.push(sql`c.customer_id = ${q.customer_id}`);
  if (q.status) conds.push(sql`c.status = ${q.status}`);
  if (q.q) {
    const like = `%${q.q}%`;
    conds.push(sql`(c.code ILIKE ${like} OR cu.full_name ILIKE ${like} OR cu.phone ILIKE ${like} OR p.name ILIKE ${like})`);
  }
  const where = conds.length ? sql`WHERE ${sql.join(conds, sql` AND `)}` : sql``;
  let items = (await all(x, sql<Row>`${CARD_SELECT} ${where}`)).map(toCard);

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

export async function cardItems(x: SpaExec, cardId: string): Promise<SpaCardItem[]> {
  // SQLite: ORDER BY s.name, i.rowid. Postgres: tie-break bằng cột ord (thứ tự chèn).
  const rows = await all(
    x,
    sql<Row>`SELECT i.id, i.card_id, i.service_id, i.total, i.used, i.legacy_code, s.name AS service_name
               FROM spa_card_item i
               LEFT JOIN spa_service s ON s.id = i.service_id
              WHERE i.card_id = ${cardId}
              ORDER BY s.name COLLATE "C" NULLS FIRST, i.ord`,
  );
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

export async function cardUsages(x: SpaExec, cardId: string): Promise<SpaCardUsage[]> {
  const rows = await all(
    x,
    sql<Row>`SELECT u.id, u.card_item_id, u.order_id, u.staff_id, u.seq, u.note, u.used_at,
                    u.voided_at, u.voided_by, u.void_reason,
                    s.name AS service_name, st.full_name AS staff_name, o.code AS order_code
               FROM spa_card_usage u
               JOIN spa_card_item i ON i.id = u.card_item_id
               LEFT JOIN spa_service s ON s.id = i.service_id
               LEFT JOIN spa_staff   st ON st.id = u.staff_id
               LEFT JOIN spa_order   o  ON o.id  = u.order_id
              WHERE i.card_id = ${cardId}
              ORDER BY u.used_at, u.seq`,
  );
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

export async function cardDetail(x: SpaExec, id: string): Promise<SpaCardDetail> {
  const card = await getCard(x, id);
  const usages = await cardUsages(x, id);
  return { ...card, items: await cardItems(x, id), usages, rhythm: rhythmOf(card, usages) };
}

// ---------------------------------------------------------------------------
// Trừ buổi
// ---------------------------------------------------------------------------

/**
 * Trừ buổi: 1 đơn tru_buoi 0đ + 1 dòng đơn và 1 spa_card_usage cho mỗi buổi, cùng một transaction.
 * Đơn/dòng đơn ghi thẳng ở đây (như bản SQLite) chứ không gọi lát cắt đơn hàng.
 */
export async function useCard(x: SpaExec, cardId: string, input: SpaCardUseInput, actorId: string): Promise<SpaCardUseResult> {
  const usedAt = strOrNull(input.used_at) ?? nowIso();

  // (0) Khoá thẻ trước mọi kiểm tra.
  const card = await first(x, sql<Row>`SELECT id, code, customer_id, status, expires_at FROM spa_card WHERE id = ${cardId} FOR UPDATE`);
  if (!card) throw notFound('Không tìm thấy thẻ liệu trình.');
  // Cùng thứ tự kiểm như SQLite: thẻ active mà quá hạn → lỗi hết hạn (route đánh dấu 'expired' sau khi cuộn lại).
  if (card.status === 'active' && isExpired(card.expires_at, usedAt)) throw conflict(CARD_EXPIRED_MSG);
  if (card.status !== 'active') throw conflict(`Thẻ đang ở trạng thái "${String(card.status)}", không trừ buổi được.`);

  const want = new Map<string, number>();
  for (const it of input.items) want.set(it.card_item_id, (want.get(it.card_item_id) ?? 0) + 1);

  // (1) Khoá các item theo id (thứ tự cố định), rồi kiểm trần theo thứ tự request như bản SQLite.
  const ids = [...want.keys()];
  const locked = await all(
    x,
    sql<Row>`SELECT i.id, i.total, i.used, i.service_id, s.name AS service_name
               FROM spa_card_item i LEFT JOIN spa_service s ON s.id = i.service_id
              WHERE i.card_id = ${cardId} AND i.id IN (${sql.join(ids)})
              ORDER BY i.id
              FOR UPDATE OF i`,
  );
  // Số thứ tự buổi lớn nhất đã cấp, KỂ CẢ buổi đã huỷ (mục 6.4) — đọc SAU khi đã khoá item nên hai lượt trừ cùng
  // item không thể cùng thấy một MAX.
  const maxSeqRows = await all(
    x,
    sql<{ card_item_id: string; max_seq: number }>`SELECT card_item_id, MAX(seq) AS max_seq FROM spa_card_usage
                                                    WHERE card_item_id IN (${sql.join(ids)}) GROUP BY card_item_id`,
  );
  const maxSeq = new Map(maxSeqRows.map((r) => [String(r.card_item_id), int(r.max_seq)]));
  const byId = new Map(locked.map((r) => [String(r.id), r]));
  const itemById = new Map<string, { id: string; total: number; used: number; service_id: string; service_name: string | null }>();
  for (const [itemId, n] of want) {
    const row = byId.get(itemId);
    if (!row) throw notFound('Dịch vụ cần trừ buổi không thuộc thẻ này.');
    const total = int(row.total);
    const used = int(row.used);
    if (total !== 0 && used + n > total) {
      throw conflict(
        `Dịch vụ "${strOrNull(row.service_name) ?? 'không rõ'}" chỉ còn ${Math.max(total - used, 0)} buổi, không trừ được ${n} buổi.`,
      );
    }
    itemById.set(itemId, { id: itemId, total, used, service_id: String(row.service_id), service_name: strOrNull(row.service_name) });
  }

  // (2) Đơn trừ buổi 0đ, đã thanh toán.
  const orderId = uid();
  const oCode = await nextCodePg(x, 'order', orderCode);
  await sql`INSERT INTO spa_order (id, code, customer_id, branch_id, kind, subtotal, discount, service_charge, vat,
              total, paid, debt, status, note, created_by, ordered_at)
            VALUES (${orderId}, ${oCode}, ${card.customer_id}, (SELECT branch_id FROM spa_customer WHERE id = ${card.customer_id}),
                    'tru_buoi', 0, 0, 0, 0, 0, 0, 0, 'da_thanh_toan', ${`Trừ buổi thẻ ${String(card.code)}`}, ${actorId}, ${usedAt})`.execute(x);

  const usages: SpaCardUseResult['usages'] = [];
  const lastSeq = new Map<string, number>();
  for (const it of input.items) {
    const item = itemById.get(it.card_item_id)!;
    // (3) tăng used CÓ ĐIỀU KIỆN; hàng đã khoá nên điều kiện chỉ là chốt chặn cuối.
    const bumped = await first(
      x,
      sql<{ used: number }>`UPDATE spa_card_item SET used = used + 1
                             WHERE id = ${item.id} AND (total = 0 OR used < total) RETURNING used`,
    );
    if (!bumped) throw conflict(`Dịch vụ "${item.service_name ?? 'không rõ'}" đã hết buổi.`);
    // seq = MAX(seq) của item (kể cả buổi đã huỷ) + 1; used là số buổi còn hiệu lực, hai số tách nhau.
    const seq = (lastSeq.get(item.id) ?? maxSeq.get(item.id) ?? 0) + 1;
    lastSeq.set(item.id, seq);
    const used = int(bumped.used);

    await sql`INSERT INTO spa_order_line (id, order_id, kind, service_id, card_item_id, name_snapshot,
                unit_price, qty, discount, amount, staff_id, note)
              VALUES (${uid()}, ${orderId}, 'tru_buoi', ${item.service_id}, ${item.id}, ${item.service_name ?? 'Buổi liệu trình'},
                      0, 1, 0, 0, ${it.staff_id}, ${strOrNull(it.note)})`.execute(x);
    const usageId = uid();
    await sql`INSERT INTO spa_card_usage (id, card_item_id, order_id, staff_id, seq, note, used_at)
              VALUES (${usageId}, ${item.id}, ${orderId}, ${it.staff_id}, ${seq}, ${strOrNull(it.note)}, ${usedAt})`.execute(x);

    // (4) trừ vật tư theo định mức trong CÙNG transaction (lát kho, khoá spa_stock sau spa_card_item đúng thứ tự).
    await consumeForService(x, { serviceId: item.service_id, qty: 1, refType: 'service_usage', refId: usageId, actorId });

    usages.push({ id: usageId, card_item_id: item.id, seq });
    await auditPg(x, {
      entity: 'spa_card_usage',
      entityId: usageId,
      action: 'use',
      before: { card_item_id: item.id, used: used - 1 },
      after: { card_item_id: item.id, used, seq, order_id: orderId, staff_id: it.staff_id },
      actorId,
    });
  }

  let status = String(card.status) as SpaCard['status'];
  if (await allSessionsUsed(x, cardId)) {
    await sql`UPDATE spa_card SET status = 'done' WHERE id = ${cardId}`.execute(x);
    status = 'done';
    await auditPg(x, { entity: 'spa_card', entityId: cardId, action: 'done', before: { status: 'active' }, after: { status: 'done' }, actorId });
  }

  if (strOrNull(input.appointment_id)) {
    await sql`UPDATE spa_appointment SET order_id = ${orderId} WHERE id = ${input.appointment_id ?? null}`.execute(x);
  }
  return { order_id: orderId, order_code: oCode, usages, card_status: status };
}

async function allSessionsUsed(x: SpaExec, cardId: string): Promise<boolean> {
  const rows = await all(x, sql<{ total: number; used: number }>`SELECT total, used FROM spa_card_item WHERE card_id = ${cardId}`);
  if (rows.length === 0) return false;
  if (rows.some((r) => int(r.total) === 0)) return false;
  return rows.every((r) => int(r.used) >= int(r.total));
}

/** Đánh dấu thẻ 'expired' nếu đang active mà quá hạn tại `at`. Route gọi sau khi useCard báo CARD_EXPIRED_MSG. */
export async function markCardExpiredIfDue(x: SpaExec, cardId: string, at: string | null, actorId: string): Promise<boolean> {
  const when = strOrNull(at) ?? nowIso();
  const pre = await first(x, sql<Row>`SELECT status, expires_at FROM spa_card WHERE id = ${cardId} FOR UPDATE`);
  if (!pre || pre.status !== 'active' || !isExpired(pre.expires_at, when)) return false;
  await sql`UPDATE spa_card SET status = 'expired' WHERE id = ${cardId} AND status = 'active'`.execute(x);
  await auditPg(x, { entity: 'spa_card', entityId: cardId, action: 'expire', before: { status: 'active' }, after: { status: 'expired' }, actorId });
  return true;
}

/**
 * Huỷ buổi đã trừ (không xoá): voided_* + giảm used + huỷ đơn trừ buổi khi không còn buổi sống.
 * Khoá theo thứ tự spa_order → spa_card → spa_card_item → buổi; đánh dấu huỷ có điều kiện nên chỉ một lần.
 */
export async function voidUsage(x: SpaExec, cardId: string, usageId: string, reason: string, actorId: string): Promise<SpaCardUsage> {
  const peek = await first(
    x,
    sql<Row>`SELECT u.order_id, u.card_item_id FROM spa_card_usage u
               JOIN spa_card_item i ON i.id = u.card_item_id
              WHERE u.id = ${usageId} AND i.card_id = ${cardId}`,
  );
  if (!peek) throw notFound('Không tìm thấy buổi cần huỷ trên thẻ này.');
  await sql`SELECT 1 FROM spa_order WHERE id = ${String(peek.order_id)} FOR UPDATE`.execute(x);
  await sql`SELECT 1 FROM spa_card WHERE id = ${cardId} FOR UPDATE`.execute(x);
  const item = await first(x, sql<{ used: number }>`SELECT used FROM spa_card_item WHERE id = ${String(peek.card_item_id)} FOR UPDATE`);
  const u = await first(x, sql<Row>`SELECT voided_at FROM spa_card_usage WHERE id = ${usageId} FOR UPDATE`);
  if (!u || !item) throw notFound('Không tìm thấy buổi cần huỷ trên thẻ này.');
  if (strOrNull(u.voided_at)) throw conflict('Buổi này đã được huỷ trước đó.');

  const at = nowIso();
  const why = reason.trim();
  const marked = await sql`UPDATE spa_card_usage SET voided_at = ${at}, voided_by = ${actorId}, void_reason = ${why}
                            WHERE id = ${usageId} AND voided_at IS NULL`.execute(x);
  if (affected(marked) !== 1) throw conflict('Buổi này đã được huỷ trước đó.');
  // used không bao giờ xuống dưới 0 — bất biến: used = số usage chưa voided_at.
  await sql`UPDATE spa_card_item SET used = GREATEST(used - 1, 0) WHERE id = ${String(peek.card_item_id)}`.execute(x);

  const live = await first(
    x,
    sql<{ n: number }>`SELECT COUNT(*) AS n FROM spa_card_usage WHERE order_id = ${String(peek.order_id)} AND voided_at IS NULL`,
  );
  if (int(live?.n) === 0) {
    await sql`UPDATE spa_order SET status = 'huy', cancelled_at = ${at}, cancelled_by = ${actorId},
                cancel_reason = ${`Huỷ buổi liệu trình: ${why}`}, updated_at = ${at}
              WHERE id = ${String(peek.order_id)}`.execute(x);
    await auditPg(x, { entity: 'spa_order', entityId: String(peek.order_id), action: 'void', after: { status: 'huy', reason: why }, actorId });
  }

  const reopened = await sql`UPDATE spa_card SET status = 'active' WHERE id = ${cardId} AND status = 'done'`.execute(x);
  if (affected(reopened) === 1) {
    await auditPg(x, { entity: 'spa_card', entityId: cardId, action: 'reopen', before: { status: 'done' }, after: { status: 'active' }, actorId });
  }

  await auditPg(x, {
    entity: 'spa_card_usage',
    entityId: usageId,
    action: 'void',
    before: { voided_at: null, used: int(item.used) },
    after: { voided_at: at, void_reason: why, used: Math.max(int(item.used) - 1, 0) },
    actorId,
  });
  const found = (await cardUsages(x, cardId)).find((v) => v.id === usageId);
  if (!found) throw notFound('Không tìm thấy buổi vừa huỷ.');
  return found;
}

export async function extendCard(x: SpaExec, cardId: string, expiresAt: string | null, reason: string | null, actorId: string): Promise<SpaCard> {
  const card = await first(x, sql<Row>`SELECT status, expires_at FROM spa_card WHERE id = ${cardId} FOR UPDATE`);
  if (!card) throw notFound('Không tìm thấy thẻ liệu trình.');
  if (card.status === 'revoked') throw conflict('Thẻ đã thu hồi, không gia hạn được.');
  const next = strOrNull(expiresAt);
  await sql`UPDATE spa_card SET expires_at = ${next} WHERE id = ${cardId}`.execute(x);
  if (card.status === 'expired' && !isExpired(next)) {
    await sql`UPDATE spa_card SET status = 'active' WHERE id = ${cardId}`.execute(x);
  }
  await auditPg(x, {
    entity: 'spa_card',
    entityId: cardId,
    action: 'extend',
    before: { expires_at: strOrNull(card.expires_at), status: card.status },
    after: { expires_at: next, reason: strOrNull(reason) },
    actorId,
  });
  return getCard(x, cardId);
}

export async function revokeCard(x: SpaExec, cardId: string, reason: string, actorId: string): Promise<SpaCard> {
  const card = await first(x, sql<Row>`SELECT status FROM spa_card WHERE id = ${cardId} FOR UPDATE`);
  if (!card) throw notFound('Không tìm thấy thẻ liệu trình.');
  if (card.status === 'revoked') throw conflict('Thẻ đã được thu hồi trước đó.');
  await sql`UPDATE spa_card SET status = 'revoked' WHERE id = ${cardId}`.execute(x);
  await auditPg(x, {
    entity: 'spa_card',
    entityId: cardId,
    action: 'revoke',
    before: { status: card.status },
    after: { status: 'revoked', reason: reason.trim() },
    actorId,
  });
  return getCard(x, cardId);
}

export async function unusedValue(x: SpaExec): Promise<SpaCardUnusedValue> {
  const cards = (await all(x, sql<Row>`${CARD_SELECT} WHERE c.status = 'active'`)).map(toCard);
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

export async function listPrepaidValues(x: SpaExec): Promise<SpaPrepaidValue[]> {
  return all(
    x,
    sql<SpaPrepaidValue>`SELECT id, name, face_value, sale_price, validity_days, status FROM spa_prepaid_value ORDER BY face_value, id`,
  );
}

export async function createPrepaidValue(x: SpaExec, input: SpaPrepaidValueInput, actorId: string): Promise<SpaPrepaidValue> {
  const id = uid();
  await sql`INSERT INTO spa_prepaid_value (id, name, face_value, sale_price, validity_days, status)
            VALUES (${id}, ${input.name.trim()}, ${int(input.face_value)}, ${int(input.sale_price)},
                    ${input.validity_days ?? null}, ${input.status ?? 'active'})`.execute(x);
  await auditPg(x, { entity: 'spa_prepaid_value', entityId: id, action: 'create', after: input, actorId });
  return (await listPrepaidValues(x)).find((v) => v.id === id)!;
}

export async function updatePrepaidValue(x: SpaExec, id: string, patch: Partial<SpaPrepaidValueInput>, actorId: string): Promise<SpaPrepaidValue> {
  const before = (await listPrepaidValues(x)).find((v) => v.id === id);
  if (!before) throw notFound('Không tìm thấy mệnh giá thẻ trả trước.');
  const sets: RawBuilder<unknown>[] = [];
  for (const f of ['name', 'face_value', 'sale_price', 'validity_days', 'status'] as const) {
    if (!(f in patch) || patch[f] === undefined) continue;
    const v = patch[f];
    sets.push(sql`${sql.ref(f)} = ${typeof v === 'string' ? v.trim() : (v ?? null)}`);
  }
  if (sets.length) await sql`UPDATE spa_prepaid_value SET ${sql.join(sets)} WHERE id = ${id}`.execute(x);
  await auditPg(x, { entity: 'spa_prepaid_value', entityId: id, action: 'update', before, after: patch, actorId });
  return (await listPrepaidValues(x)).find((v) => v.id === id)!;
}

const PREPAID_SELECT = sql`
  SELECT pc.id, pc.code, pc.customer_id, pc.value_id, pc.order_id, pc.face_value, pc.paid,
         pc.balance, pc.expires_at, pc.status, pc.created_at,
         cu.full_name AS customer_name, pv.name AS value_name
    FROM spa_prepaid_card pc
    LEFT JOIN spa_customer cu ON cu.id = pc.customer_id
    LEFT JOIN spa_prepaid_value pv ON pv.id = pc.value_id`;

export async function listPrepaidCards(x: SpaExec, q: { customer_id?: string; status?: string } = {}): Promise<SpaPrepaidCard[]> {
  const conds: RawBuilder<unknown>[] = [];
  if (q.customer_id) conds.push(sql`pc.customer_id = ${q.customer_id}`);
  if (q.status) conds.push(sql`pc.status = ${q.status}`);
  const where = conds.length ? sql`WHERE ${sql.join(conds, sql` AND `)}` : sql``;
  return all(x, sql<SpaPrepaidCard>`${PREPAID_SELECT} ${where} ORDER BY pc.created_at DESC, pc.code DESC`);
}

export async function getPrepaidCard(x: SpaExec, id: string): Promise<SpaPrepaidCard> {
  const row = await first(x, sql<SpaPrepaidCard>`${PREPAID_SELECT} WHERE pc.id = ${id}`);
  if (!row) throw notFound('Không tìm thấy thẻ trả trước.');
  return row;
}

export async function sellPrepaidCard(x: SpaExec, input: SpaPrepaidCardInput, actorId: string): Promise<SpaPrepaidCard> {
  const id = uid();
  const value = await first(x, sql<Row>`SELECT * FROM spa_prepaid_value WHERE id = ${input.value_id}`);
  if (!value) throw notFound('Không tìm thấy mệnh giá thẻ trả trước.');
  if (value.status !== 'active') throw conflict('Mệnh giá này đã ngừng bán.');
  if (!(await first(x, sql`SELECT 1 AS ok FROM spa_customer WHERE id = ${input.customer_id}`))) throw notFound('Không tìm thấy khách hàng.');
  const faceValue = int(value.face_value);
  const paid = input.paid === undefined ? int(value.sale_price) : int(input.paid);
  const validity = value.validity_days === null || value.validity_days === undefined ? null : int(value.validity_days);
  const createdAt = nowIso();
  const code = await nextCodePg(x, 'prepaid_card', prepaidCardCode);
  await sql`INSERT INTO spa_prepaid_card (id, code, customer_id, value_id, order_id, face_value, paid, balance,
              expires_at, status, created_at)
            VALUES (${id}, ${code}, ${input.customer_id}, ${input.value_id}, ${strOrNull(input.order_id)}, ${faceValue}, ${paid},
                    ${faceValue}, ${validity && validity > 0 ? addDays(createdAt, validity) : null}, 'active', ${createdAt})`.execute(x);
  await sql`INSERT INTO spa_prepaid_txn (id, card_id, amount, order_id, note, created_by, created_at)
            VALUES (${uid()}, ${id}, ${faceValue}, ${strOrNull(input.order_id)}, 'Nạp khi bán thẻ', ${actorId}, ${createdAt})`.execute(x);
  await auditPg(x, { entity: 'spa_prepaid_card', entityId: id, action: 'sell', after: { code, face_value: faceValue, paid }, actorId });
  return getPrepaidCard(x, id);
}

export async function prepaidTxns(x: SpaExec, cardId: string): Promise<SpaPrepaidTxn[]> {
  await getPrepaidCard(x, cardId);
  // SQLite: created_at, rowid. Postgres: cột ord (thứ tự chèn).
  const rows = await all(
    x,
    sql<Row>`SELECT t.id, t.card_id, t.amount, t.order_id, t.note, t.created_by, t.created_at, o.code AS order_code
               FROM spa_prepaid_txn t
               LEFT JOIN spa_order o ON o.id = t.order_id
              WHERE t.card_id = ${cardId}
              ORDER BY t.created_at, t.ord`,
  );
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
 * Dùng ví trả tiền: trừ số dư NGUYÊN TỬ có điều kiện đủ tiền (không đọc-rồi-SET), rồi ghi giao dịch âm + audit
 * trong cùng transaction. Hai lần tiêu đồng thời không bao giờ làm số dư âm.
 * CHỈ lát cắt đơn hàng gọi (order/pg.ts insertPayment), trong transaction ghi spa_payment 'tk_tra_truoc' — mục 6.2.
 */
export async function spendPrepaid(
  x: SpaExec,
  cardId: string,
  amount: number,
  orderId: string | null,
  actorId: string,
  note = 'Dùng ví trả đơn',
): Promise<{ card: SpaPrepaidCard; txn_id: string }> {
  const spend = int(amount);
  if (spend <= 0) throw new SpaCardError('Số tiền dùng ví phải lớn hơn 0.', 400);
  const now = nowIso();
  const upd = await first(
    x,
    sql<{ before: number; left: number }>`
      UPDATE spa_prepaid_card
         SET balance = balance - ${spend},
             status = CASE WHEN balance - ${spend} = 0 THEN 'used_up' ELSE 'active' END
       WHERE id = ${cardId} AND status = 'active' AND balance >= ${spend}
         AND (expires_at IS NULL OR expires_at >= ${now}::timestamptz)
      RETURNING balance + ${spend} AS before, balance AS left`,
  );
  if (!upd) {
    // Không trừ được: đọc lại để báo đúng lý do như bản SQLite.
    const card = await first(x, sql<Row>`SELECT status, expires_at, balance FROM spa_prepaid_card WHERE id = ${cardId}`);
    if (!card) throw notFound('Không tìm thấy thẻ trả trước.');
    if (card.status === 'active' && isExpired(card.expires_at, now)) throw conflict(PREPAID_EXPIRED_MSG);
    if (card.status !== 'active') throw conflict(`Thẻ trả trước đang "${String(card.status)}", không dùng được.`);
    const balance = int(card.balance);
    throw conflict(`Số dư ví chỉ còn ${balance}đ, không trả được ${spend}đ.`);
  }
  const balance = int(upd.before);
  const left = int(upd.left);
  const txnId = uid();
  await sql`INSERT INTO spa_prepaid_txn (id, card_id, amount, order_id, note, created_by, created_at)
            VALUES (${txnId}, ${cardId}, ${-spend}, ${orderId}, ${note}, ${actorId}, ${now})`.execute(x);
  await auditPg(x, {
    entity: 'spa_prepaid_card',
    entityId: cardId,
    action: 'spend',
    before: { balance },
    after: { balance: left, amount: -spend, order_id: orderId },
    actorId,
  });
  return { card: await getPrepaidCard(x, cardId), txn_id: txnId };
}

/**
 * Cộng tiền lại vào ví (đối ứng / hoàn phiếu 'tk_tra_truoc') — như bản SQLite. Cộng nguyên tử; ví 'used_up' về 'active'.
 * CHỈ lát cắt đơn hàng gọi, trong transaction ghi phiếu thu.
 */
export async function creditPrepaid(
  x: SpaExec,
  cardId: string,
  amount: number,
  orderId: string | null,
  actorId: string,
  note: string,
): Promise<{ card: SpaPrepaidCard; txn_id: string }> {
  const add = int(amount);
  if (add <= 0) throw new SpaCardError('Số tiền cộng lại ví phải lớn hơn 0.', 400);
  const upd = await first(
    x,
    sql<{ before: number; left: number; before_status: string; status: string }>`
      UPDATE spa_prepaid_card c
         SET balance = c.balance + ${add},
             status = CASE WHEN c.status = 'used_up' THEN 'active' ELSE c.status END
        FROM (SELECT id, status FROM spa_prepaid_card WHERE id = ${cardId}) o
       WHERE c.id = o.id
      RETURNING c.balance - ${add} AS before, c.balance AS left, o.status AS before_status, c.status`,
  );
  if (!upd) throw notFound('Không tìm thấy thẻ trả trước.');
  const txnId = uid();
  await sql`INSERT INTO spa_prepaid_txn (id, card_id, amount, order_id, note, created_by, created_at)
            VALUES (${txnId}, ${cardId}, ${add}, ${orderId}, ${note}, ${actorId}, ${nowIso()})`.execute(x);
  await auditPg(x, {
    entity: 'spa_prepaid_card',
    entityId: cardId,
    action: 'credit',
    before: { balance: int(upd.before), status: upd.before_status },
    after: { balance: int(upd.left), status: upd.status, amount: add, order_id: orderId },
    actorId,
  });
  return { card: await getPrepaidCard(x, cardId), txn_id: txnId };
}

/** Như bản SQLite: ví quá hạn mà còn 'active' thì chuyển 'expired' (không audit). */
export async function markPrepaidExpiredIfDue(x: SpaExec, cardId: string): Promise<boolean> {
  const pre = await first(x, sql<Row>`SELECT status, expires_at FROM spa_prepaid_card WHERE id = ${cardId} FOR UPDATE`);
  if (!pre || pre.status !== 'active' || !isExpired(pre.expires_at)) return false;
  await sql`UPDATE spa_prepaid_card SET status = 'expired' WHERE id = ${cardId} AND status = 'active'`.execute(x);
  return true;
}

// ---------------------------------------------------------------------------

export const cardPgImpl: PgImpl<CardOps> = {
  resolveActor,
  listPackages,
  getPackage,
  createPackage,
  updatePackage,
  issueCardsForOrder,
  getCard,
  listCards,
  cardItems,
  cardUsages,
  cardDetail,
  useCard,
  markCardExpiredIfDue,
  voidUsage,
  extendCard,
  revokeCard,
  unusedValue,
  listPrepaidValues,
  createPrepaidValue,
  updatePrepaidValue,
  listPrepaidCards,
  getPrepaidCard,
  sellPrepaidCard,
  prepaidTxns,
  markPrepaidExpiredIfDue,
};
