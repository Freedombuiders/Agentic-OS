// Công thức thuần (không React) của 10X Growth OS — port từ plugin: tiền hợp đồng (Yn/lc/Fr), điểm lead (ar),
// KPI phễu (Fi), xếp hạng Top 20% (Zx/Yx), lượt đã chốt (Dt). Dùng chung cho Tổng quan, Báo cáo, Demo.
import type { GrowthRecord } from '@aios/shared'
import { inRange } from '../lib/format'

type R = GrowthRecord

/** Trạng thái hợp đồng được tính vào doanh thu (Kn). */
export const CONTRACT_COUNTED = ['da-ky', 'dang-thuc-hien', 'hoan-thanh', 'tam-dung'] as const
export const isCounted = (s: string) => (CONTRACT_COUNTED as readonly string[]).includes(s)

export type RevenueBasis = 'recognized' | 'collected' | 'signed-net' | 'signed'

export const REVENUE_BASIS_LABELS: Record<string, string> = {
  recognized: 'Doanh thu ghi nhận',
  collected: 'Tiền thực thu',
  'signed-net': 'Phí đã ký sau giảm trừ & hoàn',
}

export const STEP_STATE_LABELS: Record<string, string> = {
  'chua-bat-dau': 'Chưa bắt đầu',
  'dang-thuc-hien': 'Đang thực hiện',
  'can-bo-sung': 'Cần bổ sung dữ liệu',
  'san-sang-danh-gia': 'Đã sẵn sàng đánh giá',
  'da-xac-nhan': 'Đã xác nhận hoàn thành',
}

/** Các chặng lead (gt). */
export const LEAD_STAGES = ['tiep-can', 'dang-ky', 'sang-loc', 'lead-phu-hop', 'tu-van', 'de-xuat', 'ky-hop-dong', 'thu-phi'] as const

// ---------- số học có "thiếu dữ liệu" (null lan truyền) ----------

export function sumNull(xs: (number | null | undefined)[]): number | null {
  let t = 0
  for (const n of xs) {
    if (n === null || n === undefined || !Number.isFinite(n)) return null
    t += n
  }
  return t
}
export function subNull(a: number | null, ...rest: (number | null)[]): number | null {
  if (a === null) return null
  let n = a
  for (const i of rest) {
    if (i === null) return null
    n -= i
  }
  return n
}
export function divNull(a: number | null, b: number | null): number | null {
  return a === null || b === null || b === 0 || !Number.isFinite(a) || !Number.isFinite(b) ? null : a / b
}

// ---------- tiền hợp đồng ----------

export const CONTRACT_FIELD_LABELS: Record<string, string> = {
  signedDesignFee: 'Phí tư vấn đã ký',
  discounts: 'Giảm trừ',
  refunds: 'Hoàn tiền',
  recognizedRevenue: 'Doanh thu ghi nhận',
  amountDue: 'Tiền đến hạn',
  amountCollected: 'Tiền thực thu',
  directDesignCost: 'Chi phí tư vấn – triển khai trực tiếp',
  additionalServiceCost: 'Chi phí phục vụ bổ sung',
  acquisitionCostAllocated: 'Chi phí Marketing phân bổ',
  salesCostAllocated: 'Chi phí Sales phân bổ',
}

export interface MissingField {
  field: string
  label: string
  contractId: string
}

/** Tiền đến hạn / thực thu (lc): có lịch thì cộng theo lịch (đến hạn ≤ asOf), không thì lấy số trên hợp đồng. */
export function dueCollected(c: R, asOf?: string) {
  const inst: R[] = c.installments ?? []
  if (inst.length) {
    const dueL = inst.filter((r) => !asOf || !r.dueDate || r.dueDate <= asOf)
    const paid = inst.filter((r) => r.paidDate && (!asOf || r.paidDate <= asOf))
    return { due: sumNull(dueL.map((r) => r.amountDue)), collected: paid.length ? sumNull(paid.map((r) => r.amountPaid)) : 0, usesInstallments: true }
  }
  return { due: c.amountDue ?? null, collected: c.amountCollected ?? null, usesInstallments: false }
}

export interface ContractMoney {
  contractId: string
  signedNet: number | null
  recognized: number | null
  due: number | null
  collected: number | null
  outstanding: number | null
  collectionRate: number | null
  revenueForBasis: number | null
  directCost: number | null
  additionalCost: number | null
  marketingCost: number | null
  salesCost: number | null
  contributionBeforeAcq: number | null
  contributionAfterAcq: number | null
  missing: MissingField[]
  usesInstallments: boolean
}

