// Lenxy SMP — truy vấn ĐỌC cho agent AIOS / MCP, bản SQLite (03-api-spec.md mục 10, 10-doi-bot-spa.md mục 3).
// Dời nguyên từ agent-tools.ts + agent-tools-ops.ts: SQL giữ y hệt, kể cả nhánh hasTable/missingTables
// (lát cắt khác có thể chưa chạy migration của mình → trả partial + missing, không ném lỗi).
// Phần tính sau SELECT nằm ở ./common.ts để bản Postgres (./pg.ts) trả cùng hình dạng.
//
// Nguyên tắc v1, đừng phá: mọi hàm ở đây chỉ SELECT. Agent không có tool ghi tiền.
import type Database from 'better-sqlite3';
import {
  aftercareResult,
  addDays,
  appointmentsDayResult,
  cardsRemainingResult,
  careResult,
  DATA_ISSUE_KINDS,
  dataIssue,
  dataQualityResult,
  dayHi,
  dayLo,
  empty,
  freeSlotsResult,
  kpiPeriod,
  lowStockResult,
  openDebtsResult,
  paymentRate,
  revenueBase,
  revenueFinish,
  revenuePeriod,
  serviceCatalogResult,
  sourcesPeriod,
  sourcesResult,
  spaAftercareDueParams,
  spaAppointmentsDayParams,
  spaCardsWithRemainingParams,
  spaCustomerSourcesParams,
  spaCustomersNeedingCareParams,
  spaDataQualityParams,
  spaFreeSlotsParams,
  spaLowStockParams,
  spaOpenDebtsParams,
  spaRevenueSummaryParams,
  spaServiceCatalogParams,
  spaStaffKpiParams,
  staffKpiResult,
  vnToday,
  type SpaAftercareDueParams,
  type SpaAftercareRaw,
  type SpaAftercareRow,
  type SpaAgentResult,
  type SpaAppointmentsDayResult,
  type SpaApptDayRaw,
  type SpaApptDayRow,
  type SpaCardRemainingRow,
  type SpaCardsWithRemainingParams,
  type SpaCareRow,
  type SpaCustomerSourcesParams,
  type SpaCustomerSourcesResult,
  type SpaCustomersNeedingCareParams,
  type SpaDataIssue,
  type SpaDataQualityParams,
  type SpaDataQualityResult,
  type SpaFreeSlotRow,
  type SpaFreeSlotsParams,
  type SpaFreeSlotsResult,
  type SpaLowStockParams,
  type SpaLowStockRow,
  type SpaOpenDebtRow,
  type SpaOpenDebtsParams,
  type SpaOpenDebtsResult,
  type SpaPaymentMethodRate,
  type SpaRevenueSummary,
  type SpaRevenueSummaryParams,
  type SpaServiceCatalogParams,
  type SpaServiceCatalogResult,
  type SpaSourceRow,
  type SpaStaffKpiParams,
  type SpaStaffKpiResult,
  type SpaStaffKpiRow,
} from './common.js';

type Db = Database.Database;

export const hasTable = (db: Db, name: string): boolean =>
  !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);

/** Bảng nào thiếu trong số các bảng cần cho một truy vấn. */
export const missingTables = (db: Db, names: string[]): string[] => names.filter((n) => !hasTable(db, n));

// ---------- 1. Khách cần chăm sóc ----------

