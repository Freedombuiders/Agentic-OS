// Lenxy SMP — bản Postgres của lát cắt Khách hàng. CÙNG hợp đồng với repo.ts (SQLite): mỗi hàm cùng tên, cùng
// tham số (x: SpaExec thay cho db), trả Promise của cùng kiểu. Ghép thành store ở store.ts.
// Xem docs/lenxy-smp/11-backend-postgres-s3.md mục 4–7.
//
// Khác bản SQLite (cố ý):
//   - Không hasTable: mọi bảng của lát cắt khác (đơn, thẻ, lịch, ví) đã có từ migration 0002, nên overview luôn partial=false.
//   - Thứ tự chữ (tên nhãn, nhóm, nhân viên) dùng COLLATE "C" để khớp so sánh nhị phân của SQLite, không theo locale DB.
//   - Mọi ghi có audit đều nằm trong CÙNG transaction của bindPg (inSpaTx).
//   - Hồ sơ đang sửa / đang gộp được khoá FOR UPDATE trước khi đọc để kiểm.
import { randomUUID } from 'node:crypto';
import { sql, type RawBuilder } from 'kysely';
import {
  spaIsValidPhone,
  spaNormPhone,
  type SpaCustomer,
  type SpaCustomerApptBrief,
  type SpaCustomerCardBrief,
  type SpaCustomerInput,
  type SpaCustomerListItem,
  type SpaCustomerListQueryParsed,
  type SpaCustomerMergeResult,
  type SpaCustomerOverview,
  type SpaCustomerPatch,
  type SpaList,
  type SpaMedicalRecord,
  type SpaMedicalRecordInput,
  type SpaPhoneCheck,
  type SpaPhoto,
  type SpaPhotoInput,
  type SpaTag,
  type SpaTimelineItem,
} from '@aios/shared';
import type { PgImpl } from '../db/bind.js';
import { parseYmd } from '../db/codec.js';
import { nextCodePg, pgError, PG_FK_VIOLATION, PG_UNIQUE_VIOLATION, type SpaExec } from '../db/pg.js';
import { auditPg } from '../db/shared-pg.js';
import { customerCode } from '../ids.js';
import {
  customerWritableColumns,
  daysSince,
  MEDICAL_FIELDS,
  MERGE_TABLES,
  norm,
  SPA_REVISIT_DAYS,
  SpaError,
  todoOf,
  WRITABLE,
  type SpaActorRef,
  type SpaCustomerMeta,
} from './repo.js';
import type { CustomerOps } from './store.js';

type Row = Record<string, unknown>;