export function contractMoney(c: R, basis: string): ContractMoney {
  const missing: MissingField[] = []
  const miss = (f: string) => {
    if (c[f] === null || c[f] === undefined) missing.push({ field: f, label: CONTRACT_FIELD_LABELS[f] ?? f, contractId: c.id })
  }
  const signedNet = subNull(c.signedDesignFee ?? null, c.discounts ?? null, c.refunds ?? null)
  ;['signedDesignFee', 'discounts', 'refunds'].forEach(miss)
  const { due, collected, usesInstallments } = dueCollected(c)
  if (due === null) missing.push({ field: 'amountDue', label: CONTRACT_FIELD_LABELS.amountDue, contractId: c.id })
  if (collected === null) missing.push({ field: 'amountCollected', label: CONTRACT_FIELD_LABELS.amountCollected, contractId: c.id })
  const outstanding = subNull(due, collected)
  const rev = basis === 'recognized' ? (c.recognizedRevenue ?? null) : basis === 'collected' ? collected : signedNet
  if (basis === 'recognized') miss('recognizedRevenue')
  ;['directDesignCost', 'additionalServiceCost', 'acquisitionCostAllocated', 'salesCostAllocated'].forEach(miss)
  const before = subNull(rev, c.directDesignCost ?? null, c.additionalServiceCost ?? null)
  const after = subNull(before, c.acquisitionCostAllocated ?? null, c.salesCostAllocated ?? null)
  const seen = new Set<string>()
  return {
    contractId: c.id,
    signedNet,
    recognized: c.recognizedRevenue ?? null,
    due,
    collected,
    outstanding,
    collectionRate: divNull(collected, due),
    revenueForBasis: rev,
    directCost: c.directDesignCost ?? null,
    additionalCost: c.additionalServiceCost ?? null,
    marketingCost: c.acquisitionCostAllocated ?? null,
    salesCost: c.salesCostAllocated ?? null,
    contributionBeforeAcq: before,
    contributionAfterAcq: after,
    missing: missing.filter((m) => {
      const k = `${m.contractId}|${m.field}`
      if (seen.has(k)) return false
      seen.add(k)
      return true
    }),
    usesInstallments,
  }
}

export interface CustomerEcon {
  customerId: string
  contractIds: string[]
  signedNet: number | null
  recognized: number | null
  due: number | null
  collected: number | null
  outstanding: number | null
  collectionRate: number | null
  directCost: number | null
  additionalCost: number | null
  contributionBeforeAcq: number | null
  contributionAfterAcq: number | null
  satisfaction: number | null
  referrals: number | null
  latePayments: number | null
  missing: MissingField[]
  warnings: string[]
}

/** Gộp hợp đồng theo khách (Fr). period lọc theo ngày ký. */
export function customerEcon(customerId: string, contracts: R[], basis: string, period?: { from?: string; to?: string }): CustomerEcon {
  const warnings: string[] = []
  const map = new Map<string, R>()
  for (const c of contracts) {
    if (c.customerId !== customerId) continue
    if (!(c.deletedAt === null || c.deletedAt === undefined) || !(isCounted(c.contractStatus) || c.contractStatus === 'huy')) continue
    if (map.has(c.id)) {
      warnings.push(`Hợp đồng ${c.id} xuất hiện hai lần — chỉ tính một lần.`)
      continue
    }
    if (period && (period.from || period.to)) {
      if (!c.contractDate) {
        warnings.push(`Hợp đồng ${c.id} chưa có ngày ký — không xác định được kỳ, không tính.`)
        continue
      }
      if (!inRange(c.contractDate, period.from, period.to)) continue
    }
    map.set(c.id, c)
  }
  const cs = [...map.values()]
  const m = cs.map((c) => contractMoney(c, basis))
  const sat = cs.map((c) => c.satisfactionScore).filter((x) => x !== null && x !== undefined) as number[]
  const refs = cs.map((c) => c.verifiedReferrals ?? null)
  const late = cs.map((c) => c.latePayments ?? null)
  const any = m.length > 0
  return {
    customerId,
    contractIds: [...map.keys()],
    signedNet: any ? sumNull(m.map((x) => x.signedNet)) : null,
    recognized: any ? sumNull(m.map((x) => x.recognized)) : null,
    due: any ? sumNull(m.map((x) => x.due)) : null,
    collected: any ? sumNull(m.map((x) => x.collected)) : null,
    outstanding: any ? sumNull(m.map((x) => x.outstanding)) : null,
    collectionRate: any ? divNull(sumNull(m.map((x) => x.collected)), sumNull(m.map((x) => x.due))) : null,
    directCost: any ? sumNull(m.map((x) => x.directCost)) : null,
    additionalCost: any ? sumNull(m.map((x) => x.additionalCost)) : null,
    contributionBeforeAcq: any ? sumNull(m.map((x) => x.contributionBeforeAcq)) : null,
    contributionAfterAcq: any ? sumNull(m.map((x) => x.contributionAfterAcq)) : null,
    satisfaction: sat.length ? sat.reduce((a, b) => a + b, 0) / sat.length : null,
    referrals: refs.length && refs.every((x) => x !== null) ? (refs as number[]).reduce((a, b) => a + b, 0) : null,
    latePayments: late.length && late.every((x) => x !== null) ? (late as number[]).reduce((a, b) => a + b, 0) : null,
    missing: m.flatMap((x) => x.missing),
    warnings,
  }
}

