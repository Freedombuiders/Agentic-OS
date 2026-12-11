// Tổng quan tài chính, dự báo dòng tiền 13 tuần và radar rủi ro. Mọi hàm nhận db và `today` (YYYY-MM-DD) để kiểm thử cố định.
// Quy ước: Doanh thu = đợt CRM đã thu + tiền vào doanh-thu/thu-khac chưa ghép CRM. Chi phí = tiền ra (trừ chuyển nội bộ, vay vốn) + Meta Ads khi sổ chưa có khoản quảng cáo cùng tháng.
import type { AiosDb } from '../db.js';
import {
  KT_CATEGORY_LABEL, KT_NON_PNL,
  type KtCategory, type KtForecast, type KtForecastWeek, type KtMonthPoint, type KtOverview, type KtRisk, type KtRiskLevel, type KtSettings, type KtSourceStatus,
} from '@aios/shared';
import { listRecurring } from './ledger.js';
import { receivables } from './receivables.js';
import { occurrences } from './schedule.js';
import { getSettings } from './settings.js';
import { addDays, addMonths, dayLabel, diffDays, fmtVnd, mondayOf, monthOf, todayStr } from './util.js';

const viDate = (d: string): string => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

const NON_PNL_SQL = KT_NON_PNL.map((c) => `'${c}'`).join(',');
const REV_CATS = "'doanh-thu','thu-khac'";
const round1 = (n: number) => Math.round(n * 10) / 10;

// ---------- truy vấn gốc ----------

/** Doanh thu theo tháng trong [fromMonth, toMonth]. */
async function revenueByMonth(db: AiosDb, fromMonth: string, toMonth: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const add = (m: string, v: number) => out.set(m, (out.get(m) ?? 0) + v);
  const crm = (await db
      .prepare(
        `SELECT substr(p.paid_at,1,7) AS m, SUM(COALESCE(p.paid_vnd, p.amount_vnd)) AS v
       FROM crm_payments p JOIN crm_contracts c ON c.id = p.contract_id
       WHERE c.deleted_at IS NULL AND c.status != 'huy' AND p.paid_at IS NOT NULL AND substr(p.paid_at,1,7) BETWEEN ? AND ? GROUP BY m`,
      )
      .all(fromMonth, toMonth)) as { m: string; v: number }[];
  for (const r of crm) add(r.m, r.v);
  const tx = (await db
      .prepare(
        `SELECT substr(t.date,1,7) AS m, SUM(t.amount_vnd) AS v
       FROM kt_transactions t LEFT JOIN crm_payments p ON p.id = t.crm_payment_id
       WHERE t.deleted_at IS NULL AND t.direction = 'thu' AND t.category IN (${REV_CATS})
         AND (t.crm_payment_id IS NULL OR p.paid_at IS NULL) AND substr(t.date,1,7) BETWEEN ? AND ? GROUP BY m`,
      )
      .all(fromMonth, toMonth)) as { m: string; v: number }[];
  for (const r of tx) add(r.m, r.v);
  return out;
}

async function revenueBetween(db: AiosDb, from: string, to: string): Promise<number> {
  const crm = (await db
      .prepare(
        `SELECT COALESCE(SUM(COALESCE(p.paid_vnd, p.amount_vnd)),0) AS v FROM crm_payments p JOIN crm_contracts c ON c.id = p.contract_id
       WHERE c.deleted_at IS NULL AND c.status != 'huy' AND p.paid_at IS NOT NULL AND substr(p.paid_at,1,10) BETWEEN ? AND ?`,
      )
      .get(from, to)) as { v: number };
  const tx = (await db
      .prepare(
        `SELECT COALESCE(SUM(t.amount_vnd),0) AS v FROM kt_transactions t LEFT JOIN crm_payments p ON p.id = t.crm_payment_id
       WHERE t.deleted_at IS NULL AND t.direction = 'thu' AND t.category IN (${REV_CATS}) AND (t.crm_payment_id IS NULL OR p.paid_at IS NULL) AND t.date BETWEEN ? AND ?`,
      )
      .get(from, to)) as { v: number };
  return crm.v + tx.v;
}