/** Khách chưa quay lại quá N ngày, kèm dịch vụ gần nhất đã làm. */
export function spa_customers_needing_care(db: Db, params: Partial<SpaCustomersNeedingCareParams> = {}): SpaAgentResult<SpaCareRow> {
  const p = spaCustomersNeedingCareParams.parse(params);
  const miss = missingTables(db, ['spa_customer', 'spa_order']);
  if (miss.length) return empty(miss, 'danh sách khách cần chăm sóc');
  const hasLine = hasTable(db, 'spa_order_line');
  const hasCard = hasTable(db, 'spa_card');
  const rows = db
    .prepare(
      `WITH visit AS (
         SELECT customer_id, MAX(ordered_at) AS last_visit_at, SUM(total) AS total_spend, SUM(debt) AS debt
           FROM spa_order WHERE status <> 'huy' AND customer_id IS NOT NULL GROUP BY customer_id
       )
       SELECT c.id AS customer_id, c.code, c.full_name, c.phone,
              v.last_visit_at,
              CAST(julianday('now') - julianday(IFNULL(v.last_visit_at, c.created_at)) AS INTEGER) AS days_since_visit,
              IFNULL(v.total_spend, 0) AS total_spend,
              IFNULL(v.debt, 0) AS debt,
              ${hasCard ? "(SELECT COUNT(*) FROM spa_card k WHERE k.customer_id = c.id AND k.status = 'active')" : '0'} AS active_cards,
              ${
                hasLine
                  ? `(SELECT l.name_snapshot FROM spa_order_line l
                        JOIN spa_order o2 ON o2.id = l.order_id
                       WHERE o2.customer_id = c.id AND o2.status <> 'huy' AND l.kind IN ('dich_vu','tru_buoi','goi_lieu_trinh')
                       ORDER BY o2.ordered_at DESC LIMIT 1)`
                  : 'NULL'
              } AS last_service
         FROM spa_customer c
         LEFT JOIN visit v ON v.customer_id = c.id
        WHERE c.deleted_at IS NULL
          AND ( (v.last_visit_at IS NOT NULL AND julianday('now') - julianday(v.last_visit_at) >= ?)
                ${p.include_never ? 'OR v.last_visit_at IS NULL' : ''} )
        ORDER BY v.last_visit_at IS NULL, v.last_visit_at ASC
        LIMIT ?`,
    )
    .all(p.days, p.limit) as unknown as SpaCareRow[];
  return careResult(p, rows, hasLine);
}

// ---------- 2. Thẻ còn buổi chưa đặt lịch ----------

/** Thẻ liệu trình còn buổi; mặc định chỉ lấy thẻ chưa có lịch hẹn sắp tới. */
export function spa_cards_with_remaining_sessions(db: Db, params: Partial<SpaCardsWithRemainingParams> = {}): SpaAgentResult<SpaCardRemainingRow> {
  const p = spaCardsWithRemainingParams.parse(params);
  const miss = missingTables(db, ['spa_card', 'spa_card_item']);
  if (miss.length) return empty(miss, 'danh sách thẻ còn buổi');
  const hasAppt = hasTable(db, 'spa_appointment');
  const hasPkg = hasTable(db, 'spa_package');
  const hasCustomer = hasTable(db, 'spa_customer');
  const rows = db
    .prepare(
      `SELECT k.id AS card_id, k.code, k.customer_id,
              ${hasCustomer ? 'cus.full_name' : 'NULL'} AS customer_name,
              ${hasCustomer ? 'cus.phone' : 'NULL'} AS phone,
              ${hasPkg ? 'pk.name' : 'NULL'} AS package_name,
              IFNULL(SUM(i.total), 0) AS total_sessions,
              IFNULL(SUM(i.used), 0) AS used_sessions,
              IFNULL(SUM(i.total - i.used), 0) AS remaining,
              k.value, k.paid, k.expires_at,
              ${
                hasAppt
                  ? `(SELECT MIN(a.start_at) FROM spa_appointment a
                        WHERE a.customer_id = k.customer_id AND a.start_at >= datetime('now')
                          AND a.status NOT IN ('huy','khong_den'))`
                  : 'NULL'
              } AS next_appointment_at
         FROM spa_card k
         JOIN spa_card_item i ON i.card_id = k.id
         ${hasCustomer ? 'LEFT JOIN spa_customer cus ON cus.id = k.customer_id' : ''}
         ${hasPkg ? 'LEFT JOIN spa_package pk ON pk.id = k.package_id' : ''}
        WHERE k.status = 'active'
        GROUP BY k.id
       HAVING remaining >= ?
          ${p.only_unscheduled && hasAppt ? 'AND next_appointment_at IS NULL' : ''}
        ORDER BY remaining DESC, k.created_at ASC
        LIMIT ?`,
    )
    .all(p.min_remaining, p.limit) as unknown as Omit<SpaCardRemainingRow, 'unused_value'>[];
  return cardsRemainingResult(p, rows, hasAppt);
}

