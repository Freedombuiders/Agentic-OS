// Lenxy SMP — lịch hẹn, bản Postgres. Cùng tên hàm, cùng tham số, cùng DTO với ./repo.ts (SQLite).
//
// Đồng thời (docs/lenxy-smp/11-backend-postgres-s3.md mục 5, "Hai lịch trùng KTV"):
//   READ COMMITTED không tự chặn hai lịch chồng giờ được tạo cùng lúc (cả hai cùng đọc "chưa ai bận" rồi cùng chèn).
//   Mọi đường ghi làm KTV bận thêm — tạo lịch, chuỗi lặp, sửa giờ/dịch vụ, đổi KTV — đều KHOÁ các hàng spa_staff
//   của KTV trong lịch (SELECT … ORDER BY id FOR UPDATE) TRƯỚC khi kiểm chồng giờ. Hai giao dịch đụng cùng KTV
//   phải xếp hàng; giao dịch sau đọc lại (câu lệnh mới trong READ COMMITTED) và thấy lịch giao dịch trước vừa ghi.
//   Lệnh sửa một lịch có sẵn khoá chính hàng spa_appointment trước (chặn hai lần tạo đơn / sửa chồng nhau),
//   rồi mới tới spa_staff — thứ tự cố định: spa_appointment → spa_staff.
// Mã lịch tuần tự LH-<số> từ bộ đếm spa_seq 'appointment' qua nextCodePg (UPDATE … RETURNING, khoá hàng bộ đếm tới hết
// transaction) — hai giao dịch tạo lịch cùng lúc nhận hai số khác nhau, không cần thử lại khi trùng (mục 6.4).
// Thời điểm là timestamptz: so chồng giờ bằng timestamptz, tham số là chuỗi ISO +07:00 từ toVnIso.
import { randomUUID } from 'node:crypto';
import { sql, type RawBuilder } from 'kysely';
import {
  SPA_APPT_BUSY_STATUS,
  SPA_APPT_CLOSE_MIN,
  SPA_APPT_OPEN_MIN,
  SPA_APPT_REPEAT_COUNT,
  SPA_APPT_SLOT_MIN,
  type SpaAppointment,
  type SpaAppointmentBoard,
  type SpaAppointmentCreateResult,
  type SpaAppointmentInput,
  type SpaAppointmentListQueryParsed,
  type SpaAppointmentListResult,
  type SpaAppointmentPatch,
  type SpaApptClash,
  type SpaApptOrderResult,
  type SpaApptRemindInput,
  type SpaApptStatus,
  type SpaServiceDurationIssue,
  type SpaSlotQueryParsed,
  type SpaSlotResult,
} from '@aios/shared';
import type { PgImpl } from '../db/bind.js';
import { nextCodePg, type SpaExec } from '../db/pg.js';
import { auditPg } from '../db/shared-pg.js';
import { orderCode } from '../ids.js';
import {
  addDays,
  addMinutes,
  APPT_COLS,
  APPT_SEQ,
  apptSeqCode,
  assembleAppointments,
  buildBoard,
  busyError,
  checkServices,
  dayRange,
  nowVn,
  occurrenceAt,
  orderCreator,
  orderPlan,
  ownOnlyStaffId,
  parseRepeat,
  parseVn,
  STATUS_NEXT,
  SpaApptError,
  sumDuration,
  toVnIso,
  uniqServiceIds,
  type ApptServiceRow,
  type ApptStaffRow,
  type BoardStaffRow,
  type ServiceRow,
  type SpaActor,
} from './repo.js';
import type { AppointmentOps } from './store.js';

type Row = Record<string, unknown>;

const rowsOf = async <T>(x: SpaExec, q: RawBuilder<T>): Promise<T[]> => (await q.execute(x)).rows;
const inList = (vals: readonly unknown[]) => sql.join(vals.map((v) => sql`${v}`));
const BUSY = inList(SPA_APPT_BUSY_STATUS);

const SELECT_APPT = sql.raw(
  `SELECT ${APPT_COLS}
     FROM spa_appointment a
     LEFT JOIN spa_customer c ON c.id = a.customer_id
     LEFT JOIN spa_branch b ON b.id = a.branch_id`,
);

// ---------- dịch vụ ----------