const META_FROM = `FROM mkt_ad_daily d LEFT JOIN mkt_ad_accounts a ON a.id = d.account_id WHERE d.level = 'campaign' AND UPPER(COALESCE(a.currency,'VND')) = 'VND'`;

async function metaByMonth(db: AiosDb, fromMonth: string, toMonth: string): Promise<Map<string, number>> {
  const rows = (await db.prepare(`SELECT substr(d.day,1,7) AS m, SUM(d.spend) AS v ${META_FROM} AND substr(d.day,1,7) BETWEEN ? AND ? GROUP BY m`).all(fromMonth, toMonth)) as { m: string; v: number }[];
  return new Map(rows.map((r) => [r.m, Math.round(r.v)]));
}
async function metaBetween(db: AiosDb, from: string, to: string): Promise<number> {
  const r = (await db.prepare(`SELECT COALESCE(SUM(d.spend),0) AS v ${META_FROM} AND d.day BETWEEN ? AND ?`).get(from, to)) as { v: number };
  return Math.round(r.v);
}
async function metaForeignNote(db: AiosDb): Promise<string | null> {
  const rows = (await db
      .prepare(
        `SELECT DISTINCT a.name, a.currency FROM mkt_ad_accounts a WHERE UPPER(a.currency) != 'VND' AND EXISTS (SELECT 1 FROM mkt_ad_daily d WHERE d.account_id = a.id AND d.spend > 0)`,
      )
      .all()) as { name: string; currency: string }[];
  if (!rows.length) return null;
  return `Bỏ qua chi quảng cáo của tài khoản không tính bằng VND: ${rows.map((r) => `${r.name} (${r.currency})`).join(', ')}. Nhập khoản quảng cáo vào sổ thu chi nếu cần tính.`;
}

/** Chi phí theo tháng và nhóm. Quảng cáo lấy từ sổ nếu tháng đó có khoản quang-cao, không thì từ Meta (tránh tính hai lần). */
async function costByMonth(db: AiosDb, fromMonth: string, toMonth: string): Promise<{ cost: Map<string, Map<KtCategory, number>>; adsFromMeta: Set<string> }> {
  const cost = new Map<string, Map<KtCategory, number>>();
  const adsFromMeta = new Set<string>();
  const add = (m: string, c: KtCategory, v: number) => {
    const mm = cost.get(m) ?? new Map<KtCategory, number>();
    mm.set(c, (mm.get(c) ?? 0) + v);
    cost.set(m, mm);
  };
  const rows = (await db
      .prepare(
        `SELECT substr(date,1,7) AS m, category, SUM(amount_vnd) AS v FROM kt_transactions
       WHERE deleted_at IS NULL AND direction = 'chi' AND category NOT IN (${NON_PNL_SQL}) AND substr(date,1,7) BETWEEN ? AND ? GROUP BY m, category`,
      )
      .all(fromMonth, toMonth)) as { m: string; category: KtCategory; v: number }[];
  for (const r of rows) add(r.m, r.category, r.v);
  for (const [m, v] of await metaByMonth(db, fromMonth, toMonth)) {
    if ((cost.get(m)?.get('quang-cao') ?? 0) > 0 || v <= 0) continue;
    add(m, 'quang-cao', v);
    adsFromMeta.add(m);
  }
  return { cost, adsFromMeta };
}

const sumMap = (m: Map<KtCategory, number> | undefined) => (m ? [...m.values()].reduce((a, b) => a + b, 0) : 0);

/** Chi quảng cáo trong khoảng ngày: sổ nếu có khoản quang-cao, không thì Meta. */
async function adsBetween(db: AiosDb, from: string, to: string): Promise<number> {
  const tx = (await db
      .prepare("SELECT COALESCE(SUM(amount_vnd),0) AS v FROM kt_transactions WHERE deleted_at IS NULL AND direction='chi' AND category='quang-cao' AND date BETWEEN ? AND ?")
      .get(from, to)) as { v: number };
  return tx.v > 0 ? tx.v : await metaBetween(db, from, to);
}

