// Bộ dựng báo cáo thuần (port Se/Rs/Tt/_s/Ps/Os/Ds/h1/_d từ plugin): trả về tài liệu gồm các khối, rồi đổi sang Markdown.
import type { GrowthKind, GrowthRecord } from '@aios/shared'
import { dateVi, money, num, pct, NOT_ENOUGH, safeName } from '../lib/format'
import {
  KPI_DEFS,
  LEAD_STAGES,
  REVENUE_BASIS_LABELS,
  activeRun,
  assessmentOf,
  kpiFunnel,
  leadScore,
  rankingContext,
  stageFunnel,
  sumNull,
  WHO_REQUIRED,
  type CustomerEcon,
} from './reports-calc'

type R = GrowthRecord

export const DEMO_REPORT_LABEL = 'CASE GIẢ LẬP – DỮ LIỆU MINH HỌA'

/** Phần của kho mà báo cáo cần (GrowthDb thoả mãn). */
export interface ReportDb {
  demo: boolean
  settings: { smallSampleThreshold: number; defaultRevenueBasis: string }
  meta: R | undefined
  list: (kind: GrowthKind) => R[]
  get: (kind: GrowthKind, id: string | null | undefined) => R | undefined
}

export type Block =
  | { t: 'h1' | 'h2' | 'h3' | 'p' | 'note' | 'warn'; text: string }
  | { t: 'bullets'; items: string[] }
  | { t: 'table'; head: string[]; rows: string[][] }

export interface ReportDoc {
  title: string
  subtitle: string
  isDemo: boolean
  generatedAt: string
  blocks: Block[]
}

export const B = {
  h1: (text: string): Block => ({ t: 'h1', text }),
  h2: (text: string): Block => ({ t: 'h2', text }),
  h3: (text: string): Block => ({ t: 'h3', text }),
  p: (text: string): Block => ({ t: 'p', text }),
  note: (text: string): Block => ({ t: 'note', text }),
  warn: (text: string): Block => ({ t: 'warn', text }),
  ul: (items: string[]): Block => ({ t: 'bullets', items: items.length ? items : ['(chưa có)'] }),
  table: (head: string[], rows: string[][]): Block => ({ t: 'table', head, rows }),
}

export const REPORT_OPTIONS = [
  { value: 'full', label: 'Tổng hợp Bước 2 → 5' },
  { value: 's1', label: 'Bước 2 — Khảo sát' },
  { value: 's2', label: 'Bước 3 — Top 20%' },
  { value: 's3', label: 'Bước 4 — Đặc điểm & WHO' },
  { value: 'kpi', label: 'Bước 5 — KPI 90 ngày' },
] as const
export type ReportId = (typeof REPORT_OPTIONS)[number]['value']

const EVIDENCE_CATEGORY: Record<string, string> = {
  trigger: 'Sự kiện kích hoạt (Trigger)', pain: 'Nỗi đau (Pain)', 'desired-outcome': 'Kết quả mong muốn (Desired Outcome)', obstacle: 'Trở ngại (Obstacle)',
  'previous-solution': 'Giải pháp từng thử (Previous Solution)', 'buying-criteria': 'Tiêu chí mua (Buying Criteria)', 'decision-process': 'Quy trình quyết định (Decision Process)',
  'perceived-value': 'Giá trị cảm nhận (Perceived Value)', satisfaction: 'Mức hài lòng (Satisfaction)', 'referral-signal': 'Tín hiệu giới thiệu (Referral Signal)',
}
const AUTHOR: Record<string, string> = { 'khach-noi-nguyen-van': 'Khách nói nguyên văn', 'nhan-vien-nhan-dinh': 'Nhận định của nhân viên', 'ai-de-xuat': 'AI đề xuất (đã duyệt)' }
const FEATURE_CATEGORY: Record<string, string> = {
  'hoan-canh': 'Hoàn cảnh', 'du-an': 'Dự án', 'su-kien-kich-hoat': 'Sự kiện kích hoạt', 'noi-dau': 'Nỗi đau', 'hanh-vi-tim-kiem': 'Hành vi tìm kiếm', 'dieu-kien-quyet-dinh': 'Điều kiện quyết định',
}
const WHO_STATUS: Record<string, string> = {
  nhap: 'Nháp', 'cho-nghien-cuu': 'Chờ nghiên cứu', 'san-sang-thu-nghiem': 'Sẵn sàng thử nghiệm', 'dang-thu-nghiem': 'Đang thử nghiệm', 'co-tin-hieu-tich-cuc': 'Có tín hiệu tích cực',
  'da-kiem-chung': 'Đã kiểm chứng', 'bi-bac-bo': 'Bị bác bỏ', 'tam-dung': 'Tạm dừng',
}
const CONTENT_FORMAT: Record<string, string> = {
  'bai-viet': 'Bài viết', qa: 'Q&A', 'visual-insight': 'Visual Insight', illustration: 'Illustration', graph: 'Graph', reel: 'Reel', checklist: 'Checklist', 'case-study': 'Case Study',
}
const STAGE_LABEL: Record<string, string> = {
  'tiep-can': '1. Tiếp cận', 'dang-ky': '2. Đăng ký', 'sang-loc': '3. Sàng lọc', 'lead-phu-hop': '4. Lead phù hợp', 'tu-van': '5. Tư vấn', 'de-xuat': '6. Đề xuất', 'ky-hop-dong': '7. Ký hợp đồng tư vấn', 'thu-phi': '8. Thu phí tư vấn',
}
const MISSING_RULE: Record<string, string> = {
  'loai-khoi-xep-hang': 'Loại khách thiếu tiêu chí bắt buộc khỏi xếp hạng (khuyến nghị)',
  'tinh-lai-trong-so': 'Tính trên các tiêu chí có dữ liệu, chia lại trọng số (cần xác nhận)',
  'coi-thieu-la-0-da-xac-nhan': 'Coi tiêu chí thiếu là 0 điểm (người dùng đã xác nhận)',
}
const TIE_RULE: Record<string, string> = {
  'lay-het-dong-diem': 'Lấy hết các khách đồng điểm tại ranh giới (nhóm có thể lớn hơn TopCount)',
  'cat-dung-so-luong': 'Cắt đúng TopCount — đồng điểm xếp theo đóng góp sau thu hút, rồi theo mã khách',
}