// ---------- 3. Công nợ đang mở ----------

/** Đơn còn nợ (debt > 0), đơn cũ nhất trước. */
export function spa_open_debts(db: Db, params: Partial<SpaOpenDebtsParams> = {}): SpaOpenDebtsResult {
  const p = spaOpenDebtsParams.parse(params);
  const miss = missingTables(db, ['spa_order']);
  if (miss.length) return { ...empty<SpaOpenDebtRow>(miss, 'công nợ đang mở'), total_debt: 0 };
  const hasCustomer = hasTable(db, 'spa_customer');
  const where = `WHERE o.debt >= ? AND o.status <> 'huy' AND julianday('now') - julianday(o.ordered_at) >= ?`;
  const rows = db
    .prepare(
      `SELECT o.id AS order_id, o.code AS order_code, o.customer_id,
              ${hasCustomer ? 'cus.full_name' : 'o.walkin_name'} AS customer_name,
              ${hasCustomer ? 'cus.phone' : 'o.walkin_phone'} AS phone,
              o.total, o.paid, o.debt, o.status, o.ordered_at,
              CAST(julianday('now') - julianday(o.ordered_at) AS INTEGER) AS days_open
         FROM spa_order o
         ${hasCustomer ? 'LEFT JOIN spa_customer cus ON cus.id = o.customer_id' : ''}
         ${where}
        ORDER BY o.ordered_at ASC
        LIMIT ?`,
    )
    .all(Math.max(1, p.min_amount), p.older_than_days, p.limit) as unknown as SpaOpenDebtRow[];
  const sum = db
    .prepare(`SELECT IFNULL(SUM(o.debt), 0) AS n FROM spa_order o ${where}`)
    .get(Math.max(1, p.min_amount), p.older_than_days) as { n: number };
  return openDebtsResult(rows, sum.n);
}

// ---------- 4. Doanh thu theo kỳ ----------

/** Doanh thu theo kỳ: đơn, thực thu theo phương thức, thu chi ngoài bán hàng, 12 tháng gần nhất. */
export function spa_revenue_summary(db: Db, params: Partial<SpaRevenueSummaryParams> = {}): SpaRevenueSummary {
  const p = spaRevenueSummaryParams.parse(params);
  const { from, to } = revenuePeriod(p);
  const lo = `${from}T00:00:00`;
  const hi = `${to}T23:59:59`;
  const base = revenueBase(from, to);
  const miss = missingTables(db, ['spa_order']);
  if (miss.length) {
    return { ...base, partial: true, missing: miss, note: `Chưa đọc được doanh thu: thiếu bảng ${miss.join(', ')}. Hãy nói rõ là chưa có dữ liệu.` };
  }
  base.orders = db
    .prepare(
      `SELECT COUNT(*) AS count, IFNULL(SUM(total), 0) AS total, IFNULL(SUM(paid), 0) AS paid, IFNULL(SUM(debt), 0) AS debt
         FROM spa_order WHERE status <> 'huy' AND ordered_at BETWEEN ? AND ?`,
    )
    .get(lo, hi) as { count: number; total: number; paid: number; debt: number };

  const missing: string[] = [];
  if (hasTable(db, 'spa_payment')) {
    for (const r of db
      .prepare(
        `SELECT method, IFNULL(SUM(amount), 0) AS n FROM spa_payment WHERE paid_at BETWEEN ? AND ? GROUP BY method ORDER BY n DESC`,
      )
      .all(lo, hi) as { method: string; n: number }[]) {
      base.by_method[r.method] = r.n;
    }
  } else missing.push('spa_payment');

  if (hasTable(db, 'spa_cash_entry')) {
    const c = db
      .prepare(
        `SELECT IFNULL(SUM(CASE WHEN kind = 'thu' THEN amount ELSE 0 END), 0) AS cin,
                IFNULL(SUM(CASE WHEN kind = 'chi' THEN amount ELSE 0 END), 0) AS cout
           FROM spa_cash_entry WHERE entry_at BETWEEN ? AND ?`,
      )
      .get(lo, hi) as { cin: number; cout: number };
    base.cash = { in: c.cin, out: c.cout };
  } else missing.push('spa_cash_entry');

  base.by_month = db
    .prepare(
      `SELECT substr(ordered_at, 1, 7) AS month, IFNULL(SUM(total), 0) AS gross
         FROM spa_order WHERE status <> 'huy' AND ordered_at >= date('now', '-12 months')
        GROUP BY month ORDER BY month`,
    )
    .all() as { month: string; gross: number }[];
  return revenueFinish(base, missing);
}