/** Tỷ lệ kỳ trả đúng hạn (Vx). */
export function onTimeRatio(contracts: R[]) {
  let paid = 0
  let onTime = 0
  for (const c of contracts) for (const r of c.installments ?? []) if (r.paidDate && r.dueDate) (paid++, r.paidDate <= r.dueDate && onTime++)
  return { ratio: paid ? onTime / paid : null, paid, onTime }
}

// ---------- điểm lead (ar) ----------

export const LEAD_CRITERIA = ['land', 'timeline', 'budget', 'decision', 'functional-problem'] as const
export const LEAD_CRITERIA_LABELS: Record<string, string> = {
  land: 'Nền tảng doanh nghiệp',
  timeline: 'Thời điểm triển khai',
  budget: 'Ngân sách',
  decision: 'Quyền quyết định',
  'functional-problem': 'Vấn đề vận hành',
}
/** Hạng A phải xác minh hai tiêu chí này (sc). */
export const LEAD_MUST_VERIFY = ['land', 'decision'] as const

export const gradeOf = (t: number) => (t >= 8 ? 'A' : t >= 5 ? 'B' : t >= 3 ? 'C' : 'D')

export interface LeadScoreResult {
  total: number | null
  minPossible: number
  maxPossible: number
  known: number
  missing: string[]
  grade: string | null
  confirmed: boolean
  label: string
  reasons: string[]
}

export function leadScore(score: R | null | undefined): LeadScoreResult {
  if (!score)
    return { total: null, minPossible: 0, maxPossible: 10, known: 0, missing: LEAD_CRITERIA.map((u) => LEAD_CRITERIA_LABELS[u]), grade: null, confirmed: false, label: 'Chưa chấm', reasons: ['Chưa chấm điểm lead.'] }
  let t = 0
  let known = 0
  const missing: string[] = []
  for (const u of LEAD_CRITERIA) {
    const s = score.criteria?.[u]?.score ?? null
    if (s === null) missing.push(LEAD_CRITERIA_LABELS[u])
    else (t += s, known++)
  }
  const max = t + missing.length * 2
  if (missing.length) {
    const lo = gradeOf(t)
    const hi = gradeOf(max)
    return {
      total: null, minPossible: t, maxPossible: max, known, missing, grade: null, confirmed: false,
      label: lo === hi ? `${lo} (tạm — thiếu dữ liệu)` : `Thiếu dữ liệu (${hi}–${lo})`,
      reasons: [`Thiếu dữ liệu: ${missing.join(', ')}.`],
    }
  }
  const g = gradeOf(t)
  let confirmed = true
  const reasons: string[] = []
  if (g === 'A') {
    const un = LEAD_MUST_VERIFY.filter((c) => !score.criteria[c].verified)
    if (un.length) {
      confirmed = false
      reasons.push(`Chưa xác minh: ${un.map((c) => LEAD_CRITERIA_LABELS[c]).join(', ')} — chưa công nhận hạng A.`)
    }
  }
  return { total: t, minPossible: t, maxPossible: max, known, missing, grade: g, confirmed, label: confirmed ? g : `${g} (chưa xác minh)`, reasons }
}
/** Lead A/B đã được công nhận (nd). */
export const isLeadAB = (score: R | null | undefined) => {
  const r = leadScore(score)
  return r.confirmed && (r.grade === 'A' || r.grade === 'B')
}

// ---------- KPI phễu (Fi) ----------