export function wrap(db: ReportDb, title: string, subtitle: string, blocks: Block[]): ReportDoc {
  return {
    title, subtitle, isDemo: db.demo, generatedAt: new Date().toISOString(),
    blocks: db.demo ? [B.warn(`${DEMO_REPORT_LABEL} — báo cáo này dựng từ dữ liệu demo, không phải số liệu kinh doanh thật.`), ...blocks] : blocks,
  }
}

/** Tên khách trong báo cáo (Tt): ưu tiên tên ẩn danh. */
export function customerLabel(db: ReportDb, id: string): string {
  const c = db.get('customer', id)
  return c ? `${c.anonymousName || c.fullName || id} (${id})` : id
}
const tt = customerLabel

// ---------- Bước 3: thống kê nhóm (ov, Hi) ----------

function splitTopRest(results: R[]) {
  const ok = results.filter((r) => r.totalScore !== null)
  return { top: ok.filter((r) => r.inTop).map((r) => r.customerId as string), rest: ok.filter((r) => !r.inTop).map((r) => r.customerId as string) }
}
function avg(xs: (number | null)[]) {
  const v = xs.filter((n): n is number => n !== null && Number.isFinite(n))
  return { value: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, n: v.length, of: xs.length }
}
function rate(xs: (boolean | null)[]) {
  const v = xs.filter((n): n is boolean => n !== null)
  return { value: v.length ? v.filter(Boolean).length / v.length : null, n: v.length, of: xs.length }
}
function countBy(xs: string[]) {
  const m = new Map<string, number>()
  for (const x of xs) {
    const k = x.trim() || '(chưa có)'
    m.set(k, (m.get(k) ?? 0) + 1)
  }
  return [...m.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count)
}
function groupStats(ids: string[], customers: Map<string, R>, econ: Map<string, CustomerEcon>) {
  const e = ids.map((i) => econ.get(i))
  const cs = ids.map((i) => customers.get(i)).filter((c): c is R => !!c)
  return {
    size: ids.length,
    fee: avg(e.map((a) => a?.signedNet ?? null)),
    contribution: avg(e.map((a) => a?.contributionAfterAcq ?? null)),
    collectionRate: avg(e.map((a) => a?.collectionRate ?? null)),
    serviceCost: avg(e.map((a) => (a && a.directCost !== null && a.additionalCost !== null ? a.directCost + a.additionalCost : null))),
    satisfaction: avg(e.map((a) => a?.satisfaction ?? null)),
    referralRate: rate(e.map((a) => (a?.referrals == null ? null : a.referrals > 0))),
    sources: countBy(cs.map((c) => c.acquisitionSource ?? '')),
    projectTypes: countBy(cs.map((c) => c.projectType || (c.numberOfFloors ? `DN ${c.numberOfFloors} phòng ban` : ''))),
    problems: cs.map((c) => String(c.designProblem ?? '')).filter((s) => s.trim()),
  }
}
const union = (a: { key: string; count: number }[], b: { key: string; count: number }[]) =>
  [...new Set([...a.map((x) => x.key), ...b.map((x) => x.key)])].map((k) => [k, String(a.find((x) => x.key === k)?.count ?? 0), String(b.find((x) => x.key === k)?.count ?? 0)])