// ---------- 5. Lịch trong ngày ----------

export function spa_appointments_day(db: Db, params: Partial<{ date: string; staff_id: string }> = {}): SpaAppointmentsDayResult {
  const p = spaAppointmentsDayParams.parse(params);
  const date = p.date || vnToday();
  const miss = missingTables(db, ['spa_appointment']);
  if (miss.length) return { ...empty<SpaApptDayRow>(miss, 'lịch hẹn'), date, by_status: {}, by_staff: [] };
  const hasCus = hasTable(db, 'spa_customer');
  const hasSvc = hasTable(db, 'spa_appointment_service') && hasTable(db, 'spa_service');
  const hasStaff = hasTable(db, 'spa_appointment_staff') && hasTable(db, 'spa_staff');
  const args: unknown[] = [dayLo(date), dayHi(date)];
  let staffFilter = '';
  if (p.staff_id && hasStaff) {
    staffFilter = 'AND EXISTS (SELECT 1 FROM spa_appointment_staff x WHERE x.appointment_id = a.id AND x.staff_id = ?)';
    args.push(p.staff_id);
  }
  const rows = db
    .prepare(
      `SELECT a.id AS appointment_id, a.code, a.start_at, a.end_at, a.status, a.source, a.customer_id, a.note,
              ${hasCus ? 'IFNULL(c.full_name, a.walkin_name)' : 'a.walkin_name'} AS customer_name,
              ${hasCus ? 'IFNULL(c.phone, a.walkin_phone)' : 'a.walkin_phone'} AS phone,
              ${hasSvc ? "(SELECT group_concat(s.name, ', ') FROM spa_appointment_service x JOIN spa_service s ON s.id = x.service_id WHERE x.appointment_id = a.id)" : 'NULL'} AS services,
              ${hasStaff ? "(SELECT group_concat(IFNULL(st.nickname, st.full_name), ', ') FROM spa_appointment_staff x JOIN spa_staff st ON st.id = x.staff_id WHERE x.appointment_id = a.id)" : 'NULL'} AS staff,
              a.reminded_at IS NOT NULL AS reminded
         FROM spa_appointment a
         ${hasCus ? 'LEFT JOIN spa_customer c ON c.id = a.customer_id' : ''}
        WHERE a.start_at >= ? AND a.start_at <= ? ${staffFilter}
        ORDER BY a.start_at`,
    )
    .all(...args) as SpaApptDayRaw[];
  const missing = [!hasSvc && 'spa_appointment_service', !hasStaff && 'spa_appointment_staff'].filter(Boolean) as string[];
  return appointmentsDayResult(date, rows, missing);
}

// ---------- 6. Giờ trống ----------