export interface KpiDef {
  key: string
  label: string
  formula: string
  pct?: boolean
  money?: boolean
}
export const KPI_DEFS: KpiDef[] = [
  { key: 'leads', label: 'Lead thực tế', formula: 'Số lead KHÔNG trùng có ngày phát sinh trong kỳ' },
  { key: 'leadsAB', label: 'Lead A/B', formula: 'Lead trong kỳ có hạng A/B được công nhận (đủ 5 tiêu chí; A phải xác minh Nền tảng doanh nghiệp + Quyền quyết định)' },
  { key: 'abRate', label: 'Tỷ lệ A/B', pct: true, formula: 'Lead A/B ÷ Lead thực tế trong kỳ' },
  { key: 'consultScheduled', label: 'Lịch tư vấn', formula: 'Cuộc tư vấn có ngày hẹn trong kỳ' },
  { key: 'consultHeld', label: 'Cuộc tư vấn đã diễn ra', formula: "Cuộc tư vấn trạng thái 'đã diễn ra' có ngày diễn ra trong kỳ" },
  { key: 'offersSent', label: 'Đề xuất đã gửi', formula: 'Đề xuất có ngày gửi trong kỳ' },
  { key: 'contracts', label: 'Hợp đồng tư vấn', formula: 'Hợp đồng đã ký có ngày ký trong kỳ' },
  { key: 'signRate', label: 'Tỷ lệ ký', pct: true, formula: 'Hợp đồng ký trong kỳ có nguồn từ lead (phễu) ÷ Cuộc tư vấn đã diễn ra trong kỳ' },
  { key: 'signedFee', label: 'Phí tư vấn ký mới', money: true, formula: 'Σ (phí đã ký − giảm trừ − hoàn) của hợp đồng ký trong kỳ' },
  { key: 'feeDue', label: 'Phí tư vấn đến hạn', money: true, formula: 'Σ khoản trong lịch thanh toán có hạn trong kỳ (hợp đồng không có lịch: không tính, ghi chú riêng)' },
  { key: 'collected', label: 'Tiền thực thu', money: true, formula: 'Σ khoản đã thu có ngày thu trong kỳ (theo lịch thanh toán)' },
  { key: 'marketingCost', label: 'Chi phí Marketing', money: true, formula: 'Σ sổ chi phí loại Marketing có ngày trong kỳ' },
  { key: 'salesCost', label: 'Chi phí Sales', money: true, formula: 'Σ sổ chi phí loại Sales có ngày trong kỳ' },
  { key: 'cac', label: 'CAC tư vấn', money: true, formula: '(Chi phí Marketing + Sales trong kỳ) ÷ Hợp đồng ký trong kỳ có nguồn từ lead (phễu)' },
  { key: 'directCost', label: 'Chi phí tư vấn – triển khai trực tiếp', money: true, formula: 'Σ chi phí tư vấn – triển khai trực tiếp của hợp đồng ký trong kỳ' },
  { key: 'contribBefore', label: 'Đóng góp trước thu hút', money: true, formula: 'Σ (doanh thu theo cơ sở đo − chi phí trực tiếp − chi phí phục vụ bổ sung) của hợp đồng ký trong kỳ' },
  { key: 'contribAfter', label: 'Đóng góp sau thu hút', money: true, formula: 'Đóng góp trước thu hút − Chi phí Marketing − Chi phí Sales trong kỳ' },
]

export interface KpiValue {
  key: string
  value: number | null
  note: string
  numerator?: number | null
  denominator?: number | null
}

/** Ngày phát sinh lead (cc). */
export const leadDate = (l: R) => l.stageHistory?.[0]?.date || (l.createdAt ? String(l.createdAt).slice(0, 10) : '')

export interface KpiInput {
  from: string
  to: string
  campaignId: string
  leads: R[]
  consultations: R[]
  offers: R[]
  contracts: R[]
  campaigns: R[]
  revenueBasis: string
}