async function loadServices(x: SpaExec, ids: string[]): Promise<ServiceRow[]> {
  const uniq = uniqServiceIds(ids);
  const rows = await x
    .selectFrom('spa_service')
    .select(['id', 'code', 'name', 'duration_min', 'price', 'sale_price'])
    .where('id', 'in', uniq)
    .execute();
  return checkServices(uniq, rows as ServiceRow[]);
}

async function missingDurationIssue(x: SpaExec): Promise<SpaServiceDurationIssue> {
  const rows = await rowsOf(
    x,
    sql<{ name: string }>`SELECT name FROM spa_service WHERE duration_min <= 0 AND status <> 'blocked' ORDER BY name LIMIT 200`,
  );
  return { count: rows.length, names: rows.slice(0, 5).map((r) => r.name) };
}

// ---------- khoá + chồng giờ ----------

/** Khoá các hàng KTV theo id tăng dần (thứ tự cố định để không deadlock). Gọi trước khi kiểm chồng giờ. */
async function lockStaff(x: SpaExec, staffIds: string[]): Promise<void> {
  const ids = [...new Set(staffIds.filter(Boolean))].sort();
  if (ids.length === 0) return;
  await sql`SELECT id FROM spa_staff WHERE id IN (${inList(ids)}) ORDER BY id FOR UPDATE`.execute(x);
}

/** Khoá hàng lịch trước khi đọc để sửa; không có thì để getAppointment báo 404. */
async function lockAppointment(x: SpaExec, id: string): Promise<void> {
  await sql`SELECT id FROM spa_appointment WHERE id = ${id} FOR UPDATE`.execute(x);
}

async function findClashes(x: SpaExec, staffIds: string[], startAt: string, endAt: string, excludeIds: string[] = []): Promise<SpaApptClash[]> {
  const ids = [...new Set(staffIds.filter(Boolean))];
  if (ids.length === 0) return [];
  const exclude = excludeIds.filter(Boolean);
  return rowsOf(
    x,
    sql<SpaApptClash>`SELECT a.id AS appointment_id, a.code, s.staff_id, st.full_name AS staff_name,
              a.start_at, a.end_at, c.full_name AS customer_name
         FROM spa_appointment_staff s
         JOIN spa_appointment a ON a.id = s.appointment_id
         LEFT JOIN spa_staff st ON st.id = s.staff_id
         LEFT JOIN spa_customer c ON c.id = a.customer_id
        WHERE s.staff_id IN (${inList(ids)})
          AND a.status IN (${BUSY})
          AND a.start_at < ${endAt}::timestamptz AND a.end_at > ${startAt}::timestamptz
          ${exclude.length ? sql`AND a.id NOT IN (${inList(exclude)})` : sql``}
        ORDER BY a.start_at`,
  );
}

async function assertFree(x: SpaExec, staffIds: string[], startAt: string, endAt: string, excludeIds: string[] = []): Promise<void> {
  const err = busyError(await findClashes(x, staffIds, startAt, endAt, excludeIds));
  if (err) throw err;
}

// ---------- đọc ----------

async function hydrate(x: SpaExec, rows: Row[]): Promise<SpaAppointment[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => String(r.id));
  const svcRows = await rowsOf(
    x,
    sql<ApptServiceRow>`SELECT x.appointment_id, x.service_id, x.card_item_id,
              s.code AS service_code, s.name AS service_name, s.duration_min, s.price
         FROM spa_appointment_service x
         LEFT JOIN spa_service s ON s.id = x.service_id
        WHERE x.appointment_id IN (${inList(ids)})`,
  );
  const staffRows = await rowsOf(
    x,
    sql<ApptStaffRow>`SELECT x.appointment_id, x.staff_id, st.full_name AS staff_name, st.code AS staff_code
         FROM spa_appointment_staff x
         LEFT JOIN spa_staff st ON st.id = x.staff_id
        WHERE x.appointment_id IN (${inList(ids)})`,
  );
  const orderCodes = new Map<string, string>();
  const orderIds = [...new Set(rows.map((r) => r.order_id).filter(Boolean) as string[])];
  if (orderIds.length > 0) {
    const got = await x.selectFrom('spa_order').select(['id', 'code']).where('id', 'in', orderIds).execute();
    for (const o of got) orderCodes.set(o.id, o.code);
  }
  return assembleAppointments(rows, svcRows, staffRows, orderCodes);
}