// ---------- Bước 4: đặc điểm (rv, ur, av) ----------

function featureHas(f: R, obs: R | undefined): boolean | null {
  if (!obs || obs.value === null || obs.value === '') return null
  if (f.dataType === 'boolean') return obs.value === 'co' ? true : obs.value === 'khong' ? false : null
  if (f.dataType === 'category') return f.positiveValue ? String(obs.value) === f.positiveValue : null
  const n = typeof obs.value === 'number' ? obs.value : Number(String(obs.value).replace(',', '.'))
  return !Number.isFinite(n) || f.numberThreshold === null || !f.numberOp ? null : f.numberOp === '>=' ? n >= f.numberThreshold : n <= f.numberThreshold
}

export function featureStats(f: R, top: string[], rest: string[], minN: number) {
  const byCustomer = new Map<string, R>((f.observations ?? []).map((o: R) => [o.customerId, o]))
  const side = (ids: string[]) => {
    let has = 0
    let known = 0
    const vals: number[] = []
    for (const id of ids) {
      const o = byCustomer.get(id)
      const h = featureHas(f, o)
      if (h !== null) (known++, h && has++)
      if (f.dataType === 'number' && o && o.value !== null && o.value !== '') {
        const n = Number(String(o.value).replace(',', '.'))
        if (Number.isFinite(n)) vals.push(n)
      }
    }
    return { has, known, mean: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null }
  }
  const a = side(top)
  const b = side(rest)
  const topRate = a.known ? a.has / a.known : null
  const restRate = b.known ? b.has / b.known : null
  const w: string[] = []
  if (!top.length) w.push('Chưa có nhóm Top — cần một lượt xếp hạng đã chốt ở Bước 3.')
  if (a.known < minN) w.push(`Nhóm Top chỉ có ${a.known} khách có dữ liệu (dưới ${minN}) — mẫu quá nhỏ.`)
  if (b.known < minN) w.push(`Nhóm còn lại chỉ có ${b.known} khách có dữ liệu (dưới ${minN}) — mẫu quá nhỏ.`)
  if (f.dataType === 'category' && !f.positiveValue) w.push("Chưa chọn giá trị được coi là 'có đặc điểm'.")
  if (f.dataType === 'number' && (f.numberThreshold === null || !f.numberOp)) w.push('Chưa đặt ngưỡng cho đặc điểm dạng số.')
  let lift: number | null = null
  if (topRate !== null && restRate !== null) {
    if (restRate > 0) lift = topRate / restRate
    else w.push('Nhóm còn lại 0% có đặc điểm — Lift không xác định (không chia cho 0).')
  }
  return {
    topHas: a.has, topKnown: a.known, restHas: b.has, restKnown: b.known, topRate, restRate,
    difference: topRate !== null && restRate !== null ? topRate - restRate : null,
    lift, topCoverage: top.length ? a.known / top.length : null, restCoverage: rest.length ? b.known / rest.length : null,
    topMean: a.mean, restMean: b.mean, warnings: w,
  }
}

// ---------- 5 báo cáo ----------

const tagCustomers = (interviews: R[], field: string) => {
  const m = new Map<string, Set<string>>()
  for (const i of interviews) for (const p of i.parts ?? []) for (const t of p[field] ?? []) (m.has(t) || m.set(t, new Set()), m.get(t)!.add(i.customerId))
  return [...m.entries()].map(([tag, s]) => ({ tag, customers: s.size })).sort((a, b) => b.customers - a.customers)
}