/** Chuỗi rỗng ở ô tuỳ chọn lưu thành NULL — cùng luật cell() của repo.ts. */
function cell(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

/** Sắp chữ theo byte như SQLite. */
const byText = (col: string): RawBuilder<unknown> => sql`${sql.ref(col)} COLLATE "C"`;

// ---------- nhãn ----------

async function tagsOf(x: SpaExec, customerId: string): Promise<SpaTag[]> {
  return x
    .selectFrom('spa_customer_tag as ct')
    .innerJoin('spa_tag as t', 't.id', 'ct.tag_id')
    .select(['t.id', 't.name'])
    .where('ct.customer_id', '=', customerId)
    .orderBy(byText('t.name'))
    .execute();
}

/** Nhãn của nhiều khách trong một truy vấn (danh sách). */
async function tagsOfMany(x: SpaExec, ids: string[]): Promise<Map<string, SpaTag[]>> {
  const out = new Map<string, SpaTag[]>();
  if (!ids.length) return out;
  const rows = await x
    .selectFrom('spa_customer_tag as ct')
    .innerJoin('spa_tag as t', 't.id', 'ct.tag_id')
    .select(['ct.customer_id', 't.id', 't.name'])
    .where('ct.customer_id', 'in', ids)
    .orderBy(byText('t.name'))
    .execute();
  for (const r of rows) {
    const list = out.get(r.customer_id) ?? [];
    list.push({ id: r.id, name: r.name });
    out.set(r.customer_id, list);
  }
  return out;
}

/** Gắn nhãn theo TÊN; tên chưa có thì tạo. Trùng tên (không phân biệt hoa thường) do unique index lower(name) chặn. */
async function setTags(x: SpaExec, customerId: string, names: string[]): Promise<void> {
  const clean = [...new Set(names.map((n) => String(n).trim()).filter(Boolean))];
  await x.deleteFrom('spa_customer_tag').where('customer_id', '=', customerId).execute();
  for (const name of clean) {
    await sql`INSERT INTO spa_tag (id, name) VALUES (${randomUUID()}, ${name}) ON CONFLICT ((lower(name))) DO NOTHING`.execute(x);
    const tag = await x
      .selectFrom('spa_tag')
      .select('id')
      .where(sql<boolean>`lower(name) = lower(${name})`)
      .executeTakeFirstOrThrow();
    await x
      .insertInto('spa_customer_tag')
      .values({ customer_id: customerId, tag_id: tag.id })
      .onConflict((oc) => oc.doNothing())
      .execute();
  }
}

// ---------- đọc hồ sơ ----------

/** c.* + tên nhóm/nguồn/NV phụ trách. Parser driver đã đổi date → "YYYY-MM-DD", timestamptz → ISO +07:00. */
function customerSelect(x: SpaExec) {
  return x
    .selectFrom('spa_customer as c')
    .leftJoin('spa_customer_group as g', 'g.id', 'c.group_id')
    .leftJoin('spa_customer_source as s', 's.id', 'c.source_id')
    .leftJoin('spa_staff as st', 'st.id', 'c.owner_staff_id')
    .selectAll('c')
    .select(['g.name as group_name', 's.name as source_name', 'st.full_name as owner_staff_name']);
}

export async function getCustomer(x: SpaExec, id: string, opts: { withDeleted?: boolean } = {}): Promise<SpaCustomer> {
  const row = (await customerSelect(x).where('c.id', '=', id).executeTakeFirst()) as Row | undefined;
  if (!row) throw new SpaError('not_found', 'Không tìm thấy khách hàng.', 404);
  if (row.deleted_at && !opts.withDeleted) throw new SpaError('not_found', 'Hồ sơ khách đã bị xoá.', 404);
  return { ...(row as unknown as SpaCustomer), tags: await tagsOf(x, id) };
}

/** Khoá hàng khách đến hết transaction (sửa, gộp) rồi mới đọc để kiểm. */
async function lockCustomers(x: SpaExec, ids: string[]): Promise<void> {
  await x.selectFrom('spa_customer').select('id').where('id', 'in', ids).orderBy('id').forUpdate().execute();
}

export async function findByPhone(x: SpaExec, phone: string, excludeId?: string): Promise<SpaCustomer | null> {
  const p = spaNormPhone(phone);
  if (!p) return null;
  let qb = customerSelect(x).where('c.phone', '=', p).where('c.deleted_at', 'is', null);
  if (excludeId) qb = qb.where('c.id', '<>', excludeId);
  const row = (await qb.limit(1).executeTakeFirst()) as Row | undefined;
  return row ? { ...(row as unknown as SpaCustomer), tags: await tagsOf(x, String(row.id)) } : null;
}

export async function checkPhone(x: SpaExec, raw: string, excludeId?: string): Promise<SpaPhoneCheck> {
  const phone = spaNormPhone(raw);
  return { phone, valid: spaIsValidPhone(raw), duplicate: await findByPhone(x, phone, excludeId) };
}

// ---------- danh sách ----------

/** Tổng hợp đơn chưa huỷ theo khách — cùng định nghĩa aggParts() của repo.ts. */
const ORDER_AGG = sql`LEFT JOIN (
    SELECT customer_id,
           SUM(total) AS total_spend, SUM(paid) AS paid_total, SUM(debt) AS debt,
           COUNT(*) AS order_count, MAX(ordered_at) AS last_visit_at, MIN(ordered_at) AS first_visit_at
    FROM spa_order WHERE status <> 'huy' AND customer_id IS NOT NULL
    GROUP BY customer_id) o ON o.customer_id = c.id`;
const CARD_AGG = sql`LEFT JOIN (
    SELECT customer_id, COUNT(*) AS active_card_count
    FROM spa_card WHERE status = 'active' GROUP BY customer_id) k ON k.customer_id = c.id`;

export async function listCustomers(x: SpaExec, p: SpaCustomerListQueryParsed): Promise<SpaList<SpaCustomerListItem>> {
  const where: RawBuilder<unknown>[] = [sql`c.deleted_at IS NULL`];
  if (p.group_id) where.push(sql`c.group_id = ${p.group_id}`);
  if (p.source_id) where.push(sql`c.source_id = ${p.source_id}`);
  if (p.owner_staff_id) where.push(sql`c.owner_staff_id = ${p.owner_staff_id}`);
  if (p.has_debt) where.push(sql`COALESCE(o.debt, 0) > 0`);
  if (p.has_active_card) where.push(sql`COALESCE(k.active_card_count, 0) > 0`);
  if (p.no_visit_days) {
    // Lượt gặp gần nhất, chưa có thì lấy ngày tạo hồ sơ làm mốc.
    where.push(sql`now() - COALESCE(o.last_visit_at, c.created_at) >= make_interval(days => ${p.no_visit_days}::int)`);
  }
  if (p.new_days) where.push(sql`now() - c.created_at <= make_interval(days => ${p.new_days}::int)`);

  // ORDER BY chỉ để thứ tự trước khi sắp ở JS ổn định (SQLite trả theo thứ tự chèn).
  let rows = (
    await sql<Row>`
      SELECT c.*, g.name AS group_name, s.name AS source_name, st.full_name AS owner_staff_name,
             COALESCE(o.total_spend, 0) AS total_spend, COALESCE(o.debt, 0) AS debt,
             COALESCE(o.order_count, 0) AS visit_count, o.last_visit_at,
             COALESCE(k.active_card_count, 0) AS active_card_count
      FROM spa_customer c
      LEFT JOIN spa_customer_group  g  ON g.id  = c.group_id
      LEFT JOIN spa_customer_source s  ON s.id  = c.source_id
      LEFT JOIN spa_staff           st ON st.id = c.owner_staff_id
      ${ORDER_AGG}
      ${CARD_AGG}
      WHERE ${sql.join(where, sql` AND `)}
      ORDER BY c.created_at, c.code`.execute(x)
  ).rows;

  // Tìm kiếm bỏ dấu ở JS như bản SQLite (không dùng extension unaccent).
  const needle = norm(String(p.q ?? ''));
  if (needle) {
    const digits = needle.replace(/\D/g, '');
    rows = rows.filter((r) => {
      const hay = norm([r.full_name, r.code, r.code2, r.email, r.facebook].filter(Boolean).join(' '));
      if (hay.includes(needle)) return true;
      return digits.length >= 3 && String(r.phone ?? '').includes(digits);
    });
  }

  const cmp: Record<string, (a: Row, b: Row) => number> = {
    name: (a, b) => String(a.full_name).localeCompare(String(b.full_name), 'vi'),
    spend: (a, b) => Number(b.total_spend) - Number(a.total_spend),
    debt: (a, b) => Number(b.debt) - Number(a.debt),
    last_visit: (a, b) => String(b.last_visit_at ?? '').localeCompare(String(a.last_visit_at ?? '')),
    recent: (a, b) => String(b.updated_at).localeCompare(String(a.updated_at)),
  };
  rows.sort(cmp[p.sort ?? 'recent'] ?? cmp.recent!);

  const total = rows.length;
  const size = p.size || 20;
  const page = Math.max(1, Math.min(p.page || 1, Math.max(1, Math.ceil(total / size))));
  const slice = rows.slice((page - 1) * size, page * size);
  const tags = await tagsOfMany(x, slice.map((r) => String(r.id)));

  const items: SpaCustomerListItem[] = slice.map((r) => {
    const debt = Number(r.debt ?? 0);
    const lastVisit = (r.last_visit_at as string | null) ?? null;
    return {
      ...(r as unknown as SpaCustomer),
      tags: tags.get(String(r.id)) ?? [],
      debt,
      total_spend: Number(r.total_spend ?? 0),
      visit_count: Number(r.visit_count ?? 0),
      last_visit_at: lastVisit,
      active_card_count: Number(r.active_card_count ?? 0),
      todo: todoOf(debt, lastVisit, String(r.created_at)),
    };
  });
  return { items, total, page, size };
}

// ---------- tạo / sửa ----------

function duplicatePhone(phone: string, dup?: SpaCustomer | null): SpaError {
  return dup
    ? new SpaError('duplicate_phone', `Số ${phone} đã thuộc về khách ${dup.full_name} (${dup.code}).`, 409, 'phone', { customer: dup })
    : new SpaError('duplicate_phone', 'Số điện thoại đã có trong hệ thống.', 409, 'phone');
}

/** Lỗi ràng buộc Postgres khi ghi hồ sơ → lỗi nghiệp vụ cùng khuôn bản SQLite. */
function mapCustomerWriteError(err: unknown, phone: string): never {
  const pe = pgError(err);
  // Hai request cùng số điện thoại có thể cùng qua bước kiểm trùng; unique index partial chặn người đến sau.
  if (pe?.code === PG_UNIQUE_VIOLATION && pe.constraint === 'spa_customer_phone_uq') throw duplicatePhone(phone);
  if (pe?.code === PG_FK_VIOLATION) throw new SpaError('invalid', 'Nhóm, nguồn, chi nhánh hoặc nhân viên không tồn tại.', 422);
  throw err;
}

/** Ngày sinh phải là ngày lịch thật (cột date). SQLite nhận chuỗi bất kỳ; ở đây báo 422 thay vì lỗi 500. */
function checkBirthday(c: Row): void {
  if (!('birthday' in c)) return;
  const bd = parseYmd(c.birthday as string | null | undefined);
  if (!bd.ok) throw new SpaError('invalid', 'Ngày sinh phải theo dạng YYYY-MM-DD.', 422, 'birthday');
  c.birthday = bd.value;
}

export async function createCustomer(x: SpaExec, body: SpaCustomerInput, actor: SpaActorRef): Promise<SpaCustomer> {
  const phone = spaNormPhone(body.phone);
  if (!spaIsValidPhone(phone)) throw new SpaError('invalid', 'Số điện thoại không hợp lệ.', 422, 'phone');
  try {
    // Chống trùng ngay trong transaction; unique index là chốt cuối khi hai request chạy song song.
    const dup = await findByPhone(x, phone);
    if (dup) throw duplicatePhone(phone, dup);
    const c = customerWritableColumns({ ...body, phone } as Record<string, unknown>);
    if (!c.full_name) throw new SpaError('invalid', 'Chưa nhập tên khách.', 422, 'full_name');
    checkBirthday(c);
    const id = randomUUID();
    const code = await nextCodePg(x, 'customer', customerCode);
    await x
      .insertInto('spa_customer')
      .values({ id, code, ...(c as Record<string, string | null>), full_name: String(c.full_name), phone })
      .execute();
    if (body.tags) await setTags(x, id, body.tags);
    const created = await getCustomer(x, id);
    await auditPg(x, { entity: 'spa_customer', entityId: id, action: 'create', after: created, actorId: actor.actorId, ip: actor.ip });
    return created;
  } catch (err) {
    if (err instanceof SpaError) throw err;
    return mapCustomerWriteError(err, phone);
  }
}

export async function updateCustomer(x: SpaExec, id: string, body: SpaCustomerPatch, actor: SpaActorRef): Promise<SpaCustomer> {
  await lockCustomers(x, [id]);
  const before = await getCustomer(x, id); // ném 404 nếu hồ sơ không tồn tại hoặc đã xoá
  const c = customerWritableColumns(body as Record<string, unknown>);
  const phone = typeof c.phone === 'string' ? c.phone : '';
  try {
    if (typeof c.phone === 'string') {
      if (!spaIsValidPhone(c.phone)) throw new SpaError('invalid', 'Số điện thoại không hợp lệ.', 422, 'phone');
      const dup = await findByPhone(x, c.phone, id);
      if (dup) throw duplicatePhone(c.phone, dup);
    }
    checkBirthday(c);
    await x
      .updateTable('spa_customer')
      .set({ ...(c as Record<string, string | null>), updated_at: sql`now()` } as never)
      .where('id', '=', id)
      .execute();
    if (body.tags) await setTags(x, id, body.tags);
    const after = await getCustomer(x, id);
    await auditPg(x, { entity: 'spa_customer', entityId: id, action: 'update', before, after, actorId: actor.actorId, ip: actor.ip });
    return after;
  } catch (err) {
    if (err instanceof SpaError) throw err;
    return mapCustomerWriteError(err, phone);
  }
}

// ---------- hồ sơ 360 ----------

async function activeCards(x: SpaExec, customerId: string): Promise<SpaCustomerCardBrief[]> {
  const r = await sql<SpaCustomerCardBrief>`
    SELECT ca.id, ca.code, p.name AS package_name, ca.status,
           COALESCE((SELECT SUM(total) FROM spa_card_item WHERE card_id = ca.id), 0) AS total_sessions,
           COALESCE((SELECT SUM(used)  FROM spa_card_item WHERE card_id = ca.id), 0) AS used_sessions,
           ca.value, ca.paid, ca.expires_at
    FROM spa_card ca
    LEFT JOIN spa_package p ON p.id = ca.package_id
    WHERE ca.customer_id = ${customerId} AND ca.status = 'active'
    ORDER BY ca.created_at DESC`.execute(x);
  return r.rows;
}

async function upcomingAppointments(x: SpaExec, customerId: string): Promise<SpaCustomerApptBrief[]> {
  return (await x
    .selectFrom('spa_appointment')
    .select(['id', 'code', 'start_at', 'end_at', 'status', 'kind', 'note'])
    .where('customer_id', '=', customerId)
    .where('start_at', '>=', sql<string>`now()`)
    .where('status', 'not in', ['huy', 'khong_den'])
    .orderBy('start_at')
    .limit(10)
    .execute()) as unknown as SpaCustomerApptBrief[];
}

async function prepaidBalance(x: SpaExec, customerId: string): Promise<number> {
  // TODO(mục 6 của 11-backend-postgres-s3.md): ví trả trước — giữ nguyên cách cộng balance như bản SQLite.
  const r = await sql<{ s: number }>`
    SELECT COALESCE(SUM(balance), 0) AS s FROM spa_prepaid_card WHERE customer_id = ${customerId} AND status = 'active'`.execute(x);
  return Number(r.rows[0]?.s ?? 0);
}

export async function customerOverview(x: SpaExec, id: string): Promise<SpaCustomerOverview> {
  const customer = await getCustomer(x, id);
  const row =
    (
      await sql<Row>`
        SELECT COALESCE(o.total_spend, 0) AS total_spend, COALESCE(o.paid_total, 0) AS paid_total,
               COALESCE(o.debt, 0) AS debt, COALESCE(o.order_count, 0) AS order_count,
               o.last_visit_at, o.first_visit_at
        FROM spa_customer c ${ORDER_AGG} WHERE c.id = ${id}`.execute(x)
    ).rows[0] ?? {};

  const cards = await activeCards(x, id);
  const totalSpend = Number(row.total_spend ?? 0);
  const orderCount = Number(row.order_count ?? 0);
  const lastVisit = (row.last_visit_at as string | null) ?? null;
  const debt = Number(row.debt ?? 0);

  return {
    customer,
    total_spend: totalSpend,
    paid_total: Number(row.paid_total ?? 0),
    debt,
    order_count: orderCount,
    visit_count: orderCount,
    first_visit_at: (row.first_visit_at as string | null) ?? null,
    last_visit_at: lastVisit,
    days_since_visit: daysSince(lastVisit),
    avg_order_value: orderCount > 0 ? Math.round(totalSpend / orderCount) : 0,
    session_total: cards.reduce((s, c) => s + Number(c.total_sessions ?? 0), 0),
    session_used: cards.reduce((s, c) => s + Number(c.used_sessions ?? 0), 0),
    active_cards: cards,
    upcoming_appointments: await upcomingAppointments(x, id),
    prepaid_balance: await prepaidBalance(x, id),
    todo: todoOf(debt, lastVisit, customer.created_at),
    // Mọi bảng đã có trên Postgres nên số luôn là thật.
    partial: false,
  };
}

// ---------- hành trình ----------

export async function customerTimeline(
  x: SpaExec,
  id: string,
  p: { page?: number; size?: number } = {},
): Promise<SpaList<SpaTimelineItem>> {
  await getCustomer(x, id);
  const out: SpaTimelineItem[] = [];

  const orders = await sql<Row>`
    SELECT id, code, total, debt, status, ordered_at, note, kind FROM spa_order
    WHERE customer_id = ${id} ORDER BY ordered_at DESC LIMIT 500`.execute(x);
  for (const r of orders.rows) {
    out.push({
      id: `order:${String(r.id)}`,
      kind: 'order',
      at: String(r.ordered_at),
      title: r.kind === 'tru_buoi' ? `Trừ buổi · ${String(r.code)}` : `Đơn hàng ${String(r.code)}`,
      detail: String(r.status ?? ''),
      amount: Number(r.total ?? 0),
      ref_id: String(r.id),
      staff_name: null,
    });
  }

  const payments = await sql<Row>`
    SELECT pm.id, pm.code, pm.amount, pm.method, pm.paid_at FROM spa_payment pm
    JOIN spa_order o ON o.id = pm.order_id
    WHERE o.customer_id = ${id} ORDER BY pm.paid_at DESC LIMIT 500`.execute(x);
  for (const r of payments.rows) {
    out.push({
      id: `payment:${String(r.id)}`,
      kind: 'payment',
      at: String(r.paid_at),
      title: Number(r.amount) < 0 ? `Hoàn tiền ${String(r.code)}` : `Thu tiền ${String(r.code)}`,
      detail: String(r.method ?? ''),
      amount: Number(r.amount ?? 0),
      ref_id: String(r.id),
      staff_name: null,
    });
  }

  const sessions = await sql<Row>`
    SELECT u.id, u.seq, u.used_at, u.voided_at, u.note, ca.code AS card_code,
           sv.name AS service_name, st.full_name AS staff_name
    FROM spa_card_usage u
    JOIN spa_card_item ci ON ci.id = u.card_item_id
    JOIN spa_card ca ON ca.id = ci.card_id
    LEFT JOIN spa_service sv ON sv.id = ci.service_id
    LEFT JOIN spa_staff st ON st.id = u.staff_id
    WHERE ca.customer_id = ${id} ORDER BY u.used_at DESC LIMIT 500`.execute(x);
  for (const r of sessions.rows) {
    out.push({
      id: `session:${String(r.id)}`,
      kind: 'session',
      at: String(r.used_at),
      title: `Buổi ${String(r.seq)} · ${String(r.service_name ?? r.card_code ?? '')}`.trim(),
      detail: r.voided_at ? 'Đã huỷ buổi' : ((r.note as string | null) ?? null),
      amount: null,
      ref_id: String(r.id),
      staff_name: (r.staff_name as string | null) ?? null,
    });
  }

  const appts = await sql<Row>`
    SELECT id, code, start_at, status, kind, note FROM spa_appointment
    WHERE customer_id = ${id} ORDER BY start_at DESC LIMIT 500`.execute(x);
  for (const r of appts.rows) {
    out.push({
      id: `appointment:${String(r.id)}`,
      kind: 'appointment',
      at: String(r.start_at),
      title: `Lịch hẹn ${String(r.code)}`,
      detail: `${String(r.kind ?? '')} · ${String(r.status ?? '')}`,
      amount: null,
      ref_id: String(r.id),
      staff_name: null,
    });
  }

  const photos = await sql<Row>`
    SELECT ph.id, ph.phase, ph.region, ph.taken_at, ph.url, st.full_name AS staff_name
    FROM spa_photo ph LEFT JOIN spa_staff st ON st.id = ph.created_by
    WHERE ph.customer_id = ${id} ORDER BY ph.taken_at DESC LIMIT 500`.execute(x);
  for (const r of photos.rows) {
    out.push({
      id: `photo:${String(r.id)}`,
      kind: 'photo',
      at: String(r.taken_at),
      title: r.phase === 'sau' ? 'Ảnh sau' : 'Ảnh trước',
      detail: (r.region as string | null) ?? null,
      amount: null,
      ref_id: String(r.url),
      staff_name: (r.staff_name as string | null) ?? null,
    });
  }

  const cus = await x.selectFrom('spa_customer').select(['note', 'created_at']).where('id', '=', id).executeTakeFirst();
  if (cus?.note) {
    out.push({
      id: `note:${id}`,
      kind: 'note',
      at: String(cus.created_at),
      title: 'Ghi chú hồ sơ',
      detail: String(cus.note),
      amount: null,
      ref_id: id,
      staff_name: null,
    });
  }

  out.sort((a, b) => b.at.localeCompare(a.at));
  const size = Math.min(Math.max(Number(p.size) || 30, 1), 200);
  const total = out.length;
  const page = Math.max(1, Math.min(Number(p.page) || 1, Math.max(1, Math.ceil(total / size))));
  return { items: out.slice((page - 1) * size, page * size), total, page, size };
}

// ---------- hồ sơ y tế ----------

export async function getMedical(x: SpaExec, customerId: string): Promise<SpaMedicalRecord> {
  await getCustomer(x, customerId);
  const row = await x.selectFrom('spa_medical_record').selectAll().where('customer_id', '=', customerId).executeTakeFirst();
  if (row) return row as unknown as SpaMedicalRecord;
  // Chưa có hồ sơ y tế thì trả bản rỗng để web khỏi phải xử lý 404.
  return {
    customer_id: customerId,
    conditions: null, allergies: null, current_need: null, consult_guidance: null,
    consult_target: null, symptoms: null, extra: null,
    updated_at: '',
  };
}

/** Ghi hồ sơ y tế, không audit — dùng bên trong saveMedical và mergeCustomers. */
async function saveMedicalRow(x: SpaExec, customerId: string, body: SpaMedicalRecordInput): Promise<SpaMedicalRecord> {
  await getCustomer(x, customerId);
  const values: Record<string, string | null> = {};
  for (const f of MEDICAL_FIELDS) values[f] = cell((body as Record<string, unknown>)[f]);
  await x
    .insertInto('spa_medical_record')
    .values({ customer_id: customerId, ...values, updated_at: sql`now()` } as never)
    .onConflict((oc) => oc.column('customer_id').doUpdateSet({ ...values, updated_at: sql`now()` } as never))
    .execute();
  return getMedical(x, customerId);
}

export async function saveMedical(
  x: SpaExec,
  customerId: string,
  body: SpaMedicalRecordInput,
  actor: SpaActorRef,
): Promise<SpaMedicalRecord> {
  const before = await getMedical(x, customerId);
  const after = await saveMedicalRow(x, customerId, body);
  await auditPg(x, { entity: 'spa_medical_record', entityId: customerId, action: 'update', before, after, actorId: actor.actorId, ip: actor.ip });
  return after;
}

// ---------- ảnh trước/sau ----------

export async function listPhotos(x: SpaExec, customerId: string): Promise<SpaPhoto[]> {
  await getCustomer(x, customerId);
  return (await x
    .selectFrom('spa_photo')
    .selectAll()
    .where('customer_id', '=', customerId)
    .orderBy('taken_at', 'desc')
    .execute()) as unknown as SpaPhoto[];
}

export async function addPhoto(
  x: SpaExec,
  customerId: string,
  body: SpaPhotoInput,
  actorStaffId: string | null,
  actor: SpaActorRef,
): Promise<SpaPhoto> {
  await getCustomer(x, customerId);
  const id = randomUUID();
  try {
    await x
      .insertInto('spa_photo')
      .values({
        id,
        customer_id: customerId,
        card_usage_id: cell(body.card_usage_id),
        phase: body.phase ?? null,
        region: cell(body.region),
        url: body.url,
        taken_at: body.taken_at || new Date().toISOString(),
        created_by: actorStaffId,
      })
      .execute();
  } catch (err) {
    const pe = pgError(err);
    // Khác SQLite: card_usage_id / created_by có khoá ngoại, taken_at là timestamptz thật.
    if (pe?.code === PG_FK_VIOLATION) throw new SpaError('invalid', 'Buổi dùng thẻ hoặc nhân viên không tồn tại.', 422, 'card_usage_id');
    if (pe?.code === '22007' || pe?.code === '22008') throw new SpaError('invalid', 'Thời điểm chụp không hợp lệ.', 422, 'taken_at');
    throw err;
  }
  const photo = (await x.selectFrom('spa_photo').selectAll().where('id', '=', id).executeTakeFirstOrThrow()) as unknown as SpaPhoto;
  await auditPg(x, { entity: 'spa_photo', entityId: id, action: 'create', after: photo, actorId: actor.actorId, ip: actor.ip });
  return photo;
}

// ---------- gộp hồ sơ trùng ----------

export async function mergeCustomers(
  x: SpaExec,
  keepId: string,
  mergeId: string,
  actor: SpaActorRef,
): Promise<SpaCustomerMergeResult> {
  if (!keepId || !mergeId || keepId === mergeId) throw new SpaError('invalid', 'Chọn hai hồ sơ khác nhau để gộp.', 422);
  // Khoá cả hai hồ sơ theo thứ tự id: hai lệnh gộp chéo nhau không deadlock, và không ai sửa giữa chừng.
  await lockCustomers(x, [keepId, mergeId]);
  const keep = await getCustomer(x, keepId);
  const gone = await getCustomer(x, mergeId);
  const moved: Record<string, number> = {};

  for (const t of MERGE_TABLES) {
    const r = await sql`UPDATE ${sql.table(t)} SET customer_id = ${keepId} WHERE customer_id = ${mergeId}`.execute(x);
    moved[t] = Number(r.numAffectedRows ?? 0);
  }
  // Nhãn: gộp tập hợp, bỏ trùng.
  await sql`INSERT INTO spa_customer_tag (customer_id, tag_id)
            SELECT ${keepId}, tag_id FROM spa_customer_tag WHERE customer_id = ${mergeId}
            ON CONFLICT DO NOTHING`.execute(x);
  await x.deleteFrom('spa_customer_tag').where('customer_id', '=', mergeId).execute();

  // Hồ sơ y tế: chỉ lấp ô nào hồ sơ giữ lại đang trống, không ghi đè thông tin đã có.
  const goneMed = (await x.selectFrom('spa_medical_record').selectAll().where('customer_id', '=', mergeId).executeTakeFirst()) as
    | Row
    | undefined;
  if (goneMed) {
    const keepMed = await getMedical(x, keepId);
    // saveMedicalRow ghi CẢ bản ghi (ô thiếu trong body thành NULL), nên truyền đủ mọi ô: ô đang có của hồ sơ giữ lại
    // giữ nguyên, chỉ ô trống mới lấy giá trị hồ sơ bị gộp.
    const merged: Record<string, string | null> = {};
    let filled = false;
    for (const f of MEDICAL_FIELDS) {
      const cur = (keepMed as unknown as Row)[f] as string | null;
      if (!cur && goneMed[f]) {
        merged[f] = String(goneMed[f]);
        filled = true;
      } else merged[f] = cur ?? null;
    }
    if (filled || !keepMed.updated_at) await saveMedicalRow(x, keepId, merged as SpaMedicalRecordInput);
    await x.deleteFrom('spa_medical_record').where('customer_id', '=', mergeId).execute();
  }

  // Lấp các ô trống của hồ sơ giữ lại bằng dữ liệu hồ sơ bị gộp.
  const fillable = WRITABLE.filter((f) => f !== 'phone' && f !== 'full_name' && f !== 'note');
  const patch: Row = {};
  for (const f of fillable) {
    const cur = (keep as unknown as Row)[f];
    const old = (gone as unknown as Row)[f];
    if (!cur && old) patch[f] = old;
  }
  const noteParts = [keep.note, gone.note ? `— Gộp từ "${gone.full_name}" (${gone.phone}): ${gone.note}` : ''].filter(Boolean);
  if (noteParts.length) patch.note = noteParts.join('\n');
  if (!keep.code2 && gone.code2) patch.code2 = gone.code2;

  // Xoá mềm hồ sơ bị gộp TRƯỚC khi ghi hồ sơ giữ lại (unique partial trên phone chỉ xét bản ghi chưa xoá).
  await x
    .updateTable('spa_customer')
    .set({ deleted_at: sql`now()`, updated_at: sql`now()` } as never)
    .where('id', '=', mergeId)
    .execute();
  if (Object.keys(patch).length) {
    await x
      .updateTable('spa_customer')
      .set({ ...patch, updated_at: sql`now()` } as never)
      .where('id', '=', keepId)
      .execute();
  }
  const res: SpaCustomerMergeResult = { customer: await getCustomer(x, keepId), moved };
  await auditPg(x, {
    entity: 'spa_customer', entityId: keepId, action: 'merge',
    before: { keep, merged: gone }, after: res, actorId: actor.actorId, ip: actor.ip,
  });
  return res;
}

// ---------- danh mục dùng cho bộ lọc / form ----------

export async function customerMeta(x: SpaExec): Promise<SpaCustomerMeta> {
  const [groups, sources, tags, staff] = [
    await x.selectFrom('spa_customer_group').select(['id', 'name', 'sort']).orderBy('sort').orderBy(byText('name')).execute(),
    await x.selectFrom('spa_customer_source').select(['id', 'name', 'sort']).orderBy('sort').orderBy(byText('name')).execute(),
    await x.selectFrom('spa_tag').select(['id', 'name']).orderBy(byText('name')).execute(),
    await x
      .selectFrom('spa_staff')
      .select(['id', 'full_name', 'code'])
      .where('status', '=', 'active')
      .orderBy(byText('full_name'))
      .execute(),
  ];
  return { groups, sources, tags, staff, revisit_days: SPA_REVISIT_DAYS };
}

export const customerPgImpl: PgImpl<CustomerOps> = {
  customerMeta,
  listCustomers,
  checkPhone,
  getCustomer,
  createCustomer,
  updateCustomer,
  customerOverview,
  customerTimeline,
  getMedical,
  saveMedical,
  listPhotos,
  addPhoto,
  mergeCustomers,
};