export function spa_free_slots(db: Db, params: Partial<SpaFreeSlotsParams> = {}): SpaFreeSlotsResult {
  const p = spaFreeSlotsParams.parse(params);
  const date = p.date || vnToday();
  const miss = missingTables(db, ['spa_staff', 'spa_appointment', 'spa_appointment_staff']);
  if (miss.length) return { ...empty<SpaFreeSlotRow>(miss, 'giờ trống'), date };
  const staff = db
    .prepare("SELECT id, IFNULL(nickname, full_name) AS name FROM spa_staff WHERE status = 'active' AND bookable = 1 ORDER BY full_name")
    .all() as { id: string; name: string }[];
  const busy = db
    .prepare(
      `SELECT x.staff_id, a.start_at, a.end_at FROM spa_appointment a JOIN spa_appointment_staff x ON x.appointment_id = a.id
        WHERE a.start_at >= ? AND a.start_at <= ? AND a.status NOT IN ('huy','khong_den') ORDER BY a.start_at`,
    )
    .all(dayLo(date), dayHi(date)) as { staff_id: string; start_at: string; end_at: string }[];
  return freeSlotsResult(p, date, staff, busy);
}

// ---------- 7. Chăm sóc sau buổi ----------

export function spa_aftercare_due(db: Db, params: Partial<SpaAftercareDueParams> = {}): SpaAgentResult<SpaAftercareRow> {
  const p = spaAftercareDueParams.parse(params);
  const miss = missingTables(db, ['spa_card_usage', 'spa_card_item', 'spa_card']);
  if (miss.length) return empty(miss, 'danh sách chăm sóc sau buổi');
  const today = vnToday();
  const hasCus = hasTable(db, 'spa_customer');
  const hasPkg = hasTable(db, 'spa_package');
  const hasAppt = hasTable(db, 'spa_appointment');
  const rows = db
    .prepare(
      `SELECT k.customer_id, k.code AS card_code,
              ${hasCus ? 'c.full_name' : 'NULL'} AS customer_name, ${hasCus ? 'c.phone' : 'NULL'} AS phone,
              (SELECT name FROM spa_service s WHERE s.id = i.service_id) AS service,
              u.seq AS session_no, i.total AS sessions_total, i.used, u.used_at,
              ${hasPkg ? 'pk.session_gap_days' : 'NULL'} AS gap,
              ${hasAppt ? "(SELECT MIN(a.start_at) FROM spa_appointment a WHERE a.customer_id = k.customer_id AND a.start_at > u.used_at AND a.status NOT IN ('huy','khong_den'))" : 'NULL'} AS next_appointment_at
         FROM spa_card_usage u
         JOIN spa_card_item i ON i.id = u.card_item_id
         JOIN spa_card k ON k.id = i.card_id
         ${hasCus ? 'LEFT JOIN spa_customer c ON c.id = k.customer_id' : ''}
         ${hasPkg ? 'LEFT JOIN spa_package pk ON pk.id = k.package_id' : ''}
        WHERE u.voided_at IS NULL AND u.used_at >= ?
          AND u.seq = (SELECT MAX(u2.seq) FROM spa_card_usage u2 WHERE u2.card_item_id = u.card_item_id AND u2.voided_at IS NULL)
        ORDER BY u.used_at DESC
        LIMIT ?`,
    )
    .all(dayLo(addDays(today, -p.days)), p.limit) as SpaAftercareRaw[];
  return aftercareResult(p, today, rows, hasPkg, hasAppt);
}

// ---------- 8. Kho: tồn thấp + vật tư cần cho lịch sắp tới ----------

