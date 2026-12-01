// Logic xếp hạng Top 20% (Bước 3) — hàm thuần, port từ plugin (yt, co, ws, lc, Yn, Fr, Zx, Yx, Hi, ov…).
import type { GrowthRecord } from '@aios/shared'

type Rec = GrowthRecord
export type RevenueBasis = 'recognized' | 'collected' | 'signed-net'
export type MissingRule = 'loai-khoi-xep-hang' | 'tinh-lai-trong-so' | 'coi-thieu-la-0-da-xac-nhan'
export type TieRule = 'lay-het-dong-diem' | 'cat-dung-so-luong'

export interface Criterion {
  key: string
  label: string
  weight: number
  required: boolean
  autoRule: string
  description: string
}
export interface ScoreCell {
  customerId: string
  key: string
  value: number | null
  source: 'auto' | 'manual'
  note: string
}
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

const EPS = 1e-9

/** Tổng; null nếu có phần tử null/không hữu hạn (không thay thiếu bằng 0). */
export function sumStrict(xs: (number | null | undefined)[]): number | null {
  let t = 0
  for (const x of xs) {
    if (x === null || x === undefined || !Number.isFinite(x)) return null
    t += x
  }
  return t
}
/** a − b − c…; null nếu thiếu. */
export function subStrict(a: number | null, ...rest: (number | null)[]): number | null {
  if (a === null) return null
  let n = a
  for (const r of rest) {
    if (r === null) return null
    n -= r
  }
  return n
}
export function rate(a: number | null, b: number | null): number | null {
  return a === null || b === null || b === 0 || !Number.isFinite(a) || !Number.isFinite(b) ? null : a / b
}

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

export interface ContractEcon {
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
  missing: { field: string; label: string; contractId: string }[]
  usesInstallments: boolean
}

function installmentSums(c: Rec) {
  const ins: Rec[] = c.installments ?? []
  if (ins.length) {
    const paid = ins.filter((r) => r.paidDate)
    return {
      due: sumStrict(ins.map((r) => r.amountDue)),
      collected: paid.length ? sumStrict(paid.map((r) => r.amountPaid)) : 0,
      usesInstallments: true,
    }
  }
  return { due: c.amountDue ?? null, collected: c.amountCollected ?? null, usesInstallments: false }
}

