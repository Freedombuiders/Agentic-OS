// Lenxy SMP — truy vấn ĐỌC cho agent AIOS / MCP, bản Postgres. Cùng tên, cùng tham số, cùng DTO với ./repo.ts.
// Khác bản SQLite:
//   - Không kiểm bảng: mọi bảng spa đã có trên Postgres, nên partial/missing luôn như khi đủ bảng.
//   - Thời điểm so bằng timestamptz, khoảng nửa mở [đầu ngày, đầu ngày kế) theo giờ Việt Nam; "số ngày đã qua"
//     tính bằng epoch thay cho julianday; cắt ngày dùng (col AT TIME ZONE 'Asia/Ho_Chi_Minh')::date.
//   - LIKE của SQLite không phân biệt hoa thường (ASCII) → ILIKE.
//   - Cờ boolean trả 0/1 như SQLite (spa_package.unlimited).
// Mọi hàm chỉ SELECT.
import { sql, type RawBuilder } from 'kysely';
import type { SpaExec } from '../db/pg.js';
import type { PgImpl } from '../db/bind.js';
import type { OpsOps } from './store.js';
import {
  aftercareResult,
  addDays,
  appointmentsDayResult,
  cardsRemainingResult,
  careResult,
  DATA_ISSUE_KINDS,
  dataIssue,
  dataQualityResult,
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
  vnStart,
  vnToday,
  type SpaAftercareDueParams,
  type SpaAftercareRaw,
  type SpaAftercareRow,
  type SpaAgentResult,
  type SpaAppointmentsDayResult,
  type SpaApptDayRaw,
  type SpaCardRemainingRow,
  type SpaCardsWithRemainingParams,
  type SpaCareRow,
  type SpaCustomerSourcesParams,
  type SpaCustomerSourcesResult,
  type SpaCustomersNeedingCareParams,
  type SpaDataIssue,
  type SpaDataQualityParams,
  type SpaDataQualityResult,
  type SpaFreeSlotsParams,
  type SpaFreeSlotsResult,
  type SpaLowStockParams,
  type SpaLowStockRow,
  type SpaOpenDebtRow,
  type SpaOpenDebtsParams,
  type SpaOpenDebtsResult,
  type SpaRevenueSummary,
  type SpaRevenueSummaryParams,
  type SpaServiceCatalogParams,
  type SpaServiceCatalogResult,
  type SpaSourceRow,
  type SpaStaffKpiParams,
  type SpaStaffKpiResult,
  type SpaStaffKpiRow,
} from './common.js';