export function surveyReport(db: ReportDb): ReportDoc {
  const customers = db.list('customer')
  const responses = db.list('surveyResponse').filter((g) => g.status === 'da-nop')
  const interviews = db.list('interview')
  const evidence = db.list('evidence')
  const template = db.list('surveyTemplate')[0]
  const o: Block[] = []
  const interviewed = new Set(interviews.filter((g) => g.status === 'hoan-thanh').map((g) => g.customerId))
  o.push(
    B.h2('1. Tổng mẫu'),
    B.table(['Chỉ số', 'Giá trị'], [
      ['Tổng số khách trong mẫu', String(customers.length)],
      ['Đã phản hồi khảo sát (phiếu đã nộp)', `${new Set(responses.map((g) => g.customerId)).size}/${customers.length}`],
      ['Đã phỏng vấn sâu (hoàn thành)', `${interviewed.size}/${customers.length}`],
      ['Bằng chứng đã ghi', `${evidence.length} (${evidence.filter((g) => g.author === 'khach-noi-nguyen-van').length} câu nguyên văn)`],
    ]),
  )
  const cats = new Map<string, R[]>()
  for (const e of evidence) cats.set(e.category, [...(cats.get(e.category) ?? []), e])
  const catRows = [...cats.entries()]
    .map(([category, items]) => ({ category, total: items.length, verbatim: items.filter((r) => r.author === 'khach-noi-nguyen-van').length, customers: new Set(items.map((r) => r.customerId)).size }))
    .sort((a, b) => b.customers - a.customers || b.total - a.total)
  o.push(B.h2('2. Phát hiện theo nhóm phân loại'), B.table(['Nhóm', 'Số khách', 'Số bằng chứng', 'Nguyên văn'], catRows.map((g) => [EVIDENCE_CATEGORY[g.category] ?? g.category, String(g.customers), String(g.total), String(g.verbatim)])))
  o.push(
    B.h2('3. Nỗi đau phổ biến'),
    B.ul([
      ...tagCustomers(interviews, 'painTags').map((g) => `${g.tag} — ${g.customers} khách`),
      ...evidence.filter((g) => g.category === 'pain').slice(0, 8).map((g) => `“${g.content}” — ${tt(db, g.customerId)} · ${AUTHOR[g.author] ?? g.author}`),
    ]),
  )
  o.push(B.h2('4. Sự kiện kích hoạt'), B.ul(tagCustomers(interviews, 'triggerTags').map((g) => `${g.tag} — ${g.customers} khách`)))
  const tally = (id: string) => {
    const w = new Map<string, number>()
    for (const r of responses) {
      const b = r.answers?.[id]
      for (const x of Array.isArray(b) ? b : b != null && b !== '' ? [String(b)] : []) w.set(x, (w.get(x) ?? 0) + 1)
    }
    return [...w.entries()].sort((a, b) => b[1] - a[1])
  }
  o.push(B.h2('5. Hành trình mua'), B.h3('Biết Tony Hoang từ đâu (E1)'), B.table(['Nguồn', 'Số phiếu'], tally('E1').map(([g, w]) => [g, String(w)])))
  const e2 = responses.map((g) => g.answers?.E2).filter((g) => typeof g === 'number') as number[]
  o.push(B.p(`Số đơn vị đã so sánh (E2): trung bình ${e2.length ? num(e2.reduce((a, b) => a + b, 0) / e2.length, 1) : NOT_ENOUGH} trên ${e2.length} phiếu có trả lời.`))
  o.push(
    B.h3('Tiêu chí đánh giá (E3) và người quyết định (E4)'),
    B.ul(responses.flatMap((g) => [g.answers?.E3, g.answers?.E4].filter(Boolean).map((w) => `${w} — ${tt(db, g.customerId)}`)).slice(0, 15)),
  )
  o.push(B.h2('6. Những giải pháp từng thử (D1)'), B.table(['Giải pháp', 'Số phiếu'], tally('D1').map(([g, w]) => [g, String(w)])))
  o.push(
    B.h2('7. Yếu tố thúc đẩy ký hợp đồng (E5 + giá trị cảm nhận)'),
    B.ul([
      ...responses.map((g) => g.answers?.E5).filter(Boolean).map(String),
      ...evidence.filter((g) => g.category === 'perceived-value').map((g) => `“${g.content}” — ${tt(db, g.customerId)}`),
    ]),
  )
  const quotes = evidence.filter((g) => g.author === 'khach-noi-nguyen-van').sort((a, b) => (a.verification === 'da-xac-minh' ? -1 : 1) - (b.verification === 'da-xac-minh' ? -1 : 1))
  o.push(
    B.h2('8. Những câu nói có giá trị (nguyên văn)'),
    B.note("Chỉ gồm bằng chứng đánh dấu 'Khách nói nguyên văn'. Nhận định của nhân viên/AI không được đưa vào mục này."),
    B.ul(quotes.slice(0, 20).map((g) => `“${g.content}” — ${tt(db, g.customerId)} · ${g.sourceField} · ${g.verification === 'da-xac-minh' ? 'đã xác minh' : 'chưa xác minh'}`)),
  )
  const todo = responses.filter((g) => !interviewed.has(g.customerId)).sort((a, b) => Number(b.answers?.F5 ?? 0) - Number(a.answers?.F5 ?? 0))
  o.push(B.h2('9. Khách cần phỏng vấn sâu'), B.ul(todo.slice(0, 10).map((g) => `${tt(db, g.customerId)} — khả năng giới thiệu ${g.answers?.F5 ?? 'chưa có'}/10`)))
  const gaps: string[] = []
  const noSurvey = customers.filter((g) => !responses.some((w) => w.customerId === g.id))
  if (noSurvey.length) gaps.push(`${noSurvey.length} khách chưa có phiếu khảo sát: ${noSurvey.slice(0, 10).map((g) => g.id).join(', ')}${noSurvey.length > 10 ? '…' : ''}`)
  if (template) {
    const qs: R[] = (template.sections ?? []).flatMap((s: R) => s.questions ?? []).filter((w: R) => ['A4', 'A7', 'C1', 'E1', 'E5', 'F5'].includes(w.id))
    for (const w of qs) {
      const n = responses.filter((b) => b.answers?.[w.id] === undefined || b.answers?.[w.id] === '' || b.answers?.[w.id] === null).length
      if (n) gaps.push(`${n} phiếu chưa trả lời ${w.id} — ${w.text}`)
    }
  }
  const unver = evidence.filter((g) => g.verification !== 'da-xac-minh').length
  if (unver) gaps.push(`${unver} bằng chứng chưa xác minh.`)
  o.push(B.h2('10. Dữ liệu còn thiếu'), B.ul(gaps))
  return wrap(db, 'Báo cáo Bước 2 — Khảo sát khách hàng hiện tại', `${customers.length} khách · ${responses.length} phiếu · ${interviews.length} buổi phỏng vấn`, o)
}