/** Tài chính một hợp đồng (Yn). */
export function contractEcon(c: Rec, basis: RevenueBasis): ContractEcon {
  const missing: ContractEcon['missing'] = []
  const need = (f: string) => {
    if (c[f] === null || c[f] === undefined) missing.push({ field: f, label: CONTRACT_FIELD_LABELS[f] ?? f, contractId: c.id })
  }
  const signedNet = subStrict(c.signedDesignFee ?? null, c.discounts ?? null, c.refunds ?? null)
  ;['signedDesignFee', 'discounts', 'refunds'].forEach(need)
  const { due, collected, usesInstallments } = installmentSums(c)
  if (due === null) missing.push({ field: 'amountDue', label: CONTRACT_FIELD_LABELS.amountDue!, contractId: c.id })
  if (collected === null) missing.push({ field: 'amountCollected', label: CONTRACT_FIELD_LABELS.amountCollected!, contractId: c.id })
  const outstanding = subStrict(due, collected)
  const revenue = basis === 'recognized' ? (c.recognizedRevenue ?? null) : basis === 'collected' ? collected : signedNet
  if (basis === 'recognized') need('recognizedRevenue')
  ;['directDesignCost', 'additionalServiceCost', 'acquisitionCostAllocated', 'salesCostAllocated'].forEach(need)
  const before = subStrict(revenue, c.directDesignCost ?? null, c.additionalServiceCost ?? null)
  const after = subStrict(before, c.acquisitionCostAllocated ?? null, c.salesCostAllocated ?? null)
  const seen = new Set<string>()
  return {
    contractId: c.id,
    signedNet,
    recognized: c.recognizedRevenue ?? null,
    due,
    collected,
    outstanding,
    collectionRate: rate(collected, due),
    revenueForBasis: revenue,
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
  missing: ContractEcon['missing']
  warnings: string[]
}

const COUNTED_STATUS = ['da-ky', 'dang-thuc-hien', 'hoan-thanh', 'tam-dung', 'huy']

/** Gộp hợp đồng đã ký của một khách (Fr). period lọc theo NGÀY KÝ. */
export function customerEcon(customerId: string, contracts: Rec[], basis: RevenueBasis, period?: { from?: string; to?: string }): CustomerEcon {
  const warnings: string[] = []
  const picked = new Map<string, Rec>()
  for (const c of contracts) {
    if (c.customerId !== customerId || c.deletedAt || !COUNTED_STATUS.includes(c.contractStatus)) continue
    if (picked.has(c.id)) {
      warnings.push(`Hợp đồng ${c.id} xuất hiện hai lần — chỉ tính một lần.`)
      continue
    }
    if (period && (period.from || period.to)) {
      if (!c.contractDate) {
        warnings.push(`Hợp đồng ${c.id} chưa có ngày ký — không xác định được kỳ, không tính.`)
        continue
      }
      const d = String(c.contractDate).slice(0, 10)
      if ((period.from && d < period.from) || (period.to && d > period.to)) continue
    }
    picked.set(c.id, c)
  }
  const list = [...picked.values()]
  const ec = list.map((c) => contractEcon(c, basis))
  const has = ec.length > 0
  const sat = list.map((c) => c.satisfactionScore).filter((x): x is number => x !== null && x !== undefined)
  const refs = list.map((c) => c.verifiedReferrals ?? null)
  const late = list.map((c) => c.latePayments ?? null)
  const S = (f: (e: ContractEcon) => number | null) => (has ? sumStrict(ec.map(f)) : null)
  return {
    customerId,
    contractIds: [...picked.keys()],
    signedNet: S((e) => e.signedNet),
    recognized: S((e) => e.recognized),
    due: S((e) => e.due),
    collected: S((e) => e.collected),
    outstanding: S((e) => e.outstanding),
    collectionRate: has ? rate(sumStrict(ec.map((e) => e.collected)), sumStrict(ec.map((e) => e.due))) : null,
    directCost: S((e) => e.directCost),
    additionalCost: S((e) => e.additionalCost),
    contributionBeforeAcq: S((e) => e.contributionBeforeAcq),
    contributionAfterAcq: S((e) => e.contributionAfterAcq),
    satisfaction: sat.length ? sat.reduce((a, b) => a + b, 0) / sat.length : null,
    referrals: refs.length && refs.every((x) => x !== null) ? (refs as number[]).reduce((a, b) => a + b, 0) : null,
    latePayments: late.length && late.every((x) => x !== null) ? (late as number[]).reduce((a, b) => a + b, 0) : null,
    missing: ec.flatMap((e) => e.missing),
    warnings,
  }
}

/** Tỷ lệ kỳ trả đúng hạn từ lịch thanh toán (Vx). */
export function onTimeRatio(contracts: Rec[]) {
  let paid = 0
  let onTime = 0
  for (const c of contracts)
    for (const r of c.installments ?? []) {
      if (!r.paidDate || !r.dueDate) continue
      paid++
      if (r.paidDate <= r.dueDate) onTime++
    }
  return { ratio: paid ? onTime / paid : null, paid, onTime }
}

export function validateCriteria(cs: Criterion[]): string[] {
  const out: string[] = []
  if (!cs.length) out.push('Bộ tiêu chí chưa có tiêu chí nào.')
  const seen = new Set<string>()
  for (const c of cs) {
    if (!c.label.trim()) out.push(`Tiêu chí ${c.key} chưa có tên.`)
    if (seen.has(c.key)) out.push(`Mã tiêu chí trùng: ${c.key}.`)
    seen.add(c.key)
    if (!Number.isFinite(c.weight) || c.weight < 0 || c.weight > 100) out.push(`Trọng số của "${c.label}" phải trong khoảng 0–100%.`)
  }
  const total = cs.reduce((a, c) => a + (Number.isFinite(c.weight) ? c.weight : 0), 0)
  if (Math.abs(total - 100) > 0.001) out.push(`Tổng trọng số đang là ${Math.round(total * 100) / 100}% — phải bằng 100%.`)
  return out
}

/** CEIL(N × %) có làm tròn chống sai số. */
export function topCountOf(n: number, percent: number): number {
  return n <= 0 || !(percent > 0) ? 0 : Math.min(n, Math.ceil(Math.round(n * percent * 1e3) / 1e5))
}

const clamp10 = (x: number) => Math.max(0, Math.min(10, x))
const referralScore = (n: number) => (n <= 0 ? 0 : n === 1 ? 5 : n === 2 ? 8 : 10)
const lateScore = (n: number) => (n <= 0 ? 10 : n === 1 ? 6 : n === 2 ? 3 : 0)

/** Điểm tự động theo autoRule (Zx). Tiêu chí "manual" bỏ qua. */
export function autoScores(ids: string[], criteria: Criterion[], ctx: { econ: Map<string, CustomerEcon>; contracts: Rec[] }): ScoreCell[] {
  const out: ScoreCell[] = []
  const contribs = ids.map((i) => ctx.econ.get(i)?.contributionAfterAcq ?? null).filter((x): x is number => x !== null)
  const lo = contribs.length ? Math.min(...contribs) : 0
  const hi = contribs.length ? Math.max(...contribs) : 0
  for (const id of ids) {
    const e = ctx.econ.get(id)
    for (const c of criteria) {
      let value: number | null = null
      let note = ''
      switch (c.autoRule) {
        case 'economic-minmax': {
          const d = e?.contributionAfterAcq ?? null
          if (d === null) note = 'Thiếu dữ liệu đóng góp sau thu hút.'
          else {
            value = hi === lo ? 10 : clamp10(((d - lo) / (hi - lo)) * 10)
            note = hi === lo ? 'Mọi khách bằng nhau → 10.' : `min–max trên ${contribs.length} khách`
          }
          break
        }
        case 'on-time-payment': {
          const cs = ctx.contracts.filter((x) => e?.contractIds.includes(x.id))
          const o = onTimeRatio(cs)
          if (o.ratio !== null) {
            value = clamp10(o.ratio * 10)
            note = `${o.onTime}/${o.paid} kỳ trả đúng hạn`
          } else if (e?.latePayments !== null && e?.latePayments !== undefined) {
            value = lateScore(e.latePayments)
            note = `${e.latePayments} lần trễ hạn`
          } else note = 'Chưa có lịch thanh toán hoặc số lần trễ.'
          break
        }
        case 'satisfaction':
          if (e?.satisfaction !== null && e?.satisfaction !== undefined) {
            value = clamp10(e.satisfaction)
            note = 'Trung bình điểm hài lòng'
          } else note = 'Chưa có điểm hài lòng.'
          break
        case 'referral':
          if (e?.referrals !== null && e?.referrals !== undefined) {
            value = referralScore(e.referrals)
            note = `${e.referrals} giới thiệu đã xác minh`
          } else note = 'Chưa có số giới thiệu đã xác minh.'
          break
        default:
          continue
      }
      out.push({ customerId: id, key: c.key, value, source: 'auto', note })
    }
  }
  return out
}

/** Điểm hiệu lực: chấm tay (có giá trị) ghi đè điểm tự động. */
export function effectiveScore(scores: ScoreCell[], customerId: string, key: string): ScoreCell | null {
  return (
    scores.find((r) => r.customerId === customerId && r.key === key && r.source === 'manual' && r.value !== null) ??
    scores.find((r) => r.customerId === customerId && r.key === key && r.source === 'auto') ??
    null
  )
}

export interface RankInput {
  criteria: Criterion[]
  missingDataRule: MissingRule
  customerIds: string[]
  scores: ScoreCell[]
  topPercent: number
  absoluteMinScore: number | null
  tieRule: TieRule
  /** Đóng góp sau thu hút — dùng phá đồng điểm khi cắt đúng số lượng. */
  contribution: Map<string, number | null>
}
export interface RankOutput {
  rows: RankRow[]
  eligibleCount: number
  topCount: number
  topSize: number
  warnings: string[]
}

/** Chấm điểm tổng và xếp hạng (Yx). */
export function rankCustomers(inp: RankInput): RankOutput {
  const warnings: string[] = []
  const errs = validateCriteria(inp.criteria)
  if (errs.length) return { rows: [], eligibleCount: 0, topCount: 0, topSize: 0, warnings: errs }
  const rule = inp.missingDataRule
  const all: RankRow[] = []
  for (const id of inp.customerIds) {
    let sum = 0
    let used = 0
    const bad: string[] = []
    for (const c of inp.criteria) {
      if (c.weight === 0) continue
      const v = effectiveScore(inp.scores, id, c.key)?.value ?? null
      if (v === null || !Number.isFinite(v)) {
        if (c.required) bad.push(c.label)
        if (rule === 'coi-thieu-la-0-da-xac-nhan') used += c.weight
        continue
      }
      if (v < 0 || v > 10) {
        bad.push(`${c.label} (điểm ngoài 0–10)`)
        continue
      }
      sum += v * c.weight
      used += c.weight
    }
    let reason = ''
    if (bad.length && rule === 'loai-khoi-xep-hang') reason = `Thiếu tiêu chí bắt buộc: ${bad.join(', ')}`
    if (!reason && used <= 0) reason = 'Không có tiêu chí nào có dữ liệu.'
    all.push({ customerId: id, totalScore: reason ? null : sum / used, rank: null, inTop: false, belowThreshold: false, tieAtBoundary: false, excludedReason: reason, usedWeightTotal: used })
  }
  const ok = all.filter((r) => r.totalScore !== null)
  if (rule === 'tinh-lai-trong-so' && ok.some((r) => r.usedWeightTotal < 100 - EPS))
    warnings.push("Một số khách được tính trên trọng số chia lại vì thiếu tiêu chí — xem cột 'Trọng số dùng'.")
  const contrib = (id: string) => inp.contribution.get(id) ?? null
  ok.sort((a, b) => {
    const d = b.totalScore! - a.totalScore!
    if (Math.abs(d) > EPS) return d
    const ca = contrib(a.customerId)
    const cb = contrib(b.customerId)
    if (ca !== cb) return ca === null ? 1 : cb === null ? -1 : cb - ca
    return a.customerId.localeCompare(b.customerId)
  })
  ok.forEach((r, i) => {
    const prev = ok[i - 1]
    r.rank = prev && Math.abs(prev.totalScore! - r.totalScore!) <= EPS ? prev.rank : i + 1
  })
  const topCount = topCountOf(ok.length, inp.topPercent)
  if (topCount > 0) {
    const edge = ok[topCount - 1]!.totalScore!
    const same = (r: RankRow) => Math.abs(r.totalScore! - edge) <= EPS
    const ties = ok.filter(same)
    const straddle = ties.length > 1 && ok.indexOf(ties[0]!) < topCount && ok.indexOf(ties[ties.length - 1]!) >= topCount
    ok.forEach((r, i) => {
      r.inTop = inp.tieRule === 'lay-het-dong-diem' ? i < topCount || same(r) : i < topCount
      if (straddle && same(r)) r.tieAtBoundary = true
    })
    if (straddle)
      warnings.push(
        inp.tieRule === 'lay-het-dong-diem'
          ? `Có ${ties.length} khách đồng ${edge.toFixed(2)} điểm tại ranh giới — đã lấy hết, nhóm Top có ${ok.filter((r) => r.inTop).length} khách (TopCount = ${topCount}).`
          : `Có ${ties.length} khách đồng ${edge.toFixed(2)} điểm tại ranh giới — đã cắt đúng ${topCount} khách theo đóng góp sau thu hút rồi mã khách.`,
      )
  }
  if (inp.absoluteMinScore !== null && Number.isFinite(inp.absoluteMinScore)) {
    for (const r of ok)
      if (r.inTop && r.totalScore! < inp.absoluteMinScore - EPS) {
        r.inTop = false
        r.belowThreshold = true
      }
    const n = ok.filter((r) => r.belowThreshold).length
    if (n) warnings.push(`${n} khách nằm trong Top theo tỷ lệ nhưng dưới ngưỡng tuyệt đối ${inp.absoluteMinScore} điểm — đã loại khỏi nhóm Top.`)
  }
  const bad = all.filter((r) => r.totalScore === null)
  if (bad.length) warnings.push(`${bad.length} khách không đủ dữ liệu để xếp hạng.`)
  return { rows: [...ok, ...bad], eligibleCount: ok.length, topCount, topSize: ok.filter((r) => r.inTop).length, warnings }
}

/** Tách nhóm Top / còn lại từ kết quả đã chốt (Hi). */
export function splitTop(results: RankRow[]) {
  const t = results.filter((r) => r.totalScore !== null)
  return { top: t.filter((r) => r.inTop).map((r) => r.customerId), rest: t.filter((r) => !r.inTop).map((r) => r.customerId) }
}

export function avgOf(xs: (number | null)[]) {
  const v = xs.filter((x): x is number => x !== null && Number.isFinite(x))
  return { value: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, n: v.length, of: xs.length }
}
export function shareOf(xs: (boolean | null)[]) {
  const v = xs.filter((x): x is boolean => x !== null)
  return { value: v.length ? v.filter(Boolean).length / v.length : null, n: v.length, of: xs.length }
}
export function countShares(xs: string[]) {
  const m = new Map<string, number>()
  for (const x of xs) {
    const k = x.trim() || '(chưa có)'
    m.set(k, (m.get(k) ?? 0) + 1)
  }
  return [...m.entries()].map(([key, count]) => ({ key, count, share: xs.length ? count / xs.length : 0 })).sort((a, b) => b.count - a.count)
}

export interface GroupSummary {
  size: number
  fee: ReturnType<typeof avgOf>
  contribution: ReturnType<typeof avgOf>
  collectionRate: ReturnType<typeof avgOf>
  serviceCost: ReturnType<typeof avgOf>
  satisfaction: ReturnType<typeof avgOf>
  referralRate: ReturnType<typeof shareOf>
  sources: ReturnType<typeof countShares>
  projectTypes: ReturnType<typeof countShares>
  problems: string[]
}

/** Tóm tắt một nhóm khách (ov). */
export function summarizeGroup(ids: string[], customers: Map<string, Rec>, econ: Map<string, CustomerEcon>): GroupSummary {
  const e = ids.map((i) => econ.get(i))
  const cs = ids.map((i) => customers.get(i)).filter((c): c is Rec => !!c)
  return {
    size: ids.length,
    fee: avgOf(e.map((x) => x?.signedNet ?? null)),
    contribution: avgOf(e.map((x) => x?.contributionAfterAcq ?? null)),
    collectionRate: avgOf(e.map((x) => x?.collectionRate ?? null)),
    serviceCost: avgOf(e.map((x) => (x && x.directCost !== null && x.additionalCost !== null ? x.directCost + x.additionalCost : null))),
    satisfaction: avgOf(e.map((x) => x?.satisfaction ?? null)),
    referralRate: shareOf(e.map((x) => (x?.referrals === null || x?.referrals === undefined ? null : x.referrals > 0))),
    sources: countShares(cs.map((c) => c.acquisitionSource ?? '')),
    projectTypes: countShares(cs.map((c) => c.projectType || (c.numberOfFloors ? `DN ${c.numberOfFloors} phòng ban` : ''))),
    problems: cs.map((c) => c.designProblem ?? '').filter((p) => p.trim()),
  }
}

/** Phiên bản mới nhất của bộ tiêu chí (không bị bản khác thay thế). */
export function latestCriteriaSets(sets: Rec[]): Rec[] {
  const superseded = new Set(sets.map((s) => s.supersedes).filter(Boolean))
  return sets.filter((s) => !superseded.has(s.id)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
}

/** Lượt đã chốt đang dùng: meta.activeRankingRunId, nếu không thì lượt chốt mới nhất. */
export function activeRun(runs: Rec[], activeId?: string | null): Rec | undefined {
  const done = runs.filter((r) => r.status === 'da-chot')
  return done.find((r) => r.id === activeId) ?? [...done].sort((a, b) => String(b.finalizedAt).localeCompare(String(a.finalizedAt)))[0]
}

/** Khách có hợp đồng đã ký trong kỳ + tài chính từng khách (Qx). */
export function eligibleEcon(customerIds: string[], contracts: Rec[], period: { from?: string; to?: string }, basis: RevenueBasis) {
  const econ = new Map<string, CustomerEcon>()
  const ids: string[] = []
  for (const id of customerIds) {
    const e = customerEcon(id, contracts, basis, period)
    econ.set(id, e)
    if (e.contractIds.length) ids.push(id)
  }
  return { ids, econ }
}

/** Dựng ngữ cảnh + xếp hạng một lượt (od/fc). */
export function computeRun(run: Rec, set: Rec, customers: Rec[], contracts: Rec[]) {
  const { ids, econ } = eligibleEcon(customers.map((c) => c.id), contracts, { from: run.periodFrom || undefined, to: run.periodTo || undefined }, set.revenueBasis)
  const out = rankCustomers({
    criteria: set.criteria,
    missingDataRule: set.missingDataRule,
    customerIds: ids,
    scores: run.scores ?? [],
    topPercent: run.topPercent,
    absoluteMinScore: run.absoluteMinScore ?? null,
    tieRule: run.tieRule,
    contribution: new Map([...econ].map(([k, v]) => [k, v.contributionAfterAcq])),
  })
  return { ...out, ids, econ }
}