export async function getAppointment(x: SpaExec, id: string, actor?: SpaActor): Promise<SpaAppointment> {
  const [row] = await rowsOf(x, sql<Row>`${SELECT_APPT} WHERE a.id = ${id}`);
  if (!row) throw new SpaApptError('not_found', 'Không tìm thấy lịch hẹn.', 404);
  const appt = (await hydrate(x, [row]))[0];
  if (!appt) throw new SpaApptError('not_found', 'Không tìm thấy lịch hẹn.', 404);
  const own = ownOnlyStaffId(actor);
  if (own && !appt.staff.some((s) => s.staff_id === own)) {
    throw new SpaApptError('not_found', 'Không tìm thấy lịch hẹn.', 404);
  }
  return appt;
}

export async function listAppointments(x: SpaExec, q: SpaAppointmentListQueryParsed, actor?: SpaActor): Promise<SpaAppointmentListResult> {
  const where: RawBuilder<unknown>[] = [];
  if (q.from) where.push(sql`a.end_at > ${toVnIso(parseVn(q.from))}::timestamptz`);
  if (q.to) {
    // `to` là ngày thì lấy hết ngày đó.
    const to = /^\d{4}-\d{2}-\d{2}$/.test(q.to) ? addDays(toVnIso(parseVn(q.to)), 1) : toVnIso(parseVn(q.to));
    where.push(sql`a.start_at < ${to}::timestamptz`);
  }
  if (q.status && q.status.length > 0) where.push(sql`a.status IN (${inList(q.status)})`);
  if (q.kind && q.kind.length > 0) where.push(sql`a.kind IN (${inList(q.kind)})`);
  if (q.customer_id) where.push(sql`a.customer_id = ${q.customer_id}`);
  if (q.q) {
    // LIKE của SQLite không phân biệt hoa thường → ILIKE.
    const like = `%${q.q}%`;
    where.push(
      sql`(a.code = ${q.q.toUpperCase()} OR c.full_name ILIKE ${like} OR c.phone ILIKE ${like}
           OR a.walkin_name ILIKE ${like} OR a.walkin_phone ILIKE ${like})`,
    );
  }
  if (q.unassigned) where.push(sql`NOT EXISTS (SELECT 1 FROM spa_appointment_staff s WHERE s.appointment_id = a.id)`);

  // scope.appointment.own_only thắng mọi bộ lọc staff_id do client gửi lên.
  const own = ownOnlyStaffId(actor);
  const staffFilter = own ?? q.staff_id;
  if (staffFilter) {
    where.push(sql`EXISTS (SELECT 1 FROM spa_appointment_staff s WHERE s.appointment_id = a.id AND s.staff_id = ${staffFilter})`);
  }

  const cond = where.length ? sql`WHERE ${sql.join(where, sql` AND `)}` : sql``;
  const [cnt] = await rowsOf(
    x,
    sql<{ n: number }>`SELECT COUNT(*) AS n FROM spa_appointment a
       LEFT JOIN spa_customer c ON c.id = a.customer_id
       LEFT JOIN spa_branch b ON b.id = a.branch_id ${cond}`,
  );
  const order = q.sort === 'start_desc' ? sql`DESC` : sql`ASC`;
  const size = q.size;
  const page = q.page;
  const rows = await rowsOf(
    x,
    sql<Row>`${SELECT_APPT} ${cond} ORDER BY a.start_at ${order}, a.code LIMIT ${size}::int OFFSET ${(page - 1) * size}::int`,
  );
  return { items: await hydrate(x, rows), total: Number(cnt?.n ?? 0), page, size, missing_duration: await missingDurationIssue(x) };
}

async function bookableStaff(x: SpaExec): Promise<BoardStaffRow[]> {
  return rowsOf(
    x,
    sql<BoardStaffRow>`SELECT id, full_name, code FROM spa_staff WHERE bookable AND status = 'active' ORDER BY full_name`,
  );
}

export async function board(x: SpaExec, date: string, actor?: SpaActor): Promise<SpaAppointmentBoard> {
  const day = toVnIso(parseVn(date)).slice(0, 10);
  const { from, to } = dayRange(day);
  const own = ownOnlyStaffId(actor);
  const rows = await rowsOf(
    x,
    sql<Row>`${SELECT_APPT} WHERE a.start_at < ${to}::timestamptz AND a.end_at > ${from}::timestamptz ORDER BY a.start_at, a.code`,
  );
  let items = await hydrate(x, rows);
  if (own) items = items.filter((a) => a.staff.some((s) => s.staff_id === own));
  return buildBoard(day, from, to, own, items, await bookableStaff(x), await missingDurationIssue(x));
}