export function kpiFunnel(e: KpiInput): KpiValue[] {
  const { from: t, to: n } = e
  const cid = e.campaignId
  const live = (xs: R[]) => xs.filter((x) => x.deletedAt === null || x.deletedAt === undefined)
  const leads = live(e.leads).filter((l) => !cid || l.campaignId === cid)
  const ids = new Set(leads.map((l) => l.id))
  const real = leads.filter((l) => !l.duplicateOf && inRange(leadDate(l), t, n))
  const dup = leads.filter((l) => l.duplicateOf && inRange(leadDate(l), t, n)).length
  const ab = real.filter((l) => isLeadAB(l.score))
  const inC = (id: string) => !cid || ids.has(id)
  const cons = live(e.consultations).filter((c) => inC(c.leadId))
  const scheduled = cons.filter((c) => inRange(c.scheduledAt, t, n))
  const held = cons.filter((c) => c.status === 'da-dien-ra' && inRange(c.heldAt, t, n))
  const offers = live(e.offers).filter((o) => inC(o.leadId) && o.status !== 'nhap' && inRange(o.sentAt, t, n))
  const allC = live(e.contracts).filter((c) => !cid || ids.has(c.leadId))
  const signed = allC.filter((c) => isCounted(c.contractStatus) && inRange(c.contractDate, t, n))
  const fromFunnel = signed.filter((c) => !!c.leadId)
  const noDate = allC.filter((c) => isCounted(c.contractStatus) && !c.contractDate).length
  const money = signed.map((c) => contractMoney(c, e.revenueBasis))
  let due = 0
  let paid = 0
  let dueMiss = 0
  let paidMiss = 0
  let noSched = 0
  for (const c of allC.filter((x) => isCounted(x.contractStatus))) {
    const inst: R[] = c.installments ?? []
    if (!inst.length) {
      noSched++
      continue
    }
    for (const r of inst) {
      if (r.dueDate && inRange(r.dueDate, t, n)) r.amountDue === null ? dueMiss++ : (due += r.amountDue)
      if (r.paidDate && inRange(r.paidDate, t, n)) r.amountPaid === null ? paidMiss++ : (paid += r.amountPaid)
    }
  }
  const costs = live(e.campaigns)
    .filter((c) => !cid || c.id === cid)
    .flatMap((c) => c.costEntries ?? [])
    .filter((c: R) => inRange(c.date, t, n))
  const cost = (type: string) => {
    const l = costs.filter((c: R) => c.type === type)
    return { v: sumNull(l.map((c: R) => c.amount)), n: l.length }
  }
  const mk = cost('marketing')
  const sl = cost('sales')
  const both = sumNull([mk.v, sl.v])
  const signedFee = sumNull(money.map((m) => m.signedNet))
  const direct = sumNull(money.map((m) => m.directCost))
  const before = sumNull(money.map((m) => m.contributionBeforeAcq))
  const after = subNull(before, mk.v, sl.v)
  const miss = (k: keyof ContractMoney) => {
    const x = money.filter((m) => m[k] === null).length
    return x ? `${x}/${money.length} hợp đồng thiếu dữ liệu → chưa đủ dữ liệu.` : ''
  }
  const period = `Kỳ ${t || '…'} → ${n || '…'}`
  const U = (key: string, value: number | null, note = '', numerator?: number | null, denominator?: number | null): KpiValue => ({
    key, value, note: [period, note].filter(Boolean).join(' · '), numerator, denominator,
  })
  return [
    U('leads', real.length, dup ? `Đã loại ${dup} lead trùng.` : ''),
    U('leadsAB', ab.length),
    U('abRate', divNull(ab.length, real.length), real.length ? '' : 'Chưa có lead trong kỳ — không chia cho 0.', ab.length, real.length),
    U('consultScheduled', scheduled.length),
    U('consultHeld', held.length),
    U('offersSent', offers.length),
    U('contracts', signed.length, [`${fromFunnel.length} từ phễu lead.`, noDate ? `${noDate} hợp đồng đã ký nhưng thiếu ngày ký — không tính vào kỳ nào.` : ''].filter(Boolean).join(' ')),
    U('signRate', divNull(fromFunnel.length, held.length), held.length ? '' : 'Chưa có cuộc tư vấn đã diễn ra — không chia cho 0.', fromFunnel.length, held.length),
    U('signedFee', signed.length ? signedFee : 0, miss('signedNet')),
    U('feeDue', dueMiss ? null : due, [dueMiss ? `${dueMiss} khoản thiếu số tiền.` : '', noSched ? `${noSched} hợp đồng chưa có lịch thanh toán — không tính.` : ''].filter(Boolean).join(' ')),
    U('collected', paidMiss ? null : paid, [paidMiss ? `${paidMiss} khoản đã thu nhưng thiếu số tiền.` : '', noSched ? `${noSched} hợp đồng chưa có lịch thanh toán — không tính.` : ''].filter(Boolean).join(' ')),
    U('marketingCost', mk.v, mk.v === null ? 'Có khoản chi thiếu số tiền.' : `${mk.n} khoản`),
    U('salesCost', sl.v, sl.v === null ? 'Có khoản chi thiếu số tiền.' : `${sl.n} khoản`),
    U('cac', divNull(both, fromFunnel.length), fromFunnel.length ? `Mẫu số: ${fromFunnel.length} hợp đồng từ phễu (không tính ${signed.length - fromFunnel.length} hợp đồng ngoài phễu).` : 'Chưa có hợp đồng từ phễu trong kỳ — không chia cho 0.', both, fromFunnel.length),
    U('directCost', signed.length ? direct : 0, miss('directCost')),
    U('contribBefore', signed.length ? before : 0, miss('contributionBeforeAcq')),
    U('contribAfter', signed.length ? after : subNull(0, mk.v, sl.v), ''),
  ]
}

/** Phễu theo chặng (id): đếm lead từng đạt tới chặng đó hoặc cao hơn. */
export function stageFunnel(leads: R[], stages: readonly string[] = LEAD_STAGES) {
  const n = leads.filter((l) => (l.deletedAt === null || l.deletedAt === undefined) && !l.duplicateOf)
  return stages.map((stage, i) => ({
    stage,
    count: n.filter((l) => {
      const reached = new Set<string>((l.stageHistory ?? []).map((s: R) => s.to))
      reached.add(l.stage)
      return stages.slice(i).some((s) => reached.has(s))
    }).length,
  }))
}

// ---------- xếp hạng Top 20% ----------