export function top20Report(db: ReportDb, runArg?: R): ReportDoc {
  const run = runArg ?? activeRun(db.list('rankingRun'), db.meta)
  if (!run) return wrap(db, 'Báo cáo Bước 3 — Top 20%', 'Chưa có lượt xếp hạng đã chốt', [B.warn('Chưa có lượt xếp hạng đã chốt. Vào Bước 3 → Chấm điểm → Chốt lượt.')])
  const customers = db.list('customer')
  const set = db.get('criteriaSet', run.criteriaSetId)
  if (!set) return wrap(db, 'Báo cáo Bước 3 — Top 20%', 'Thiếu bộ tiêu chí', [B.warn('Lượt xếp hạng trỏ tới bộ tiêu chí không còn tồn tại.')])
  const ctx = rankingContext(run, set, customers, db.list('contract'))
  const results: R[] = run.results ?? []
  const i: Block[] = []
  i.push(
    B.h2('1. Kỳ phân tích & bộ tiêu chí'),
    B.table(['Mục', 'Giá trị'], [
      ['Lượt', `${run.name} (${run.id}) · chốt ${dateVi(run.finalizedAt)}`],
      ['Kỳ (ngày ký hợp đồng)', `${run.periodFrom ? dateVi(run.periodFrom) : '…'} → ${run.periodTo ? dateVi(run.periodTo) : '…'}`],
      ['Số khách đủ điều kiện', String(run.eligibleCount)],
      ['Tỷ lệ chọn / TopCount', `Top ${run.topPercent}% · CEIL(${run.eligibleCount} × ${run.topPercent}%) = ${run.topCount}`],
      ['Số khách trong nhóm Top', String(results.filter((h) => h.inTop).length)],
      ['Bộ tiêu chí', `${set.name} — phiên bản ${run.criteriaVersionId}`],
      ['Cơ sở đo doanh thu', REVENUE_BASIS_LABELS[set.revenueBasis] ?? set.revenueBasis],
      ['Xử lý thiếu dữ liệu', MISSING_RULE[set.missingDataRule] ?? set.missingDataRule],
      ['Đồng điểm tại ranh giới', TIE_RULE[run.tieRule] ?? run.tieRule],
      ['Ngưỡng tuyệt đối', run.absoluteMinScore === null || run.absoluteMinScore === undefined ? 'Không đặt' : `${run.absoluteMinScore} điểm`],
    ]),
    B.table(['Tiêu chí', 'Trọng số', 'Bắt buộc', 'Cách chấm'], (set.criteria ?? []).map((h: R) => [h.label, `${h.weight}%`, h.required ? 'Có' : 'Không', h.description])),
  )
  i.push(
    B.h2('2. Danh sách xếp hạng'),
    B.table(['Hạng', 'Khách', 'Điểm', 'Top', 'Ghi chú', 'Đóng góp sau thu hút'], results.map((h) => [
      h.rank === null ? '—' : String(h.rank),
      tt(db, h.customerId),
      h.totalScore === null ? '—' : h.totalScore.toFixed(2),
      h.inTop ? '✔' : '',
      [h.tieAtBoundary ? 'đồng điểm ranh giới' : '', h.belowThreshold ? 'dưới ngưỡng' : '', h.excludedReason, h.usedWeightTotal < 100 && h.totalScore !== null ? `trọng số dùng ${h.usedWeightTotal}%` : ''].filter(Boolean).join('; '),
      money(ctx.econ.get(h.customerId)?.contributionAfterAcq ?? null),
    ])),
  )
  const cmap = new Map(customers.map((c) => [c.id, c]))
  const sp = splitTopRest(run.status === 'da-chot' ? results : [])
  const top = groupStats(sp.top, cmap, ctx.econ)
  const rest = groupStats(sp.rest, cmap, ctx.econ)
  const row = (label: string, a: { value: number | null; n: number; of: number }, b: typeof a, f: (v: number | null) => string) => [label, `${f(a.value)} (n=${a.n}/${a.of})`, `${f(b.value)} (n=${b.n}/${b.of})`]
  i.push(
    B.h2('3. Chỉ số kinh tế: Top so với nhóm còn lại'),
    B.table(['Chỉ số (trung bình)', `Top (${top.size})`, `Còn lại (${rest.size})`], [
      row('Phí tư vấn sau giảm trừ', top.fee, rest.fee, (v) => money(v)),
      row('Đóng góp sau thu hút', top.contribution, rest.contribution, (v) => money(v)),
      row('Tỷ lệ thu tiền', top.collectionRate, rest.collectionRate, (v) => pct(v)),
      row('Chi phí phục vụ (trực tiếp + bổ sung)', top.serviceCost, rest.serviceCost, (v) => money(v)),
      row('Độ hài lòng', top.satisfaction, rest.satisfaction, (v) => num(v, 1)),
      row('Tỷ lệ có giới thiệu', top.referralRate, rest.referralRate, (v) => pct(v)),
    ]),
    B.note('n = số khách có dữ liệu / số khách trong nhóm. Đây là so sánh mô tả, không phải bằng chứng nhân quả.'),
    B.h3('Nguồn khách'), B.table(['Nguồn', 'Top', 'Còn lại'], union(top.sources, rest.sources)),
    B.h3('Loại hình doanh nghiệp'), B.table(['Loại', 'Top', 'Còn lại'], union(top.projectTypes, rest.projectTypes)),
    B.h3('Vấn đề cần giải của nhóm Top'), B.ul(top.problems),
  )
  const odd = results.filter((h) => h.excludedReason || h.tieAtBoundary || h.belowThreshold)
  i.push(B.h2('4. Trường hợp ngoại lệ'), B.ul(odd.map((h) => `${tt(db, h.customerId)}: ${[h.excludedReason, h.tieAtBoundary ? 'đồng điểm tại ranh giới' : '', h.belowThreshold ? 'dưới ngưỡng tuyệt đối' : ''].filter(Boolean).join('; ')}`)))
  const lim: string[] = []
  const missing = [...ctx.econ.values()].filter((h) => ctx.ids.includes(h.customerId) && h.missing.length)
  if (missing.length)
    lim.push(`${missing.length} khách thiếu dữ liệu tài chính: ${missing.slice(0, 8).map((h) => `${h.customerId} (${[...new Set(h.missing.map((d) => d.label))].join(', ')})`).join('; ')}`)
  if (run.eligibleCount < 20) lim.push(`Mẫu chỉ có ${run.eligibleCount} khách — kết luận còn yếu.`)
  lim.push("Điểm 'Đóng góp kinh tế' quy về 0–10 theo min–max trong nhóm: là thứ hạng tương đối, không phải giá trị tuyệt đối.")
  i.push(B.h2('5. Giới hạn dữ liệu'), B.ul(lim))
  const interviewed = new Set(db.list('interview').filter((h) => h.status === 'hoan-thanh').map((h) => h.customerId))
  i.push(B.h2('6. Khách cần nghiên cứu tiếp'), B.ul(results.filter((h) => h.inTop && !interviewed.has(h.customerId)).map((h) => `${tt(db, h.customerId)} — thuộc Top nhưng chưa phỏng vấn sâu`)))
  return wrap(db, 'Báo cáo Bước 3 — Xác định Top 20% khách hàng tốt nhất', `${run.name} · ${results.filter((h) => h.inTop).length}/${run.eligibleCount} khách Top`, i)
}