export async function slots(x: SpaExec, q: SpaSlotQueryParsed, actor?: SpaActor): Promise<SpaSlotResult> {
  const day = toVnIso(parseVn(q.date)).slice(0, 10);
  const services = await loadServices(x, q.service_ids); // ném 422 nếu còn dịch vụ 0 phút
  const duration = sumDuration(services);

  const own = ownOnlyStaffId(actor);
  let staffRows = await bookableStaff(x);
  const want = own ?? q.staff_id;
  if (want) staffRows = staffRows.filter((s) => s.id === want);

  const exclude = q.exclude_id ? [q.exclude_id] : [];
  const dayStart = dayRange(day).from;
  // Một truy vấn lấy mọi lịch đang chiếm giờ của các KTV trong khung mở cửa, rồi so từng khung ở JS
  // (cùng điều kiện chồng với findClashes: cũ.start < mới.end AND cũ.end > mới.start).
  const busy = new Map<string, { s: number; e: number }[]>();
  if (staffRows.length > 0) {
    const winFrom = addMinutes(dayStart, SPA_APPT_OPEN_MIN);
    const winTo = addMinutes(dayStart, SPA_APPT_CLOSE_MIN);
    const got = await rowsOf(
      x,
      sql<{ staff_id: string; start_at: string; end_at: string }>`SELECT s.staff_id, a.start_at, a.end_at
           FROM spa_appointment_staff s JOIN spa_appointment a ON a.id = s.appointment_id
          WHERE s.staff_id IN (${inList(staffRows.map((r) => r.id))})
            AND a.status IN (${BUSY})
            AND a.start_at < ${winTo}::timestamptz AND a.end_at > ${winFrom}::timestamptz
            ${exclude.length ? sql`AND a.id NOT IN (${inList(exclude)})` : sql``}`,
    );
    for (const r of got) {
      const list = busy.get(r.staff_id) ?? [];
      list.push({ s: parseVn(r.start_at).getTime(), e: parseVn(r.end_at).getTime() });
      busy.set(r.staff_id, list);
    }
  }

  const out = staffRows.map((s) => {
    const mine = busy.get(s.id) ?? [];
    const list = [];
    for (let m = SPA_APPT_OPEN_MIN; m + duration <= SPA_APPT_CLOSE_MIN; m += SPA_APPT_SLOT_MIN) {
      const start = addMinutes(dayStart, m);
      const end = addMinutes(start, duration);
      const st = parseVn(start).getTime();
      const en = parseVn(end).getTime();
      list.push({ start_at: start, end_at: end, free: !mine.some((b) => b.s < en && b.e > st) });
    }
    return { staff_id: s.id, staff_name: s.full_name, slots: list, free_count: list.filter((v) => v.free).length };
  });

  return { date: day, duration_min: duration, slot_min: SPA_APPT_SLOT_MIN, staff: out, missing_duration: await missingDurationIssue(x) };
}

// ---------- ghi ----------

interface InsertArgs {
  input: SpaAppointmentInput;
  services: ServiceRow[];
  startAt: string;
  endAt: string;
  repeatGroupId: string | null;
  repeatIndex: number;
  actor: SpaActor;
}