export interface RankCriterion {
  key: string
  label: string
  weight: number
  required: boolean
  autoRule: string
  description: string
}
/** Bộ tiêu chí mặc định (Xx). */
export const DEFAULT_RANK_CRITERIA: RankCriterion[] = [
  { key: 'economic', label: 'Đóng góp kinh tế', weight: 30, required: true, autoRule: 'economic-minmax', description: 'Đóng góp sau thu hút, quy về 0–10 theo min–max trong nhóm đủ điều kiện.' },
  { key: 'on-time-payment', label: 'Thanh toán đúng hạn', weight: 15, required: true, autoRule: 'on-time-payment', description: 'Từ lịch thanh toán (kỳ trả ≤ hạn); không có lịch thì theo số lần trễ: 0→10, 1→6, 2→3, ≥3→0.' },
  { key: 'satisfaction', label: 'Kết quả và sự hài lòng', weight: 15, required: true, autoRule: 'satisfaction', description: 'Điểm hài lòng 0–10 trung bình các hợp đồng.' },
  { key: 'referral', label: 'Khả năng giới thiệu', weight: 20, required: false, autoRule: 'referral', description: 'Giới thiệu đã xác minh: 0→0, 1→5, 2→8, ≥3→10. Có thể chấm tay nếu có tín hiệu giới thiệu rõ.' },
  { key: 'ease-of-service', label: 'Mức độ thuận lợi phục vụ', weight: 10, required: false, autoRule: 'manual', description: 'Chấm tay 0–10: số lần đổi ý, mức phối hợp, khiếu nại.' },
  { key: 'positioning-fit', label: 'Phù hợp định vị Tony Hoang', weight: 10, required: false, autoRule: 'manual', description: 'Chấm tay 0–10: chủ SME / doanh nghiệp vừa ngành mãi xanh, cần tinh gọn và tăng trưởng bằng AI, coi trọng phương pháp.' },
]

const clamp10 = (e: number) => Math.max(0, Math.min(10, e))
const referralScore = (e: number) => (e <= 0 ? 0 : e === 1 ? 5 : e === 2 ? 8 : 10)
const lateScore = (e: number) => (e <= 0 ? 10 : e === 1 ? 6 : e === 2 ? 3 : 0)

export interface RankScore {
  customerId: string
  key: string
  value: number | null
  source: 'auto' | 'manual'
  note: string
}

/** Điểm tự tính theo tiêu chí (Zx). */
export function autoScores(ids: string[], criteria: R[], ctx: { econ: Map<string, CustomerEcon>; contracts: R[] }): RankScore[] {
  const out: RankScore[] = []
  const vals = ids.map((s) => ctx.econ.get(s)?.contributionAfterAcq ?? null).filter((s): s is number => s !== null)
  const lo = vals.length ? Math.min(...vals) : 0
  const hi = vals.length ? Math.max(...vals) : 0
  for (const id of ids) {
    const l = ctx.econ.get(id)
    for (const u of criteria) {
      let value: number | null = null
      let note = ''
      switch (u.autoRule) {
        case 'economic-minmax': {
          const d = l?.contributionAfterAcq ?? null
          if (d === null) note = 'Thiếu dữ liệu đóng góp sau thu hút.'
          else (value = hi === lo ? 10 : clamp10(((d - lo) / (hi - lo)) * 10), (note = hi === lo ? 'Mọi khách bằng nhau → 10.' : `min–max trên ${vals.length} khách`))
          break
        }
        case 'on-time-payment': {
          const cs = ctx.contracts.filter((f) => l?.contractIds.includes(f.id))
          const m = onTimeRatio(cs)
          if (m.ratio !== null) (value = clamp10(m.ratio * 10), (note = `${m.onTime}/${m.paid} kỳ trả đúng hạn`))
          else if (l?.latePayments !== null && l?.latePayments !== undefined) (value = lateScore(l.latePayments), (note = `${l.latePayments} lần trễ hạn`))
          else note = 'Chưa có lịch thanh toán hoặc số lần trễ.'
          break
        }
        case 'satisfaction':
          if (l?.satisfaction !== null && l?.satisfaction !== undefined) (value = clamp10(l.satisfaction), (note = 'Trung bình điểm hài lòng'))
          else note = 'Chưa có điểm hài lòng.'
          break
        case 'referral':
          if (l?.referrals !== null && l?.referrals !== undefined) (value = referralScore(l.referrals), (note = `${l.referrals} giới thiệu đã xác minh`))
          else note = 'Chưa có số giới thiệu đã xác minh.'
          break
        case 'manual':
          continue
      }
      out.push({ customerId: id, key: u.key, value, source: 'auto', note })
    }
  }
  return out
}

export function pickScore(scores: RankScore[], customerId: string, key: string): RankScore | null {
  const m = scores.find((r) => r.customerId === customerId && r.key === key && r.source === 'manual' && r.value !== null)
  return m || (scores.find((r) => r.customerId === customerId && r.key === key && r.source === 'auto') ?? null)
}

export function criteriaProblems(criteria: R[]): string[] {
  const t: string[] = []
  if (!criteria.length) t.push('Bộ tiêu chí chưa có tiêu chí nào.')
  const seen = new Set<string>()
  for (const r of criteria) {
    if (!String(r.label ?? '').trim()) t.push(`Tiêu chí ${r.key} chưa có tên.`)
    if (seen.has(r.key)) t.push(`Mã tiêu chí trùng: ${r.key}.`)
    seen.add(r.key)
    if (!Number.isFinite(r.weight) || r.weight < 0 || r.weight > 100) t.push(`Trọng số của "${r.label}" phải trong khoảng 0–100%.`)
  }
  const sum = criteria.reduce((a, r) => a + (Number.isFinite(r.weight) ? r.weight : 0), 0)
  if (Math.abs(sum - 100) > 0.001) t.push(`Tổng trọng số đang là ${Math.round(sum * 100) / 100}% — phải bằng 100%.`)
  return t
}