export function spa_low_stock(db: Db, params: Partial<SpaLowStockParams> = {}): SpaAgentResult<SpaLowStockRow> {
  const p = spaLowStockParams.parse(params);
  const miss = missingTables(db, ['spa_product', 'spa_stock']);
  if (miss.length) return empty(miss, 'tồn kho');
  const stock = db
    .prepare(
      `SELECT pr.id AS product_id, pr.code, pr.name, pr.kind, pr.base_unit AS unit, IFNULL(SUM(s.qty), 0) AS qty
         FROM spa_product pr LEFT JOIN spa_stock s ON s.product_id = pr.id
        WHERE pr.status = 'active' GROUP BY pr.id`,
    )
    .all() as Omit<SpaLowStockRow, 'needed' | 'shortage' | 'negative'>[];
  const need = new Map<string, number>();
  const canForecast = hasTable(db, 'spa_service_consumable') && hasTable(db, 'spa_appointment_service') && hasTable(db, 'spa_appointment');
  if (canForecast) {
    const today = vnToday();
    for (const r of db
      .prepare(
        `SELECT sc.product_id, SUM(sc.qty) AS n
           FROM spa_appointment a JOIN spa_appointment_service x ON x.appointment_id = a.id
           JOIN spa_service_consumable sc ON sc.service_id = x.service_id
          WHERE a.start_at >= ? AND a.start_at <= ? AND a.status NOT IN ('huy','khong_den')
          GROUP BY sc.product_id`,
      )
      .all(dayLo(today), dayHi(addDays(today, p.forecast_days))) as { product_id: string; n: number }[]) need.set(r.product_id, r.n);
  }
  return lowStockResult(p, stock, need, canForecast);
}

// ---------- 9. Soát dữ liệu ----------

/** SQL SQLite của từng loại lỗi dữ liệu; `since` = đầu ngày (days) ngày trước, `today` = đầu ngày hôm nay. */
const DATA_ISSUE_SQL: Record<(typeof DATA_ISSUE_KINDS)[number]['kind'], (since: string, today: string) => [string, unknown[]]> = {
  'payment-khac': (since) => ["SELECT code AS ref FROM spa_payment WHERE method = 'khac' AND paid_at >= ? ORDER BY paid_at DESC", [since]],
  'service-duration': () => ["SELECT code || ' ' || name AS ref FROM spa_service WHERE status = 'active' AND needs_duration = 1", []],
  'arrived-no-order': (since) => ["SELECT code AS ref FROM spa_appointment WHERE status = 'da_den' AND order_id IS NULL AND start_at >= ? ORDER BY start_at DESC", [since]],
  'online-unhandled': () => ["SELECT code AS ref FROM spa_appointment WHERE status = 'dat_online' ORDER BY start_at", []],
  'past-unconfirmed': (since, today) => [
    "SELECT code AS ref FROM spa_appointment WHERE status IN ('chua_xac_nhan','xac_nhan') AND end_at < ? AND start_at >= ? ORDER BY start_at DESC",
    [today, since],
  ],
  'stock-negative': () => [
    "SELECT pr.code || ' ' || pr.name || ' (tồn ' || s.qty || ')' AS ref FROM spa_stock s JOIN spa_product pr ON pr.id = s.product_id WHERE s.qty < 0 ORDER BY s.qty",
    [],
  ],
  'customer-no-source': (since) => [
    'SELECT code AS ref FROM spa_customer WHERE deleted_at IS NULL AND source_id IS NULL AND substr(created_at, 1, 10) >= ? ORDER BY created_at DESC',
    [since.slice(0, 10)],
  ],
  'usage-no-staff': (since) => ['SELECT order_id AS ref FROM spa_card_usage WHERE voided_at IS NULL AND staff_id IS NULL AND used_at >= ?', [since]],
};