/** Chèn một hàng lịch + dịch vụ + KTV, trong transaction của hàm ngoài. */
async function insertOne(x: SpaExec, a: InsertArgs): Promise<string> {
  const id = randomUUID();
  const now = nowVn();
  const staffIds = [...new Set((a.input.staff_ids ?? []).filter(Boolean))];
  const status: SpaApptStatus = a.input.status ?? (staffIds.length === 0 && a.input.source === 'online' ? 'dat_online' : 'chua_xac_nhan');

  const code = await nextCodePg(x, APPT_SEQ, apptSeqCode);
  await x
    .insertInto('spa_appointment')
    .values({
      id,
      code,
      customer_id: a.input.customer_id ?? null,
      walkin_name: a.input.walkin_name ?? null,
      walkin_phone: a.input.walkin_phone ?? null,
      branch_id: a.input.branch_id ?? null,
      kind: a.input.kind,
      start_at: a.startAt,
      end_at: a.endAt,
      status,
      source: a.input.source ?? 'nhan_vien',
      repeat_rule: a.input.repeat_rule ?? null,
      repeat_group_id: a.repeatGroupId,
      repeat_index: a.repeatIndex,
      remind_sms: !!a.input.remind_sms,
      note: a.input.note ?? null,
      created_by: a.actor.staffId ?? null,
      created_at: now,
      updated_at: now,
    })
    .execute();

  if (a.services.length > 0) {
    await x
      .insertInto('spa_appointment_service')
      .values(a.services.map((s) => ({ appointment_id: id, service_id: s.id, card_item_id: a.input.card_item_ids?.[s.id] ?? null })))
      .execute();
  }
  if (staffIds.length > 0) {
    await x
      .insertInto('spa_appointment_staff')
      .values(staffIds.map((sid) => ({ appointment_id: id, staff_id: sid })))
      .execute();
  }
  return id;
}

export async function createAppointment(x: SpaExec, input: SpaAppointmentInput, actor: SpaActor): Promise<SpaAppointmentCreateResult> {
  const services = await loadServices(x, input.service_ids); // 422 nếu còn dịch vụ 0 phút
  const duration = sumDuration(services);
  const startAt = toVnIso(parseVn(input.start_at));
  const endAt = addMinutes(startAt, duration);
  const staffIds = [...new Set((input.staff_ids ?? []).filter(Boolean))];
  const rule = parseRepeat(input.repeat_rule);

  // Khoá KTV một lần cho cả chuỗi lặp: khoá giữ tới hết transaction nên mọi kỳ đều được kiểm dưới khoá.
  await lockStaff(x, staffIds);
  await assertFree(x, staffIds, startAt, endAt);
  const firstId = await insertOne(x, { input, services, startAt, endAt, repeatGroupId: null, repeatIndex: 0, actor });

  const repeats: SpaAppointment[] = [];
  const skipped: { start_at: string; reason: 'staff_busy' }[] = [];
  if (rule) {
    await x.updateTable('spa_appointment').set({ repeat_group_id: firstId }).where('id', '=', firstId).execute();
    for (let i = 1; i < SPA_APPT_REPEAT_COUNT; i++) {
      const s = occurrenceAt(startAt, rule, i);
      const e = addMinutes(s, duration);
      if ((await findClashes(x, staffIds, s, e)).length > 0) {
        skipped.push({ start_at: s, reason: 'staff_busy' });
        continue;
      }
      const rid = await insertOne(x, { input, services, startAt: s, endAt: e, repeatGroupId: firstId, repeatIndex: i, actor });
      repeats.push(await getAppointment(x, rid));
    }
  }

  const appointment = await getAppointment(x, firstId);
  await auditPg(x, {
    entity: 'spa_appointment', entityId: firstId, action: 'create',
    after: { ...appointment, repeats: repeats.length, skipped: skipped.length },
    actorId: actor.id, ip: actor.ip,
  });
  for (const r of repeats) {
    await auditPg(x, { entity: 'spa_appointment', entityId: r.id, action: 'create_repeat', after: r, actorId: actor.id, ip: actor.ip });
  }
  return { appointment, repeats, skipped };
}