/** Số khách nhóm Top: làm tròn lên theo phần trăm (s2). */
export const topCountOf = (n: number, pct: number) => (n <= 0 || !(pct > 0) ? 0 : Math.min(n, Math.ceil(Math.round(n * pct * 1e3) / 1e5)))

const EPS = 1e-9

export interface RankRow {
  customerId: string
  totalScore: number | null
  rank: number | null
  inTop: boolean
  belowThreshold: boolean
  tieAtBoundary: boolean
  excludedReason: string
  usedWeightTotal: number
}

export function rankCustomers(e: {
  criteriaSet: R
  customerIds: string[]
  scores: RankScore[]
  topPercent: number
  absoluteMinScore: number | null
  tieRule: string
  contribution: Map<string, number | null>
}) {
  const warnings: string[] = []
  const criteria: R[] = e.criteriaSet.criteria
  const prob = criteriaProblems(criteria)
  if (prob.length) return { rows: [] as RankRow[], eligibleCount: 0, topCount: 0, topSize: 0, warnings: prob }
  const rule = e.criteriaSet.missingDataRule
  const rows: RankRow[] = []
  for (const id of e.customerIds) {
    let total = 0
    let used = 0
    const miss: string[] = []
    for (const c of criteria) {
      if (c.weight === 0) continue
      const v = pickScore(e.scores, id, c.key)?.value ?? null
      if (v === null || !Number.isFinite(v)) {
        if (c.required) miss.push(c.label)
        if (rule === 'coi-thieu-la-0-da-xac-nhan') used += c.weight
        continue
      }
      if (v < 0 || v > 10) {
        miss.push(`${c.label} (điểm ngoài 0–10)`)
        continue
      }
      total += v * c.weight
      used += c.weight
    }
    let reason = ''
    if (miss.length && rule === 'loai-khoi-xep-hang') reason = `Thiếu tiêu chí bắt buộc: ${miss.join(', ')}`
    if (!reason && used <= 0) reason = 'Không có tiêu chí nào có dữ liệu.'
    rows.push({ customerId: id, totalScore: reason ? null : total / used, rank: null, inTop: false, belowThreshold: false, tieAtBoundary: false, excludedReason: reason, usedWeightTotal: used })
  }
  const ok = rows.filter((r) => r.totalScore !== null)
  if (rule === 'tinh-lai-trong-so' && ok.some((r) => r.usedWeightTotal < 100 - EPS))
    warnings.push("Một số khách được tính trên trọng số chia lại vì thiếu tiêu chí — xem cột 'Trọng số dùng'.")
  const contrib = (id: string) => e.contribution.get(id) ?? null
  ok.sort((a, b) => {
    const d = (b.totalScore as number) - (a.totalScore as number)
    if (Math.abs(d) > EPS) return d
    const x = contrib(a.customerId)
    const y = contrib(b.customerId)
    if (x !== y) return x === null ? 1 : y === null ? -1 : y - x
    return a.customerId.localeCompare(b.customerId)
  })
  ok.forEach((r, i) => {
    const prev = ok[i - 1]
    r.rank = prev && Math.abs((prev.totalScore as number) - (r.totalScore as number)) <= EPS ? prev.rank : i + 1
  })
  const topCount = topCountOf(ok.length, e.topPercent)
  if (topCount > 0) {
    const cut = ok[topCount - 1].totalScore as number
    const same = (r: RankRow) => Math.abs((r.totalScore as number) - cut) <= EPS
    const tied = ok.filter(same)
    const boundary = tied.length > 1 && ok.indexOf(tied[0]) < topCount && ok.indexOf(tied[tied.length - 1]) >= topCount
    ok.forEach((r, i) => {
      r.inTop = e.tieRule === 'lay-het-dong-diem' ? i < topCount || same(r) : i < topCount
      if (boundary && same(r)) r.tieAtBoundary = true
    })
    if (boundary)
      warnings.push(
        e.tieRule === 'lay-het-dong-diem'
          ? `Có ${tied.length} khách đồng ${cut.toFixed(2)} điểm tại ranh giới — đã lấy hết, nhóm Top có ${ok.filter((r) => r.inTop).length} khách (TopCount = ${topCount}).`
          : `Có ${tied.length} khách đồng ${cut.toFixed(2)} điểm tại ranh giới — đã cắt đúng ${topCount} khách theo đóng góp sau thu hút rồi mã khách.`,
      )
  }
  if (e.absoluteMinScore !== null && Number.isFinite(e.absoluteMinScore)) {
    for (const r of ok) if (r.inTop && (r.totalScore as number) < e.absoluteMinScore - EPS) (r.inTop = false, (r.belowThreshold = true))
    const n = ok.filter((r) => r.belowThreshold).length
    if (n) warnings.push(`${n} khách nằm trong Top theo tỷ lệ nhưng dưới ngưỡng tuyệt đối ${e.absoluteMinScore} điểm — đã loại khỏi nhóm Top.`)
  }
  const bad = rows.filter((r) => r.totalScore === null)
  if (bad.length) warnings.push(`${bad.length} khách không đủ dữ liệu để xếp hạng.`)
  return { rows: [...ok, ...bad], eligibleCount: ok.length, topCount, topSize: ok.filter((r) => r.inTop).length, warnings }
}