const rowsOf = async <T>(x: SpaExec, q: RawBuilder<T>): Promise<T[]> => (await q.execute(x)).rows;
/** Ngày nghiệp vụ (giờ Việt Nam) của một cột timestamptz. */
const vnDate = (col: string) => sql`(${sql.ref(col)} AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;
/** Số giây đã trôi qua kể từ một cột timestamptz. */
const ageSec = (col: string) => sql`extract(epoch from (now() - ${sql.ref(col)}))`;

// ---------- 1. Khách cần chăm sóc ----------

export async function spa_customers_needing_care(x: SpaExec, params: Partial<SpaCustomersNeedingCareParams> = {}): Promise<SpaAgentResult<SpaCareRow>> {
  const p = spaCustomersNeedingCareParams.parse(params);
  const rows = await rowsOf(
    x,
    sql<SpaCareRow>`WITH visit AS (
         SELECT customer_id, MAX(ordered_at) AS last_visit_at, SUM(total) AS total_spend, SUM(debt) AS debt
           FROM spa_order WHERE status <> 'huy' AND customer_id IS NOT NULL GROUP BY customer_id
       )
       SELECT c.id AS customer_id, c.code, c.full_name, c.phone,
              v.last_visit_at,
              trunc(extract(epoch from (now() - COALESCE(v.last_visit_at, c.created_at))) / 86400)::int AS days_since_visit,
              COALESCE(v.total_spend, 0) AS total_spend,
              COALESCE(v.debt, 0) AS debt,
              (SELECT COUNT(*) FROM spa_card k WHERE k.customer_id = c.id AND k.status = 'active') AS active_cards,
              (SELECT l.name_snapshot FROM spa_order_line l
                 JOIN spa_order o2 ON o2.id = l.order_id
                WHERE o2.customer_id = c.id AND o2.status <> 'huy' AND l.kind IN ('dich_vu','tru_buoi','goi_lieu_trinh')
                ORDER BY o2.ordered_at DESC LIMIT 1) AS last_service
         FROM spa_customer c
         LEFT JOIN visit v ON v.customer_id = c.id
        WHERE c.deleted_at IS NULL
          AND ( (v.last_visit_at IS NOT NULL AND ${ageSec('v.last_visit_at')} >= ${p.days}::int * 86400)
                ${p.include_never ? sql`OR v.last_visit_at IS NULL` : sql``} )
        ORDER BY (v.last_visit_at IS NULL), v.last_visit_at ASC
        LIMIT ${p.limit}::int`,
  );
  return careResult(p, rows, true);
}

// ---------- 2. Thẻ còn buổi chưa đặt lịch ----------

export async function spa_cards_with_remaining_sessions(
  x: SpaExec,
  params: Partial<SpaCardsWithRemainingParams> = {},
): Promise<SpaAgentResult<SpaCardRemainingRow>> {
  const p = spaCardsWithRemainingParams.parse(params);
  const rows = await rowsOf(
    x,
    sql<Omit<SpaCardRemainingRow, 'unused_value'>>`SELECT t.card_id, t.code, t.customer_id, t.customer_name, t.phone, t.package_name,
              t.total_sessions, t.used_sessions, t.remaining, t.value, t.paid, t.expires_at, t.next_appointment_at
         FROM (
           SELECT k.id AS card_id, k.code, k.customer_id, cus.full_name AS customer_name, cus.phone, pk.name AS package_name,
                  COALESCE(SUM(i.total), 0) AS total_sessions,
                  COALESCE(SUM(i.used), 0) AS used_sessions,
                  COALESCE(SUM(i.total - i.used), 0) AS remaining,
                  k.value, k.paid, k.expires_at, k.created_at,
                  (SELECT MIN(a.start_at) FROM spa_appointment a
                    WHERE a.customer_id = k.customer_id AND a.start_at >= now()
                      AND a.status NOT IN ('huy','khong_den')) AS next_appointment_at
             FROM spa_card k
             JOIN spa_card_item i ON i.card_id = k.id
             LEFT JOIN spa_customer cus ON cus.id = k.customer_id
             LEFT JOIN spa_package pk ON pk.id = k.package_id
            WHERE k.status = 'active'
            GROUP BY k.id, cus.id, pk.id
         ) t
        WHERE t.remaining >= ${p.min_remaining}::int
          ${p.only_unscheduled ? sql`AND t.next_appointment_at IS NULL` : sql``}
        ORDER BY t.remaining DESC, t.created_at ASC
        LIMIT ${p.limit}::int`,
  );
  return cardsRemainingResult(p, rows, true);
}

// ---------- 3. Công nợ đang mở ----------

export async function spa_open_debts(x: SpaExec, params: Partial<SpaOpenDebtsParams> = {}): Promise<SpaOpenDebtsResult> {
  const p = spaOpenDebtsParams.parse(params);
  const where = sql`WHERE o.debt >= ${Math.max(1, p.min_amount)}::bigint AND o.status <> 'huy'
                      AND ${ageSec('o.ordered_at')} >= ${p.older_than_days}::int * 86400`;
  const rows = await rowsOf(
    x,
    sql<SpaOpenDebtRow>`SELECT o.id AS order_id, o.code AS order_code, o.customer_id,
              cus.full_name AS customer_name, cus.phone AS phone,
              o.total, o.paid, o.debt, o.status, o.ordered_at,
              trunc(${ageSec('o.ordered_at')} / 86400)::int AS days_open
         FROM spa_order o
         LEFT JOIN spa_customer cus ON cus.id = o.customer_id
         ${where}
        ORDER BY o.ordered_at ASC
        LIMIT ${p.limit}::int`,
  );
  const [sum] = await rowsOf(x, sql<{ n: number }>`SELECT COALESCE(SUM(o.debt), 0) AS n FROM spa_order o ${where}`);
  return openDebtsResult(rows, sum?.n ?? 0);
}

// ---------- 4. Doanh thu theo kỳ ----------

export async function spa_revenue_summary(x: SpaExec, params: Partial<SpaRevenueSummaryParams> = {}): Promise<SpaRevenueSummary> {
  const p = spaRevenueSummaryParams.parse(params);
  const { from, to } = revenuePeriod(p);
  const lo = vnStart(from);
  const hi = vnStart(addDays(to, 1));
  const base = revenueBase(from, to);
  const [o] = await rowsOf(
    x,
    sql<SpaRevenueSummary['orders']>`SELECT COUNT(*) AS count, COALESCE(SUM(total), 0) AS total, COALESCE(SUM(paid), 0) AS paid,
              COALESCE(SUM(debt), 0) AS debt
         FROM spa_order WHERE status <> 'huy' AND ordered_at >= ${lo}::timestamptz AND ordered_at < ${hi}::timestamptz`,
  );
  if (o) base.orders = o;
  for (const r of await rowsOf(
    x,
    sql<{ method: string; n: number }>`SELECT method, COALESCE(SUM(amount), 0) AS n FROM spa_payment
        WHERE paid_at >= ${lo}::timestamptz AND paid_at < ${hi}::timestamptz GROUP BY method ORDER BY n DESC`,
  )) {
    base.by_method[r.method] = r.n;
  }
  const [c] = await rowsOf(
    x,
    sql<{ cin: number; cout: number }>`SELECT COALESCE(SUM(CASE WHEN kind = 'thu' THEN amount ELSE 0 END), 0) AS cin,
              COALESCE(SUM(CASE WHEN kind = 'chi' THEN amount ELSE 0 END), 0) AS cout
         FROM spa_cash_entry WHERE entry_at >= ${lo}::timestamptz AND entry_at < ${hi}::timestamptz`,
  );
  base.cash = { in: c?.cin ?? 0, out: c?.cout ?? 0 };
  base.by_month = await rowsOf(
    x,
    sql<{ month: string; gross: number }>`SELECT to_char(ordered_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') AS month,
              COALESCE(SUM(total), 0) AS gross
         FROM spa_order WHERE status <> 'huy' AND ordered_at >= now() - interval '12 months'
        GROUP BY 1 ORDER BY 1`,
  );
  return revenueFinish(base, []);
}

// ---------- 5. Lịch trong ngày ----------

export async function spa_appointments_day(x: SpaExec, params: Partial<{ date: string; staff_id: string }> = {}): Promise<SpaAppointmentsDayResult> {
  const p = spaAppointmentsDayParams.parse(params);
  const date = p.date || vnToday();
  const staffFilter = p.staff_id
    ? sql`AND EXISTS (SELECT 1 FROM spa_appointment_staff x WHERE x.appointment_id = a.id AND x.staff_id = ${p.staff_id})`
    : sql``;
  const rows = await rowsOf(
    x,
    sql<SpaApptDayRaw>`SELECT a.id AS appointment_id, a.code, a.start_at, a.end_at, a.status, a.source, a.customer_id, a.note,
              COALESCE(c.full_name, a.walkin_name) AS customer_name,
              COALESCE(c.phone, a.walkin_phone) AS phone,
              (SELECT string_agg(s.name, ', ') FROM spa_appointment_service x JOIN spa_service s ON s.id = x.service_id
                WHERE x.appointment_id = a.id) AS services,
              (SELECT string_agg(COALESCE(st.nickname, st.full_name), ', ') FROM spa_appointment_staff x JOIN spa_staff st ON st.id = x.staff_id
                WHERE x.appointment_id = a.id) AS staff,
              a.reminded_at IS NOT NULL AS reminded
         FROM spa_appointment a
         LEFT JOIN spa_customer c ON c.id = a.customer_id
        WHERE a.start_at >= ${vnStart(date)}::timestamptz AND a.start_at < ${vnStart(addDays(date, 1))}::timestamptz ${staffFilter}
        ORDER BY a.start_at`,
  );
  return appointmentsDayResult(date, rows, []);
}

// ---------- 6. Giờ trống ----------

export async function spa_free_slots(x: SpaExec, params: Partial<SpaFreeSlotsParams> = {}): Promise<SpaFreeSlotsResult> {
  const p = spaFreeSlotsParams.parse(params);
  const date = p.date || vnToday();
  const staff = await rowsOf(
    x,
    sql<{ id: string; name: string }>`SELECT id, COALESCE(nickname, full_name) AS name FROM spa_staff
        WHERE status = 'active' AND bookable ORDER BY full_name`,
  );
  const busy = await rowsOf(
    x,
    sql<{ staff_id: string; start_at: string; end_at: string }>`SELECT x.staff_id, a.start_at, a.end_at
         FROM spa_appointment a JOIN spa_appointment_staff x ON x.appointment_id = a.id
        WHERE a.start_at >= ${vnStart(date)}::timestamptz AND a.start_at < ${vnStart(addDays(date, 1))}::timestamptz
          AND a.status NOT IN ('huy','khong_den') ORDER BY a.start_at`,
  );
  return freeSlotsResult(p, date, staff, busy);
}

// ---------- 7. Chăm sóc sau buổi ----------

export async function spa_aftercare_due(x: SpaExec, params: Partial<SpaAftercareDueParams> = {}): Promise<SpaAgentResult<SpaAftercareRow>> {
  const p = spaAftercareDueParams.parse(params);
  const today = vnToday();
  const rows = await rowsOf(
    x,
    sql<SpaAftercareRaw>`SELECT k.customer_id, k.code AS card_code, c.full_name AS customer_name, c.phone,
              (SELECT name FROM spa_service s WHERE s.id = i.service_id) AS service,
              u.seq AS session_no, i.total AS sessions_total, i.used, u.used_at,
              pk.session_gap_days AS gap,
              (SELECT MIN(a.start_at) FROM spa_appointment a WHERE a.customer_id = k.customer_id AND a.start_at > u.used_at
                  AND a.status NOT IN ('huy','khong_den')) AS next_appointment_at
         FROM spa_card_usage u
         JOIN spa_card_item i ON i.id = u.card_item_id
         JOIN spa_card k ON k.id = i.card_id
         LEFT JOIN spa_customer c ON c.id = k.customer_id
         LEFT JOIN spa_package pk ON pk.id = k.package_id
        WHERE u.voided_at IS NULL AND u.used_at >= ${vnStart(addDays(today, -p.days))}::timestamptz
          AND u.seq = (SELECT MAX(u2.seq) FROM spa_card_usage u2 WHERE u2.card_item_id = u.card_item_id AND u2.voided_at IS NULL)
        ORDER BY u.used_at DESC
        LIMIT ${p.limit}::int`,
  );
  return aftercareResult(p, today, rows, true, true);
}

// ---------- 8. Kho: tồn thấp + vật tư cần cho lịch sắp tới ----------

export async function spa_low_stock(x: SpaExec, params: Partial<SpaLowStockParams> = {}): Promise<SpaAgentResult<SpaLowStockRow>> {
  const p = spaLowStockParams.parse(params);
  const stock = await rowsOf(
    x,
    sql<Omit<SpaLowStockRow, 'needed' | 'shortage' | 'negative'>>`SELECT pr.id AS product_id, pr.code, pr.name, pr.kind, pr.base_unit AS unit,
              COALESCE(SUM(s.qty), 0) AS qty
         FROM spa_product pr LEFT JOIN spa_stock s ON s.product_id = pr.id
        WHERE pr.status = 'active' GROUP BY pr.id`,
  );
  const today = vnToday();
  const need = new Map<string, number>();
  for (const r of await rowsOf(
    x,
    sql<{ product_id: string; n: number }>`SELECT sc.product_id, SUM(sc.qty) AS n
         FROM spa_appointment a JOIN spa_appointment_service x ON x.appointment_id = a.id
         JOIN spa_service_consumable sc ON sc.service_id = x.service_id
        WHERE a.start_at >= ${vnStart(today)}::timestamptz AND a.start_at < ${vnStart(addDays(today, p.forecast_days + 1))}::timestamptz
          AND a.status NOT IN ('huy','khong_den')
        GROUP BY sc.product_id`,
  )) {
    need.set(r.product_id, r.n);
  }
  return lowStockResult(p, stock, need, true);
}

// ---------- 9. Soát dữ liệu ----------

const DATA_ISSUE_SQL_PG: Record<(typeof DATA_ISSUE_KINDS)[number]['kind'], (since: string, today: string, sinceDay: string) => RawBuilder<{ ref: string }>> = {
  'payment-khac': (since) =>
    sql`SELECT code AS ref FROM spa_payment WHERE method = 'khac' AND paid_at >= ${since}::timestamptz ORDER BY paid_at DESC`,
  'service-duration': () => sql`SELECT code || ' ' || name AS ref FROM spa_service WHERE status = 'active' AND needs_duration`,
  'arrived-no-order': (since) =>
    sql`SELECT code AS ref FROM spa_appointment WHERE status = 'da_den' AND order_id IS NULL AND start_at >= ${since}::timestamptz ORDER BY start_at DESC`,
  'online-unhandled': () => sql`SELECT code AS ref FROM spa_appointment WHERE status = 'dat_online' ORDER BY start_at`,
  'past-unconfirmed': (since, today) =>
    sql`SELECT code AS ref FROM spa_appointment WHERE status IN ('chua_xac_nhan','xac_nhan')
          AND end_at < ${today}::timestamptz AND start_at >= ${since}::timestamptz ORDER BY start_at DESC`,
  'stock-negative': () =>
    // Số tồn in như SQLite in REAL: số nguyên vẫn có ".0" (-2 → "-2.0").
    sql`SELECT pr.code || ' ' || pr.name || ' (tồn '
              || CASE WHEN s.qty = trunc(s.qty) THEN trunc(s.qty)::bigint::text || '.0' ELSE s.qty::text END || ')' AS ref
         FROM spa_stock s JOIN spa_product pr ON pr.id = s.product_id
         WHERE s.qty < 0 ORDER BY s.qty`,
  'customer-no-source': (_since, _today, sinceDay) =>
    sql`SELECT code AS ref FROM spa_customer WHERE deleted_at IS NULL AND source_id IS NULL
          AND ${vnDate('created_at')} >= ${sinceDay}::date ORDER BY created_at DESC`,
  'usage-no-staff': (since) =>
    sql`SELECT order_id AS ref FROM spa_card_usage WHERE voided_at IS NULL AND staff_id IS NULL AND used_at >= ${since}::timestamptz`,
};

export async function spa_data_quality_issues(x: SpaExec, params: Partial<SpaDataQualityParams> = {}): Promise<SpaDataQualityResult> {
  const p = spaDataQualityParams.parse(params);
  const sinceDay = addDays(vnToday(), -p.days);
  const since = vnStart(sinceDay);
  const today = vnStart(vnToday());
  const out: SpaDataIssue[] = [];
  for (const def of DATA_ISSUE_KINDS) {
    const rows = await rowsOf(x, DATA_ISSUE_SQL_PG[def.kind](since, today, sinceDay));
    const issue = dataIssue(p, def, rows.map((r) => r.ref));
    if (issue) out.push(issue);
  }
  // Bỏ phiếu đối ứng và phiếu gốc đã bị đối ứng: chúng không phải tiền thu thật.
  const [r] = await rowsOf(
    x,
    sql<{ total: number; specific: number | null }>`SELECT COUNT(*) AS total, SUM(CASE WHEN p.method <> 'khac' THEN 1 ELSE 0 END) AS specific
         FROM spa_payment p
        WHERE p.paid_at >= ${since}::timestamptz AND p.reverses_payment_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM spa_payment x WHERE x.reverses_payment_id = p.id)`,
  );
  return dataQualityResult(p, out, [], paymentRate(r?.total ?? 0, r?.specific ?? null));
}

// ---------- 10. Nguồn khách → doanh thu ----------

export async function spa_customer_sources(x: SpaExec, params: Partial<SpaCustomerSourcesParams> = {}): Promise<SpaCustomerSourcesResult> {
  const p = spaCustomerSourcesParams.parse(params);
  const { from, to } = sourcesPeriod(p);
  const rows = await rowsOf(
    x,
    sql<SpaSourceRow>`WITH cs AS (
         SELECT c.id, COALESCE(src.name, 'Chưa ghi nguồn') AS source, c.created_at
           FROM spa_customer c LEFT JOIN spa_customer_source src ON src.id = c.source_id
          WHERE c.deleted_at IS NULL
       ), od AS (
         SELECT customer_id, COUNT(*) AS orders, SUM(total) AS revenue, SUM(paid) AS paid
           FROM spa_order WHERE status <> 'huy' AND kind = 'ban'
            AND ordered_at >= ${vnStart(from)}::timestamptz AND ordered_at < ${vnStart(addDays(to, 1))}::timestamptz
          GROUP BY customer_id
       )
       SELECT * FROM (
         SELECT cs.source,
                SUM(CASE WHEN ${vnDate('cs.created_at')} BETWEEN ${from}::date AND ${to}::date THEN 1 ELSE 0 END) AS new_customers,
                COUNT(od.customer_id) AS buying_customers,
                COALESCE(SUM(od.orders), 0) AS orders, COALESCE(SUM(od.revenue), 0) AS revenue, COALESCE(SUM(od.paid), 0) AS paid
           FROM cs LEFT JOIN od ON od.customer_id = cs.id
          GROUP BY cs.source
       ) t
       WHERE t.new_customers > 0 OR t.buying_customers > 0
       ORDER BY t.revenue DESC`,
  );
  return sourcesResult(from, to, rows, true);
}

// ---------- 11. KPI từng KTV / nhân viên ----------

export async function spa_staff_kpi(x: SpaExec, params: Partial<SpaStaffKpiParams> = {}): Promise<SpaStaffKpiResult> {
  const p = spaStaffKpiParams.parse(params);
  const { from, to } = kpiPeriod(p);
  const lo = sql`${vnStart(from)}::timestamptz`;
  const hi = sql`${vnStart(addDays(to, 1))}::timestamptz`;
  const rows = await rowsOf(
    x,
    sql<SpaStaffKpiRow>`SELECT st.id AS staff_id, COALESCE(st.nickname, st.full_name) AS staff,
              (SELECT COALESCE(SUM(l.amount), 0) FROM spa_order_line l JOIN spa_order o ON o.id = l.order_id
                WHERE l.staff_id = st.id AND o.status <> 'huy' AND o.ordered_at >= ${lo} AND o.ordered_at < ${hi}) AS line_revenue,
              (SELECT COUNT(*) FROM spa_order_line l JOIN spa_order o ON o.id = l.order_id
                WHERE l.staff_id = st.id AND o.status <> 'huy' AND o.ordered_at >= ${lo} AND o.ordered_at < ${hi}) AS lines,
              (SELECT COUNT(*) FROM spa_card_usage u
                WHERE u.staff_id = st.id AND u.voided_at IS NULL AND u.used_at >= ${lo} AND u.used_at < ${hi}) AS sessions_done,
              (SELECT COUNT(*) FROM spa_appointment_staff x JOIN spa_appointment a ON a.id = x.appointment_id
                WHERE x.staff_id = st.id AND a.status <> 'huy' AND a.start_at >= ${lo} AND a.start_at < ${hi}) AS appointments,
              (SELECT COUNT(*) FROM spa_appointment_staff x JOIN spa_appointment a ON a.id = x.appointment_id
                WHERE x.staff_id = st.id AND a.status = 'khong_den' AND a.start_at >= ${lo} AND a.start_at < ${hi}) AS no_shows,
              (SELECT COALESCE(SUM(cm.amount), 0) FROM spa_commission cm JOIN spa_order o ON o.id = cm.order_id
                WHERE cm.staff_id = st.id AND o.status <> 'huy' AND o.ordered_at >= ${lo} AND o.ordered_at < ${hi}) AS commission
         FROM spa_staff st WHERE st.status = 'active'
        ORDER BY line_revenue DESC, sessions_done DESC`,
  );
  return staffKpiResult(from, to, rows);
}

// ---------- 12. Bảng giá dịch vụ & gói ----------

export async function spa_service_catalog(x: SpaExec, params: Partial<SpaServiceCatalogParams> = {}): Promise<SpaServiceCatalogResult> {
  const p = spaServiceCatalogParams.parse(params);
  const like = p.q ? `%${p.q}%` : '%';
  const services = await rowsOf(
    x,
    sql<Record<string, unknown>>`SELECT s.code, s.name, cat.name AS category, s.price,
              CASE WHEN s.sale_price > 0 THEN s.sale_price ELSE NULL END AS sale_price,
              CASE WHEN s.needs_duration THEN NULL ELSE s.duration_min END AS duration_min, s.description
         FROM spa_service s LEFT JOIN spa_service_category cat ON cat.id = s.category_id
        WHERE s.status = 'active' AND s.name ILIKE ${like}
        ORDER BY cat.sort NULLS FIRST, s.sort, s.name`,
  );
  const pkgs = await rowsOf(
    x,
    sql<{ id: string; [k: string]: unknown }>`SELECT pk.id, pk.code, pk.name, pk.scope, pk.face_value, pk.sale_price, pk.validity_days,
              pk.session_gap_days, pk.unlimited::int AS unlimited, pk.note
         FROM spa_package pk WHERE pk.status = 'active' AND pk.name ILIKE ${like} ORDER BY pk.name`,
  );
  const packages: unknown[] = [];
  for (const { id, ...pk } of pkgs) {
    const services = await rowsOf(
      x,
      sql`SELECT s.name, ps.sessions FROM spa_package_service ps JOIN spa_service s ON s.id = ps.service_id WHERE ps.package_id = ${id}`,
    );
    packages.push({ ...pk, services });
  }
  return serviceCatalogResult(services, packages, true);
}

export const opsPgImpl: PgImpl<OpsOps> = {
  spa_customers_needing_care,
  spa_cards_with_remaining_sessions,
  spa_open_debts,
  spa_revenue_summary,
  spa_appointments_day,
  spa_free_slots,
  spa_aftercare_due,
  spa_low_stock,
  spa_data_quality_issues,
  spa_customer_sources,
  spa_staff_kpi,
  spa_service_catalog,
};