export function spa_data_quality_issues(db: Db, params: Partial<SpaDataQualityParams> = {}): SpaDataQualityResult {
  const p = spaDataQualityParams.parse(params);
  const since = dayLo(addDays(vnToday(), -p.days));
  const today = dayLo(vnToday());
  const out: SpaDataIssue[] = [];
  const missing: string[] = [];
  for (const def of DATA_ISSUE_KINDS) {
    const m = missingTables(db, [...def.tables]);
    if (m.length) {
      missing.push(...m.filter((x) => !missing.includes(x)));
      continue;
    }
    const [sql, args] = DATA_ISSUE_SQL[def.kind](since, today);
    const rows = db.prepare(sql).all(...args) as { ref: string }[];
    const issue = dataIssue(p, def, rows.map((r) => r.ref));
    if (issue) out.push(issue);
  }
  let rate: SpaPaymentMethodRate | null = null;
  if (hasTable(db, 'spa_payment')) {
    // Bỏ phiếu đối ứng và phiếu gốc đã bị đối ứng: chúng không phải tiền thu thật.
    const r = db
      .prepare(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN p.method <> 'khac' THEN 1 ELSE 0 END) AS specific
           FROM spa_payment p
          WHERE p.paid_at >= ? AND p.reverses_payment_id IS NULL
            AND NOT EXISTS (SELECT 1 FROM spa_payment x WHERE x.reverses_payment_id = p.id)`,
      )
      .get(since) as { total: number; specific: number | null };
    rate = paymentRate(r.total, r.specific);
  }
  return dataQualityResult(p, out, missing, rate);
}

// ---------- 10. Nguồn khách → doanh thu ----------

export function spa_customer_sources(db: Db, params: Partial<SpaCustomerSourcesParams> = {}): SpaCustomerSourcesResult {
  const p = spaCustomerSourcesParams.parse(params);
  const { from, to } = sourcesPeriod(p);
  const miss = missingTables(db, ['spa_customer', 'spa_order']);
  if (miss.length) return { ...empty<SpaSourceRow>(miss, 'nguồn khách'), period: { from, to } };
  const hasSrc = hasTable(db, 'spa_customer_source');
  const rows = db
    .prepare(
      `WITH cs AS (
         SELECT c.id, ${hasSrc ? "IFNULL(src.name, 'Chưa ghi nguồn')" : "'Chưa ghi nguồn'"} AS source, c.created_at
           FROM spa_customer c ${hasSrc ? 'LEFT JOIN spa_customer_source src ON src.id = c.source_id' : ''}
          WHERE c.deleted_at IS NULL
       ), od AS (
         SELECT customer_id, COUNT(*) AS orders, SUM(total) AS revenue, SUM(paid) AS paid
           FROM spa_order WHERE status <> 'huy' AND kind = 'ban' AND ordered_at >= ? AND ordered_at <= ? GROUP BY customer_id
       )
       SELECT cs.source,
              SUM(CASE WHEN substr(cs.created_at, 1, 10) BETWEEN ? AND ? THEN 1 ELSE 0 END) AS new_customers,
              COUNT(od.customer_id) AS buying_customers,
              IFNULL(SUM(od.orders), 0) AS orders, IFNULL(SUM(od.revenue), 0) AS revenue, IFNULL(SUM(od.paid), 0) AS paid
         FROM cs LEFT JOIN od ON od.customer_id = cs.id
        GROUP BY cs.source
       HAVING new_customers > 0 OR buying_customers > 0
        ORDER BY revenue DESC`,
    )
    .all(dayLo(from), dayHi(to), from, to) as SpaSourceRow[];
  return sourcesResult(from, to, rows, hasSrc);
}

// ---------- 11. KPI từng KTV / nhân viên ----------

export function spa_staff_kpi(db: Db, params: Partial<SpaStaffKpiParams> = {}): SpaStaffKpiResult {
  const p = spaStaffKpiParams.parse(params);
  const { from, to } = kpiPeriod(p);
  const miss = missingTables(db, ['spa_staff']);
  if (miss.length) return { ...empty<SpaStaffKpiRow>(miss, 'KPI nhân viên'), period: { from, to } };
  const lo = dayLo(from);
  const hi = dayHi(to);
  const sub = (tables: string[], sql: string) => (missingTables(db, tables).length ? '0' : `(${sql})`);
  const rows = db
    .prepare(
      `SELECT st.id AS staff_id, IFNULL(st.nickname, st.full_name) AS staff,
              ${sub(['spa_order_line', 'spa_order'], "SELECT IFNULL(SUM(l.amount),0) FROM spa_order_line l JOIN spa_order o ON o.id = l.order_id WHERE l.staff_id = st.id AND o.status <> 'huy' AND o.ordered_at >= $lo AND o.ordered_at <= $hi")} AS line_revenue,
              ${sub(['spa_order_line', 'spa_order'], "SELECT COUNT(*) FROM spa_order_line l JOIN spa_order o ON o.id = l.order_id WHERE l.staff_id = st.id AND o.status <> 'huy' AND o.ordered_at >= $lo AND o.ordered_at <= $hi")} AS lines,
              ${sub(['spa_card_usage'], 'SELECT COUNT(*) FROM spa_card_usage u WHERE u.staff_id = st.id AND u.voided_at IS NULL AND u.used_at >= $lo AND u.used_at <= $hi')} AS sessions_done,
              ${sub(['spa_appointment', 'spa_appointment_staff'], "SELECT COUNT(*) FROM spa_appointment_staff x JOIN spa_appointment a ON a.id = x.appointment_id WHERE x.staff_id = st.id AND a.status <> 'huy' AND a.start_at >= $lo AND a.start_at <= $hi")} AS appointments,
              ${sub(['spa_appointment', 'spa_appointment_staff'], "SELECT COUNT(*) FROM spa_appointment_staff x JOIN spa_appointment a ON a.id = x.appointment_id WHERE x.staff_id = st.id AND a.status = 'khong_den' AND a.start_at >= $lo AND a.start_at <= $hi")} AS no_shows,
              ${sub(['spa_commission', 'spa_order'], "SELECT IFNULL(SUM(cm.amount),0) FROM spa_commission cm JOIN spa_order o ON o.id = cm.order_id WHERE cm.staff_id = st.id AND o.status <> 'huy' AND o.ordered_at >= $lo AND o.ordered_at <= $hi")} AS commission
         FROM spa_staff st WHERE st.status = 'active'
        ORDER BY line_revenue DESC, sessions_done DESC`,
    )
    .all({ lo, hi }) as SpaStaffKpiRow[];
  return staffKpiResult(from, to, rows);
}

// ---------- 12. Bảng giá dịch vụ & gói ----------

export function spa_service_catalog(db: Db, params: Partial<SpaServiceCatalogParams> = {}): SpaServiceCatalogResult {
  const p = spaServiceCatalogParams.parse(params);
  const miss = missingTables(db, ['spa_service']);
  if (miss.length) return { ...empty<unknown>(miss, 'bảng giá'), services: [], packages: [] };
  const like = p.q ? `%${p.q}%` : '%';
  const hasCat = hasTable(db, 'spa_service_category');
  const services = db
    .prepare(
      `SELECT s.code, s.name, ${hasCat ? 'cat.name' : 'NULL'} AS category, s.price,
              CASE WHEN s.sale_price > 0 THEN s.sale_price ELSE NULL END AS sale_price,
              CASE WHEN s.needs_duration = 1 THEN NULL ELSE s.duration_min END AS duration_min, s.description
         FROM spa_service s ${hasCat ? 'LEFT JOIN spa_service_category cat ON cat.id = s.category_id' : ''}
        WHERE s.status = 'active' AND s.name LIKE ? ORDER BY ${hasCat ? 'cat.sort, ' : ''}s.sort, s.name`,
    )
    .all(like);
  const hasPkg = hasTable(db, 'spa_package') && hasTable(db, 'spa_package_service');
  const packages = hasPkg
    ? (db
        .prepare(
          `SELECT pk.id, pk.code, pk.name, pk.scope, pk.face_value, pk.sale_price, pk.validity_days, pk.session_gap_days, pk.unlimited, pk.note
             FROM spa_package pk WHERE pk.status = 'active' AND pk.name LIKE ? ORDER BY pk.name`,
        )
        .all(like) as { id: string; [k: string]: unknown }[]).map(({ id, ...pk }) => ({
        ...pk,
        services: db
          .prepare('SELECT s.name, ps.sessions FROM spa_package_service ps JOIN spa_service s ON s.id = ps.service_id WHERE ps.package_id = ?')
          .all(id),
      }))
    : [];
  return serviceCatalogResult(services, packages, hasPkg);
}