/** Khách + hợp đồng của lượt xếp hạng (Qx/fc). */
export function rankingContext(run: R, criteriaSet: R, customers: R[], contracts: R[]) {
  const econ = new Map<string, CustomerEcon>()
  const ids: string[] = []
  for (const c of customers) {
    const s = customerEcon(c.id, contracts, criteriaSet.revenueBasis, { from: run.periodFrom, to: run.periodTo })
    econ.set(c.id, s)
    if (s.contractIds.length) ids.push(c.id)
  }
  return { ids, econ, set: criteriaSet, contracts }
}

/** Tính lại bảng xếp hạng của một lượt (od). */
export function computeRanking(run: R, criteriaSet: R, customers: R[], contracts: R[]) {
  const ctx = rankingContext(run, criteriaSet, customers, contracts)
  return {
    ...rankCustomers({
      criteriaSet,
      customerIds: ctx.ids,
      scores: run.scores ?? [],
      topPercent: run.topPercent,
      absoluteMinScore: run.absoluteMinScore ?? null,
      tieRule: run.tieRule,
      contribution: new Map([...ctx.econ].map(([k, v]) => [k, v.contributionAfterAcq])),
    }),
    ctx,
  }
}

/** Lượt xếp hạng đang dùng (Dt): meta.activeRankingRunId, nếu không có thì lượt đã chốt gần nhất. */
export function activeRun(runs: R[], meta: R | undefined): R | undefined {
  const done = runs.filter((r) => r.status === 'da-chot')
  return done.find((r) => r.id === meta?.activeRankingRunId) ?? [...done].sort((a, b) => String(b.finalizedAt).localeCompare(String(a.finalizedAt)))[0]
}

/** Đánh giá đặc điểm cho một lượt (or). */
export function assessmentOf(f: R, runId: string): R {
  return (
    (f.assessments ?? []).find((a: R) => a.rankingRunId === runId) ?? {
      rankingRunId: runId, stability: null, observableBeforeSale: null, fitCapability: null, marketingUsability: null, confidence: null, selected: false, note: '', updatedAt: '',
    }
  )
}

/** Trường bắt buộc còn trống của giả thuyết WHO (hc). */
export const WHO_REQUIRED: { key: string; label: string; required: boolean }[] = [
  { key: 'name', label: '1. Tên WHO', required: true },
  { key: 'whoIs', label: '2. WHO là ai?', required: true },
  { key: 'context', label: '3. Họ đang ở hoàn cảnh gì?', required: true },
  { key: 'trigger', label: '4. Sự kiện nào thúc đẩy nhu cầu?', required: true },
  { key: 'urgentProblem', label: '5. Vấn đề cấp thiết là gì?', required: true },
  { key: 'desiredOutcome', label: '6. Họ muốn đạt kết quả nào?', required: true },
  { key: 'triedSolutions', label: '7. Họ đã thử phương án gì?', required: false },
  { key: 'financialCondition', label: '8. Điều kiện tài chính?', required: true },
  { key: 'decisionAuthority', label: '9. Quyền quyết định?', required: true },
  { key: 'buyingTimeline', label: '10. Thời gian dự kiến mua?', required: true },
  { key: 'whyKisato', label: '11. Vì sao Tony Hoang phù hợp?', required: true },
  { key: 'top20Evidence', label: '12. Bằng chứng từ Top 20%', required: true },
  { key: 'interviewEvidence', label: '13. Bằng chứng phỏng vấn', required: true },
  { key: 'unverifiedAssumptions', label: '14. Giả định chưa xác minh', required: true },
  { key: 'approach', label: '15. Cách tiếp cận', required: true },
  { key: 'testMessage', label: '16. Thông điệp thử nghiệm', required: true },
  { key: 'validationCriteria', label: '17. Tiêu chí kiểm chứng', required: true },
  { key: 'owner', label: '18. Chủ sở hữu giả thuyết', required: true },
]
export const whoMissing = (w: R) => WHO_REQUIRED.filter((f) => f.required && !String(w[f.key] ?? '').trim()).map((f) => f.label)