export function featuresReport(db: ReportDb): ReportDoc {
  const run = activeRun(db.list('rankingRun'), db.meta)
  const features = db.list('feature')
  const minN = db.settings.smallSampleThreshold
  const i: Block[] = []
  if (!run) i.push(B.warn('Chưa có lượt xếp hạng đã chốt — tỷ lệ Top/Còn lại chưa tính được.'))
  const sp = run ? splitTopRest(run.results ?? []) : { top: [] as string[], rest: [] as string[] }
  const chosen = run ? features.filter((c) => assessmentOf(c, run.id).selected) : []
  i.push(B.h2(`1. ${chosen.length} đặc điểm chung đã chọn`))
  i.push(
    B.table(['Đặc điểm', 'Nhóm', 'Top có / có dữ liệu', 'Còn lại có / có dữ liệu', 'Chênh lệch', 'Lift', 'Cảnh báo'], chosen.map((c) => {
      const h = featureStats(c, sp.top, sp.rest, minN)
      return [
        c.name, FEATURE_CATEGORY[c.category] ?? c.category,
        `${h.topHas}/${h.topKnown} = ${pct(h.topRate)}`, `${h.restHas}/${h.restKnown} = ${pct(h.restRate)}`,
        h.difference === null ? NOT_ENOUGH : `${(h.difference * 100).toFixed(1)} điểm %`,
        h.lift === null ? '—' : h.lift.toFixed(2), h.warnings.join(' '),
      ]
    })),
    B.note('Phân tích khám phá mối liên hệ — KHÔNG phải bằng chứng quan hệ nhân quả.'),
  )
  i.push(
    B.h2('2. Bằng chứng'),
    B.ul(chosen.flatMap((c) => {
      const ids: string[] = (c.observations ?? []).flatMap((d: R) => d.evidenceIds ?? [])
      return [
        `${c.name}: quy tắc nhận diện — ${c.identificationRule || '(chưa ghi)'}; nguồn — ${c.evidenceSource || '(chưa ghi)'}`,
        ...ids.slice(0, 3).map((d) => {
          const m = db.get('evidence', d)
          return m ? `  “${m.content}” — ${tt(db, m.customerId)}` : `  ${d} (không còn)`
        }),
      ]
    })),
  )
  const warns = chosen.flatMap((c) => featureStats(c, sp.top, sp.rest, minN).warnings.map((h) => `${c.name}: ${h}`))
  i.push(B.h2('3. Giới hạn dữ liệu'), B.ul([...warns, `Ngưỡng mẫu nhỏ đang đặt: ${minN} khách có dữ liệu mỗi nhóm.`]))
  const whos = db.list('who')
  i.push(B.h2('4. Giả thuyết WHO 10X'))
  for (const c of whos) {
    i.push(B.h3(`${c.code}: ${c.name} — ${WHO_STATUS[c.status] ?? c.status}${c.priority === 'uu-tien' ? ' · ƯU TIÊN' : c.priority === 'du-phong' ? ' · DỰ PHÒNG' : ''}`))
    i.push(B.table(['Trường', 'Nội dung'], WHO_REQUIRED.map((h) => [h.label, String(c[h.key] ?? '') || '—'])))
  }
  const pri = whos.find((c) => c.priority === 'uu-tien')
  const back = whos.filter((c) => c.priority === 'du-phong')
  i.push(
    B.h2('5. WHO ưu tiên và dự phòng'),
    B.ul([`Ưu tiên: ${pri ? `${pri.code} — ${pri.name}` : '(chưa chọn)'}`, `Dự phòng: ${back.length ? back.map((c) => `${c.code} — ${c.name}`).join('; ') : '(chưa chọn)'}`]),
    B.h2('6. Những điều cần kiểm chứng ở Bước 5'),
    B.ul(whos.flatMap((c) => [c.unverifiedAssumptions && `${c.code} — giả định chưa xác minh: ${c.unverifiedAssumptions}`, c.validationCriteria && `${c.code} — tiêu chí kiểm chứng: ${c.validationCriteria}`].filter((h): h is string => !!h))),
  )
  return wrap(db, 'Báo cáo Bước 4 — 3–5 đặc điểm chung & giả thuyết WHO 10X', `${chosen.length} đặc điểm · ${whos.length} giả thuyết`, i)
}