// ---------- tiền ----------

async function cashAt(db: AiosDb, s: KtSettings, date: string | null): Promise<number | null> {
  if (s.openingCashVnd === null) return null;
  const r = (await db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN direction='thu' THEN amount_vnd ELSE -amount_vnd END),0) AS v FROM kt_transactions
       WHERE deleted_at IS NULL AND date > ? AND date <= ?`,
      )
      .get(s.openingDate || '0000-00-00', date ?? '9999-12-31')) as { v: number };
  return s.openingCashVnd + r.v;
}

async function latestTxDate(db: AiosDb): Promise<string | null> {
  return ((await db.prepare('SELECT MAX(date) AS d FROM kt_transactions WHERE deleted_at IS NULL').get()) as { d: string | null }).d;
}

/** Chi phí trung bình 3 tháng đủ gần nhất trước tháng của `today`. */
async function avgMonthlyCost(db: AiosDb, today: string): Promise<number> {
  const cur = monthOf(today);
  const from = addMonths(cur, -3);
  const to = addMonths(cur, -1);
  const { cost } = await costByMonth(db, from, to);
  let t = 0;
  for (let i = -3; i <= -1; i++) t += sumMap(cost.get(addMonths(cur, i)));
  return t / 3;
}

async function runwayOf(db: AiosDb, s: KtSettings, today: string): Promise<number | null> {
  const cash = await cashAt(db, s, today);
  if (cash === null) return null;
  const avg = await avgMonthlyCost(db, today);
  if (avg <= 0) return null;
  return round1(Math.max(0, cash) / avg);
}

// ---------- tổng quan ----------

async function sourceStatuses(db: AiosDb, s: KtSettings): Promise<KtSourceStatus[]> {
  const last = await latestTxDate(db);
  const nTx = ((await db.prepare("SELECT COUNT(*) AS n FROM kt_transactions WHERE deleted_at IS NULL AND source != 'tay'").get()) as { n: number }).n;
  const nPay = ((await db.prepare('SELECT COUNT(*) AS n FROM crm_payments').get()) as { n: number }).n;
  const ads = (await db.prepare('SELECT COUNT(*) AS n, MAX(day) AS d FROM mkt_ad_daily').get()) as { n: number; d: string | null };
  const nRec = (await listRecurring(db, true)).length;
  return [
    { id: 'so-du', label: 'Số dư tiền', ok: s.openingCashVnd !== null, note: s.openingCashVnd !== null ? `Số dư ${fmtVnd(s.openingCashVnd)} ngày ${s.openingDate ? viDate(s.openingDate) : 'chưa ghi ngày'}` : 'Chưa nhập số dư đầu kỳ (Cài đặt kế toán)' },
    { id: 'tien', label: 'Sao kê, sổ MISA', ok: nTx > 0, note: nTx > 0 ? `${nTx} dòng, mới nhất ngày ${last ? viDate(last) : ''}` : 'Chưa tải sao kê hoặc sổ MISA' },
    { id: 'crm', label: 'Hợp đồng CRM', ok: nPay > 0, note: nPay > 0 ? `${nPay} đợt thanh toán` : 'CRM chưa có đợt thanh toán' },
    { id: 'ads', label: 'Quảng cáo Meta', ok: ads.n > 0, note: ads.n > 0 ? `Số liệu đến ngày ${ads.d}` : 'Chưa có số liệu quảng cáo' },
    { id: 'dinh-ky', label: 'Khoản định kỳ', ok: nRec > 0, note: nRec > 0 ? `${nRec} khoản (lương, thuê…)` : 'Chưa nhập chi phí cố định (lương, thuê…)' },
  ];
}

export async function overview(db: AiosDb, month?: string, today: string = todayStr()): Promise<KtOverview> {
  const s = await getSettings(db);
  const m = month ?? monthOf(today);
  const first = addMonths(m, -11);
  const prev = addMonths(m, -1);
  const rev = await revenueByMonth(db, first, m);
  const { cost, adsFromMeta } = await costByMonth(db, first, m);
  const monthly: KtMonthPoint[] = [];
  for (let i = 11; i >= 0; i--) {
    const mm = addMonths(m, -i);
    const r = rev.get(mm) ?? 0;
    const c = sumMap(cost.get(mm));
    monthly.push({ month: mm, revenueVnd: r, costVnd: c, profitVnd: r - c });
  }
  const cur = monthly[11]!;
  const pv = monthly[10]!;
  const breakdown = [...(cost.get(m) ?? new Map<KtCategory, number>())]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([category, amountVnd]) => ({ category, label: KT_CATEGORY_LABEL[category] ?? category, amountVnd }));
  const cash = await cashAt(db, s, today);
  const last = await latestTxDate(db);
  const cashAsOf = last && last >= (s.openingDate || '') ? last : s.openingDate || null;
  let cashChangePct: number | null = null;
  if (cash !== null && cashAsOf && s.openingDate) {
    const d28 = addDays(cashAsOf, -28);
    if (d28 >= s.openingDate) {
      const before = await cashAt(db, s, d28);
      if (before) cashChangePct = round1(((cash - before) / Math.abs(before)) * 100);
    }
  }
  const adsMonth = (cost.get(m)?.get('quang-cao') ?? 0);
  const notes: string[] = [
    'Doanh thu = các đợt thanh toán CRM đã thu trong tháng + tiền vào nhóm Doanh thu/Thu khác trong sổ chưa ghép với đợt CRM (tránh tính hai lần).',
    'Chi phí = tiền ra trong sổ (trừ Chuyển nội bộ và Vay, góp vốn); khoản Chưa phân loại vẫn tính là chi phí.',
  ];
  if (adsFromMeta.has(m)) notes.push(`Chi quảng cáo tháng ${m} lấy từ Meta Ads (${fmtVnd(adsMonth)}) vì sổ chưa có khoản quảng cáo tháng này.`);
  const foreign = await metaForeignNote(db);
  if (foreign) notes.push(foreign);
  if (cash !== null) notes.push('Tiền hiện có = số dư đầu kỳ + tiền vào − tiền ra của các giao dịch sau ngày số dư.');
  notes.push('Số tháng còn tiền (runway) = tiền hiện có / chi phí trung bình 3 tháng đủ gần nhất.');
  return {
    month: m,
    cashVnd: cash,
    cashAsOf: cash === null ? null : cashAsOf,
    cashChangePct,
    revenueVnd: cur.revenueVnd,
    revenuePrevVnd: rev.get(prev) ?? 0,
    costVnd: cur.costVnd,
    costPrevVnd: pv.costVnd,
    profitVnd: cur.profitVnd,
    marginPct: cur.revenueVnd > 0 ? round1((cur.profitVnd / cur.revenueVnd) * 100) : null,
    runwayMonths: await runwayOf(db, s, today),
    adsToRevenuePct: cur.revenueVnd > 0 && adsMonth > 0 ? round1((adsMonth / cur.revenueVnd) * 100) : null,
    monthly,
    costBreakdown: breakdown,
    notes,
    sources: await sourceStatuses(db, s),
    risks: await risks(db, today),
  };
}

// ---------- dự báo 13 tuần ----------

export async function forecast(db: AiosDb, today: string = todayStr()): Promise<KtForecast> {
  const s = await getSettings(db);
  const recs = await listRecurring(db, true);
  const week0 = mondayOf(today);
  const weekEnd = addDays(week0, 13 * 7 - 1);
  const missing: string[] = [];
  const assumptions: string[] = [];
  const nBank = ((await db.prepare("SELECT COUNT(*) AS n FROM kt_transactions WHERE deleted_at IS NULL AND source != 'tay'").get()) as { n: number }).n;
  if (s.openingCashVnd === null) missing.push('Chưa nhập số dư tiền đầu kỳ nên chưa dựng được dự báo (Cài đặt kế toán).');
  if (!recs.some((r) => r.direction === 'chi')) missing.push('Chưa nhập khoản chi định kỳ (lương, thuê, phần mềm…) nên dự báo chưa tính chi phí cố định.');
  if (nBank === 0) missing.push('Chưa tải sao kê hoặc sổ MISA nên tiền hiện có chỉ dựa vào số dư đầu kỳ.');
  const startCash = await cashAt(db, s, today);
  const base: KtForecast = {
    startCashVnd: startCash, asOf: today, safeCashVnd: s.safeCashVnd, past: [], weeks: [], totalInVnd: 0, totalOutVnd: 0, minBase: null, minWorst: null, assumptions, missing,
  };
  if (startCash === null) return base;

  const weekIdx = (d: string) => Math.floor(diffDays(d, week0) / 7);
  const nW = 13;
  const z = () => Array.from({ length: nW }, () => 0);
  const inBase = z(), inWorst = z(), inBest = z(), outFixed = z();
  const notes: { amt: number; text: string }[][] = Array.from({ length: nW }, () => []);
  const put = (arr: number[], idx: number, v: number) => {
    if (idx >= 0 && idx < nW) arr[idx]! += v;
  };

  // thu từ CRM chưa thu
  let noDue = 0;
  let overdueLate = 0;
  for (const it of (await receivables(db, today)).items) {
    if (!it.dueDate) {
      noDue++;
      continue;
    }
    const tag = `${it.contractCode || `HĐ ${it.contractId}`}${it.label ? ` ${it.label}` : ''}`;
    if (it.daysOverdue > 0) {
      if (it.daysOverdue > 90) {
        overdueLate++;
        continue;
      }
      put(inBase, 1, it.remainingVnd);
      put(inBest, 0, it.remainingVnd);
      notes[1]!.push({ amt: it.remainingVnd, text: `${tag} (quá hạn)` });
    } else {
      const i = Math.max(0, weekIdx(it.dueDate));
      put(inBase, i, it.remainingVnd);
      put(inBest, i, it.remainingVnd);
      put(inWorst, Math.max(0, weekIdx(addDays(it.dueDate, 14))), it.remainingVnd);
      if (i < nW) notes[i]!.push({ amt: it.remainingVnd, text: tag });
    }
  }
  // định kỳ
  for (const r of recs) {
    for (const d of occurrences(r, today, weekEnd)) {
      const i = weekIdx(d);
      if (r.direction === 'thu') {
        put(inBase, i, r.amountVnd);
        put(inWorst, i, r.amountVnd);
        put(inBest, i, r.amountVnd);
      } else put(outFixed, i, r.amountVnd);
      if (i >= 0 && i < nW) notes[i]!.push({ amt: r.amountVnd, text: r.label });
    }
  }
  // quảng cáo: bình quân tuần của 28 ngày gần nhất
  const ads28 = await adsBetween(db, addDays(today, -27), today);
  const adsWeek = ads28 / 4;
  const adsAt = (i: number) => (i === 0 ? adsWeek * ((diffDays(addDays(week0, 6), today) + 1) / 7) : adsWeek);
  if (ads28 > 0) assumptions.push(`Quảng cáo ~${fmtVnd(adsWeek)}/tuần theo 28 ngày gần nhất (kịch bản xấu +10%, tốt −5%).`);

  const weeks: KtForecastWeek[] = [];
  let cb = startCash, cw = startCash, cg = startCash;
  for (let i = 0; i < nW; i++) {
    const ws = addDays(week0, i * 7);
    const out = Math.round(outFixed[i]! + adsAt(i));
    cb += inBase[i]! - out;
    cw += inWorst[i]! - (outFixed[i]! + Math.round(adsAt(i) * 1.1));
    cg += inBest[i]! - (outFixed[i]! + Math.round(adsAt(i) * 0.95));
    weeks.push({
      weekStart: ws, label: dayLabel(ws), inVnd: inBase[i]!, outVnd: out, base: Math.round(cb), worst: Math.round(cw), best: Math.round(cg),
      notes: notes[i]!.sort((a, b) => b.amt - a.amt).slice(0, 3).map((n) => n.text),
    });
  }
  const minOf = (k: 'base' | 'worst') => {
    const w = weeks.reduce((a, b) => (b[k] < a[k] ? b : a));
    return { weekStart: w.weekStart, cashVnd: w[k] };
  };
  const past: KtForecast['past'] = [];
  if (s.openingDate) {
    for (let k = 4; k >= 1; k--) {
      const ws = addDays(week0, -7 * k);
      const we = addDays(ws, 6);
      if (we < s.openingDate) continue;
      past.push({ weekStart: ws, label: dayLabel(ws), cashVnd: await cashAt(db, s, we) ?? 0 });
    }
  }
  assumptions.push('Thu: đợt CRM chưa thu theo hạn. Cơ sở: quá hạn tới 90 ngày thu ở tuần 2, quá hạn trên 90 ngày không tính. Xấu: quá hạn không thu, đợt sắp tới trễ 14 ngày. Tốt: quá hạn tới 90 ngày thu ngay tuần 1, còn lại đúng hạn.');
  assumptions.push('Chi: khoản định kỳ đang bật theo ngày, cộng quảng cáo bình quân tuần. Tuần hiện tại chỉ tính từ hôm nay.');
  if (noDue) assumptions.push(`${noDue} đợt chưa có hạn thanh toán nên không đưa vào dự báo.`);
  if (overdueLate) assumptions.push(`${overdueLate} đợt quá hạn trên 90 ngày không đưa vào dự báo.`);
  return {
    ...base,
    past,
    weeks,
    totalInVnd: weeks.reduce((a, w) => a + w.inVnd, 0),
    totalOutVnd: weeks.reduce((a, w) => a + w.outVnd, 0),
    minBase: minOf('base'),
    minWorst: minOf('worst'),
  };
}

// ---------- rủi ro ----------

const LEVEL_ORDER: Record<KtRiskLevel, number> = { cao: 0, vua: 1, thap: 2, 'thong-tin': 3 };

export async function risks(db: AiosDb, today: string = todayStr()): Promise<KtRisk[]> {
  const s = await getSettings(db);
  const out: KtRisk[] = [];

  // tiền dưới ngưỡng
  if (s.safeCashVnd > 0 && s.openingCashVnd !== null) {
    const f = await forecast(db, today);
    if (f.minBase && f.minBase.cashVnd < s.safeCashVnd) {
      out.push({
        id: 'tien-duoi-nguong', level: 'cao', title: `Tiền có thể xuống ${fmtVnd(f.minBase.cashVnd)} vào tuần ${dayLabel(f.minBase.weekStart)}`,
        detail: `Dự báo cơ sở thấp hơn ngưỡng an toàn ${fmtVnd(s.safeCashVnd)}. Xem các khoản thu chưa về và chi cố định trong 13 tuần tới.`, to: '/accounting/overview', source: 'Dự báo dòng tiền',
      });
    } else if (f.minWorst && f.minWorst.cashVnd < s.safeCashVnd) {
      out.push({
        id: 'tien-duoi-nguong', level: 'vua', title: `Kịch bản xấu: tiền xuống ${fmtVnd(f.minWorst.cashVnd)} vào tuần ${dayLabel(f.minWorst.weekStart)}`,
        detail: `Nếu khách trả trễ, tiền thấp hơn ngưỡng an toàn ${fmtVnd(s.safeCashVnd)}. Kịch bản cơ sở vẫn trên ngưỡng.`, to: '/accounting/overview', source: 'Dự báo dòng tiền',
      });
    }
  }

  // runway
  const runway = await runwayOf(db, s, today);
  if (runway !== null && runway < 6) {
    out.push({
      id: 'runway-ngan', level: runway < 3 ? 'cao' : 'vua', title: `Tiền chỉ đủ khoảng ${String(runway).replace('.', ',')} tháng chi phí`,
      detail: 'Tiền hiện có chia chi phí trung bình 3 tháng gần nhất. Dưới 3 tháng là mức cao, dưới 6 tháng là mức vừa.', to: '/accounting', source: 'Sổ thu chi, số dư đầu kỳ',
    });
  }

  // nợ quá hạn > 30 ngày
  const late = (await receivables(db, today)).items.filter((i) => i.daysOverdue > 30);
  if (late.length) {
    const total = late.reduce((a, i) => a + i.remainingVnd, 0);
    const who = new Set(late.map((i) => (i.contactId ? `c${i.contactId}` : `h${i.contractId}`)));
    const worst = Math.max(...late.map((i) => i.daysOverdue));
    out.push({
      id: 'no-qua-han', level: worst > 60 ? 'cao' : 'vua', title: `${who.size} khách nợ quá hạn > 30 ngày · ${fmtVnd(total)}`,
      detail: late.slice(0, 3).map((i) => `${i.contactName || i.companyName || i.contractCode} ${fmtVnd(i.remainingVnd)} (${i.daysOverdue} ngày)`).join('; '), to: '/accounting/receivables', source: 'CRM',
    });
  }

  // quảng cáo kém hiệu quả
  {
    const cur = await adsBetween(db, addDays(today, -29), today);
    const prev = await adsBetween(db, addDays(today, -59), addDays(today, -30));
    const rc = await revenueBetween(db, addDays(today, -29), today);
    const rp = await revenueBetween(db, addDays(today, -59), addDays(today, -30));
    const growth = rp > 0 ? (rc - rp) / rp : rc > 0 ? Infinity : 0;
    if (prev > 0 && cur > prev * 1.3 && growth < 0.1) {
      out.push({
        id: 'ads-kem', level: 'vua', title: `Chi quảng cáo tăng ${Math.round(((cur - prev) / prev) * 100)}% nhưng doanh thu chưa tăng`,
        detail: `30 ngày gần nhất chi ${fmtVnd(cur)} (30 ngày trước ${fmtVnd(prev)}), doanh thu ${fmtVnd(rc)} so với ${fmtVnd(rp)}.`, to: '/marketing/ads', source: 'Quảng cáo Meta, CRM',
      });
    }
  }

  // tập trung doanh thu 90 ngày
  {
    const from = addDays(today, -89);
    const byCust = new Map<string, number>();
    const rows = (await db
          .prepare(
            `SELECT COALESCE(NULLIF(k.name,''), NULLIF(co.name,''), c.code) AS who, COALESCE(p.paid_vnd, p.amount_vnd) AS v
         FROM crm_payments p JOIN crm_contracts c ON c.id = p.contract_id LEFT JOIN crm_contacts k ON k.id = c.contact_id LEFT JOIN crm_companies co ON co.id = c.company_id
         WHERE c.deleted_at IS NULL AND c.status != 'huy' AND p.paid_at IS NOT NULL AND substr(p.paid_at,1,10) BETWEEN ? AND ?`,
          )
          .all(from, today)) as { who: string; v: number }[];
    for (const r of rows) byCust.set(r.who, (byCust.get(r.who) ?? 0) + r.v);
    const txs = (await db
          .prepare(
            `SELECT counterparty AS who, SUM(t.amount_vnd) AS v FROM kt_transactions t LEFT JOIN crm_payments p ON p.id = t.crm_payment_id
         WHERE t.deleted_at IS NULL AND t.direction='thu' AND t.category IN (${REV_CATS}) AND (t.crm_payment_id IS NULL OR p.paid_at IS NULL) AND t.date BETWEEN ? AND ? GROUP BY t.counterparty`,
          )
          .all(from, today)) as { who: string; v: number }[];
    // Đối tác trong sao kê ("Khách lẻ", tên viết tắt…) không đáng tin là một khách: chỉ tính vào tổng, không xếp hạng.
    const other = txs.reduce((a, r) => a + r.v, 0);
    const total = [...byCust.values()].reduce((a, b) => a + b, 0) + other;
    const top = [...byCust].sort((a, b) => b[1] - a[1])[0];
    if (top && total > 0 && top[1] / total > 0.3) {
      out.push({
        id: 'tap-trung-doanh-thu', level: 'thap', title: `${top[0]} chiếm ${Math.round((top[1] / total) * 100)}% doanh thu 90 ngày`,
        detail: `${fmtVnd(top[1])} trên tổng ${fmtVnd(total)}. Mất khách này thì doanh thu giảm mạnh.`, to: '/accounting/receivables', source: 'CRM (khách), sổ thu chi (tổng)',
      });
    }
  }

  // chi phí tăng bất thường
  {
    const cur = monthOf(today);
    const { cost } = await costByMonth(db, addMonths(cur, -3), cur);
    const now = cost.get(cur) ?? new Map<KtCategory, number>();
    const hits: { c: KtCategory; v: number; avg: number }[] = [];
    for (const [c, v] of now) {
      let a = 0;
      for (let i = 1; i <= 3; i++) a += cost.get(addMonths(cur, -i))?.get(c) ?? 0;
      const avg = a / 3;
      if (avg > 0 && v > avg * 1.5 && v > 5_000_000) hits.push({ c, v, avg });
    }
    hits.sort((x, y) => y.v - y.avg - (x.v - x.avg));
    const h = hits[0];
    if (h) {
      out.push({
        id: 'chi-phi-tang', level: 'thap', title: `${KT_CATEGORY_LABEL[h.c]} tháng này ${fmtVnd(h.v)}, gấp ${String(round1(h.v / h.avg)).replace('.', ',')} lần trung bình 3 tháng`,
        detail: hits.length > 1 ? `Còn ${hits.length - 1} nhóm khác tăng bất thường: ${hits.slice(1, 4).map((x) => KT_CATEGORY_LABEL[x.c]).join(', ')}.` : `Trung bình 3 tháng trước ${fmtVnd(h.avg)}.`, to: '/accounting/ledger', source: 'Sổ thu chi',
      });
    }
  }

  // sao kê cũ
  {
    const nImp = ((await db.prepare('SELECT COUNT(*) AS n FROM kt_imports').get()) as { n: number }).n;
    const last = ((await db.prepare("SELECT MAX(date) AS d FROM kt_transactions WHERE deleted_at IS NULL AND source != 'tay'").get()) as { d: string | null }).d;
    if (nImp > 0 && last && diffDays(today, last) > 14) {
      out.push({
        id: 'sao-ke-cu', level: 'vua', title: `Sao kê mới nhất đến ngày ${dayLabel(last)} (${diffDays(today, last)} ngày trước)`,
        detail: 'Số tiền hiện có và dự báo có thể lệch. Tải sao kê hoặc sổ MISA mới.', to: '/accounting/ledger', source: 'Sao kê',
      });
    }
  }

  // thiếu nguồn
  const hasBank = ((await db.prepare("SELECT COUNT(*) AS n FROM kt_transactions WHERE deleted_at IS NULL AND source != 'tay'").get()) as { n: number }).n > 0;
  if (s.openingCashVnd === null) {
    out.push({ id: 'thieu-nguon-so-du', level: 'thong-tin', title: 'Chưa nhập số dư tiền đầu kỳ', detail: 'Thiếu số dư nên chưa tính được tiền hiện có, số tháng còn tiền và dự báo 13 tuần.', to: '/accounting/settings', source: 'Cài đặt kế toán' });
  }
  if (!hasBank) {
    out.push({ id: 'thieu-nguon-ngan-hang', level: 'thong-tin', title: 'Chưa có sao kê ngân hàng hoặc sổ MISA', detail: 'Chưa có dòng tiền thật nên chi phí và doanh thu ngoài CRM chưa đầy đủ.', to: '/accounting/ledger', source: 'Sao kê, sổ MISA' });
  }
  if (!(await listRecurring(db, true)).length) {
    out.push({ id: 'thieu-nguon-dinh-ky', level: 'thong-tin', title: 'Chưa nhập chi phí cố định (lương, thuê, phần mềm)', detail: 'Dự báo dòng tiền chưa tính các khoản chi đều đặn hằng tháng.', to: '/accounting/settings', source: 'Khoản định kỳ' });
  }
  return out.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
}