export async function updateAppointment(x: SpaExec, id: string, patch: SpaAppointmentPatch, actor: SpaActor): Promise<SpaAppointment> {
  await lockAppointment(x, id);
  const before = await getAppointment(x, id, actor);
  if (before.status === 'huy') throw new SpaApptError('conflict', 'Lịch đã huỷ, không sửa được.', 409);

  const serviceIds = patch.service_ids ?? before.services.map((s) => s.service_id);
  const services = await loadServices(x, serviceIds);
  const duration = sumDuration(services);
  const startAt = patch.start_at ? toVnIso(parseVn(patch.start_at)) : before.start_at;
  const endAt = addMinutes(startAt, duration);
  const staffIds = patch.staff_ids ? [...new Set(patch.staff_ids.filter(Boolean))] : before.staff.map((s) => s.staff_id);

  await lockStaff(x, staffIds);
  await assertFree(x, staffIds, startAt, endAt, [id]);

  const set: Record<string, unknown> = {};
  if (patch.customer_id !== undefined) set.customer_id = patch.customer_id || null;
  if (patch.walkin_name !== undefined) set.walkin_name = patch.walkin_name || null;
  if (patch.walkin_phone !== undefined) set.walkin_phone = patch.walkin_phone || null;
  if (patch.branch_id !== undefined) set.branch_id = patch.branch_id || null;
  if (patch.kind !== undefined) set.kind = patch.kind;
  if (patch.status !== undefined) set.status = patch.status;
  if (patch.source !== undefined) set.source = patch.source;
  if (patch.note !== undefined) set.note = patch.note || null;
  if (patch.remind_sms !== undefined) set.remind_sms = !!patch.remind_sms;
  // repeat_rule chỉ ghi lên đúng kỳ này; không sinh thêm kỳ mới khi sửa.
  if (patch.repeat_rule !== undefined) set.repeat_rule = patch.repeat_rule || null;
  set.start_at = startAt;
  set.end_at = endAt;
  set.updated_at = nowVn();
  await x.updateTable('spa_appointment').set(set).where('id', '=', id).execute();

  if (patch.service_ids) {
    await x.deleteFrom('spa_appointment_service').where('appointment_id', '=', id).execute();
    await x
      .insertInto('spa_appointment_service')
      .values(services.map((s) => ({ appointment_id: id, service_id: s.id, card_item_id: patch.card_item_ids?.[s.id] ?? null })))
      .execute();
  }
  if (patch.staff_ids) {
    await x.deleteFrom('spa_appointment_staff').where('appointment_id', '=', id).execute();
    if (staffIds.length > 0) {
      await x.insertInto('spa_appointment_staff').values(staffIds.map((sid) => ({ appointment_id: id, staff_id: sid }))).execute();
    }
  }

  const after = await getAppointment(x, id);
  await auditPg(x, { entity: 'spa_appointment', entityId: id, action: 'update', before, after, actorId: actor.id, ip: actor.ip });
  return after;
}

export async function setStatus(x: SpaExec, id: string, status: SpaApptStatus, actor: SpaActor): Promise<SpaAppointment> {
  await lockAppointment(x, id);
  const before = await getAppointment(x, id, actor);
  if (before.status === status) return before;
  if (!STATUS_NEXT[before.status].includes(status)) {
    throw new SpaApptError('conflict', `Không chuyển được lịch từ "${before.status}" sang "${status}".`, 409);
  }
  await x.updateTable('spa_appointment').set({ status, updated_at: nowVn() }).where('id', '=', id).execute();
  const after = await getAppointment(x, id);
  await auditPg(x, { entity: 'spa_appointment', entityId: id, action: `status:${status}`, before, after, actorId: actor.id, ip: actor.ip });
  return after;
}

/** Gán / đổi KTV. Kiểm chồng giờ lại từ đầu (dưới khoá KTV): đây là cửa thứ hai lịch trùng hay lọt qua. */
export async function assignStaff(x: SpaExec, id: string, staffIds: string[], actor: SpaActor): Promise<SpaAppointment> {
  await lockAppointment(x, id);
  const before = await getAppointment(x, id, actor);
  const ids = [...new Set(staffIds.filter(Boolean))];
  await lockStaff(x, ids);
  await assertFree(x, ids, before.start_at, before.end_at, [id]);

  await x.deleteFrom('spa_appointment_staff').where('appointment_id', '=', id).execute();
  if (ids.length > 0) {
    await x.insertInto('spa_appointment_staff').values(ids.map((sid) => ({ appointment_id: id, staff_id: sid }))).execute();
  }

  // Khách tự đặt, nay có người nhận → rời dải "chưa ai nhận".
  const next = before.status === 'dat_online' && ids.length > 0 ? 'chua_xac_nhan' : before.status;
  await x.updateTable('spa_appointment').set({ status: next, updated_at: nowVn() }).where('id', '=', id).execute();

  const after = await getAppointment(x, id);
  await auditPg(x, { entity: 'spa_appointment', entityId: id, action: 'assign', before, after, actorId: actor.id, ip: actor.ip });
  return after;
}