export function kpiReport(db: ReportDb, from: string, to: string, campaignId = ''): ReportDoc {
  const kpis = kpiFunnel({
    from, to, campaignId, leads: db.list('lead'), consultations: db.list('consultation'), offers: db.list('offer'),
    contracts: db.list('contract'), campaigns: db.list('campaign'), revenueBasis: db.settings.defaultRevenueBasis,
  })
  const a: Block[] = []
  a.push(
    B.h2('1. KPI kỳ đo'),
    B.table(['Chỉ số', 'Giá trị', 'Tử/mẫu', 'Công thức', 'Ghi chú'], KPI_DEFS.map((l) => {
      const u = kpis.find((c) => c.key === l.key)!
      return [l.label, l.money ? money(u.value) : l.pct ? pct(u.value) : num(u.value), u.denominator !== undefined && u.denominator !== null ? `${num(u.numerator ?? null)}/${u.denominator}` : '', l.formula, u.note]
    })),
  )
  const leads = db.list('lead').filter((l) => !campaignId || l.campaignId === campaignId)
  a.push(B.h2('2. Phễu'), B.table(['Giai đoạn', 'Số lead đã đi qua'], stageFunnel(leads, LEAD_STAGES).map((l) => [STAGE_LABEL[l.stage] ?? l.stage, String(l.count)])))
  a.push(
    B.h2('3. Lead và điểm WHO 10X'),
    B.table(['Lead', 'Giai đoạn', 'Điểm / hạng', 'Trùng'], leads.map((l) => {
      const u = leadScore(l.score)
      return [`${l.name} (${l.id})`, STAGE_LABEL[l.stage] ?? l.stage, `${u.total ?? '?'} · ${u.label}`, l.duplicateOf ? `trùng ${l.duplicateOf}` : '']
    })),
  )
  const camps = db.list('campaign').filter((l) => !campaignId || l.id === campaignId)
  a.push(B.h2('4. Kênh'), B.table(['Kênh', 'Lý do', 'Ngân sách', 'KPI', 'Quyết định'], db.list('channel').map((l) => [l.name, l.reason, money(l.budget), l.kpi, l.decision || '—'])))
  a.push(
    B.h2('5. Kế hoạch nội dung'),
    B.table(['#', 'Chủ đề', 'Dạng', 'Kênh', 'Ngày', 'Trạng thái'], db.list('content').filter((l) => camps.some((u) => u.id === l.linkedCampaignId)).sort((l, u) => l.order - u.order).map((l) => [String(l.order), l.topic, CONTENT_FORMAT[l.format] ?? l.format, l.channel, dateVi(l.publishDate), l.status])),
  )
  return wrap(db, 'Báo cáo Bước 5 — Đo lường Marketing & Sales', `Kỳ ${dateVi(from) || '…'} → ${dateVi(to) || '…'}${campaignId ? ` · ${db.get('campaign', campaignId)?.name ?? campaignId}` : ''}`, a)
}

export function fullReport(db: ReportDb, from: string, to: string): ReportDoc {
  const parts = [surveyReport(db), top20Report(db), featuresReport(db), kpiReport(db, from, to)]
  const r: Block[] = []
  for (const p of parts) r.push(B.h1(p.title), B.p(p.subtitle), ...p.blocks.filter((o) => !(o.t === 'warn' && o.text.startsWith(DEMO_REPORT_LABEL))))
  return wrap(db, 'Báo cáo tổng hợp WHO 10X — 10X Tony Business Growth OS', 'Bước 2 → Bước 5', r)
}

export function buildReport(db: ReportDb, id: ReportId, from: string, to: string): ReportDoc {
  return id === 's1' ? surveyReport(db) : id === 's2' ? top20Report(db) : id === 's3' ? featuresReport(db) : id === 'kpi' ? kpiReport(db, from, to) : fullReport(db, from, to)
}

// ---------- Markdown ----------

export function blocksToMarkdown(doc: ReportDoc): string {
  const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>')
  const n: string[] = [`# ${doc.title}`, '', `_${doc.subtitle}_ · Lập lúc ${new Date(doc.generatedAt).toLocaleString('vi-VN')} · 10X Tony Business Growth OS`, '']
  for (const b of doc.blocks) {
    if (b.t === 'h1') n.push(`# ${b.text}`, '')
    else if (b.t === 'h2') n.push(`## ${b.text}`, '')
    else if (b.t === 'h3') n.push(`### ${b.text}`, '')
    else if (b.t === 'p') n.push(b.text, '')
    else if (b.t === 'note') n.push(`> [!note] ${b.text}`, '')
    else if (b.t === 'warn') n.push(`> [!warning] ${b.text}`, '')
    else if (b.t === 'bullets') n.push(...b.items.map((r) => (r.startsWith('  ') ? `    - ${r.trim()}` : `- ${r}`)), '')
    else if (b.t === 'table')
      n.push(
        `| ${b.head.map(cell).join(' | ')} |`,
        `|${b.head.map(() => '---').join('|')}|`,
        ...(b.rows.length ? b.rows.map((r) => `| ${r.map((a) => cell(a || ' ')).join(' | ')} |`) : [`| ${b.head.map((_, k) => (k ? ' ' : '(chưa có)')).join(' | ')} |`]),
        '',
      )
  }
  return n.join('\n')
}

/** Tên tệp báo cáo: "20261201-101500 <tiêu đề>[ (DEMO)].md" (HT + zg). */
export function reportFileName(doc: ReportDoc, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-')
  return `${stamp} ${safeName(`${doc.title}${doc.isDemo ? ' (DEMO)' : ''}`)}.md`
}

export { sumNull }