export async function remind(x: SpaExec, id: string, body: SpaApptRemindInput, actor: SpaActor): Promise<SpaAppointment> {
  await lockAppointment(x, id);
  const before = await getAppointment(x, id, actor);
  const flag = body.remind_sms === undefined ? before.remind_sms : body.remind_sms ? 1 : 0;
  const at = body.sent ? nowVn() : before.reminded_at ?? null;
  await x
    .updateTable('spa_appointment')
    .set({ remind_sms: !!flag, reminded_at: at, updated_at: nowVn() })
    .where('id', '=', id)
    .execute();
  const after = await getAppointment(x, id);
  await auditPg(x, { entity: 'spa_appointment', entityId: id, action: 'remind', before, after, actorId: actor.id, ip: actor.ip });
  return after;
}

/** Xoá hẳn một lịch. Lịch đã sinh đơn thì không xoá — huỷ đơn trước, dấu vết tiền phải giữ. */
export async function removeAppointment(x: SpaExec, id: string, actor: SpaActor): Promise<void> {
  await lockAppointment(x, id);
  const before = await getAppointment(x, id, actor);
  if (before.order_id) {
    throw new SpaApptError('conflict', `Lịch đã sinh đơn ${before.order_code ?? before.order_id}, không xoá được.`, 409);
  }
  await x.deleteFrom('spa_appointment').where('id', '=', id).execute(); // services/staff xoá theo ON DELETE CASCADE
  await auditPg(x, { entity: 'spa_appointment', entityId: id, action: 'delete', before, actorId: actor.id, ip: actor.ip });
}

/**
 * Sinh đơn hàng từ lịch, cùng transaction: khoá lịch trước nên hai lần bấm "Tạo đơn" cùng lúc chỉ ra một đơn.
 * Mã đơn cấp nguyên tử bằng nextCodePg('order').
 */
export async function createOrderFromAppointment(x: SpaExec, id: string, actor: SpaActor): Promise<SpaApptOrderResult> {
  await lockAppointment(x, id);
  const appt = await getAppointment(x, id, actor);
  const createdBy = orderCreator(appt, actor);
  const services = await loadServices(x, appt.services.map((s) => s.service_id));
  const { lines, subtotal, total, orderKind, status, mainStaff } = orderPlan(appt, services);

  const orderId = randomUUID();
  const code = await nextCodePg(x, 'order', orderCode);
  const now = nowVn();

  await x
    .insertInto('spa_order')
    .values({
      id: orderId,
      code,
      customer_id: appt.customer_id ?? null,
      walkin_name: appt.walkin_name ?? null,
      walkin_phone: appt.walkin_phone ?? null,
      branch_id: appt.branch_id ?? null,
      kind: orderKind,
      subtotal,
      discount: 0,
      service_charge: 0,
      vat: 0,
      total,
      paid: 0,
      debt: total,
      status,
      note: `Sinh từ lịch hẹn ${appt.code}`,
      created_by: createdBy,
      ordered_at: now,
      created_at: now,
    })
    .execute();

  if (lines.length > 0) {
    await x
      .insertInto('spa_order_line')
      .values(
        lines.map((l, i) => ({
          id: l.id,
          order_id: orderId,
          kind: l.kind,
          service_id: l.service_id,
          card_item_id: l.card_item_id,
          name_snapshot: l.name,
          unit_price: l.unit_price,
          qty: 1,
          discount: 0,
          amount: l.amount,
          staff_id: mainStaff,
          sort: i,
        })),
      )
      .execute();
  }

  // Lịch đã sinh đơn nghĩa là khách đã tới.
  await x.updateTable('spa_appointment').set({ order_id: orderId, status: 'da_den', updated_at: now }).where('id', '=', id).execute();

  const after = await getAppointment(x, id);
  await auditPg(x, {
    entity: 'spa_appointment', entityId: id, action: 'create_order',
    before: appt, after, actorId: actor.id, ip: actor.ip,
  });
  await auditPg(x, {
    entity: 'spa_order', entityId: orderId, action: 'create_from_appointment',
    after: { id: orderId, code, total, status, appointment_id: id }, actorId: actor.id, ip: actor.ip,
  });

  return { appointment: after, order: { id: orderId, code, total, status } };
}

export const appointmentPgImpl: PgImpl<AppointmentOps> = {
  listAppointments,
  board,
  slots,
  getAppointment,
  createAppointment,
  updateAppointment,
  setStatus,
  assignStaff,
  remind,
  createOrderFromAppointment,
  removeAppointment,
};
