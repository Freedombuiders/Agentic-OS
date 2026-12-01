// Khách hàng + hợp đồng: nhãn, kiểm tra hồ sơ, trùng lặp, tài chính hợp đồng (port từ plugin: pd, wc, Yn, Fr, lc, co, yt, ws).
import type { GrowthRecord } from '@aios/shared'
import { norm, normPhone } from '../lib/format'

export const CONTRACT_STATUS: Record<string, string> = {
  nhap: 'Nháp / chưa ký',
  'da-ky': 'Đã ký',
  'dang-thuc-hien': 'Đang thực hiện',
  'hoan-thanh': 'Hoàn thành',
  'tam-dung': 'Tạm dừng',
  huy: 'Huỷ',
}
/** Trạng thái hợp đồng tính là "đã ký". */
export const SIGNED_STATUSES = ['da-ky', 'dang-thuc-hien', 'hoan-thanh', 'tam-dung']

export const PROGRESS_STATUS: Record<string, string> = {
  'chua-bat-dau': 'Chưa bắt đầu',
  'dang-thuc-hien': 'Đang thực hiện',
  'hoan-thanh': 'Hoàn thành',
}

export const REVENUE_BASIS: Record<string, string> = {
  recognized: 'Doanh thu ghi nhận',
  collected: 'Tiền thực thu',
  'signed-net': 'Phí đã ký sau giảm trừ & hoàn',
  signed: 'Phí đã ký sau giảm trừ & hoàn',
}

export const ENTRY_SOURCE: Record<string, string> = {
  'tu-nghien-cuu': 'Tự nghiên cứu',
  'quang-cao-form': 'Quảng cáo – form',
  'gioi-thieu': 'Giới thiệu',
  'su-kien': 'Sự kiện',
}
export const INTAKE_STATUS: Record<string, string> = {
  'moi-dang-ky': 'Mới đăng ký',
  'da-goi-xac-nhan': 'Đã gọi xác nhận',
  'da-hen-zoom': 'Đã hẹn Zoom',
  'da-tu-van': 'Đã tư vấn',
  'da-gui-de-xuat': 'Đã gửi đề xuất',
  'da-chot': 'Đã chốt (ký HĐ)',
  'khong-chot': 'Không chốt',
}
export const ZOOM_STATUS: Record<string, string> = { 'da-dat': 'Đã đặt', 'da-dien-ra': 'Đã diễn ra', vang: 'Khách vắng', doi: 'Dời lịch', huy: 'Huỷ' }

export const DECISION_ROLE: Record<string, string> = {
  'quyet-dinh': 'Người quyết định',
  'dong-quyet-dinh': 'Đồng quyết định',
  'anh-huong': 'Người ảnh hưởng',
  'khong-ro': 'Chưa rõ',
}

export const EVIDENCE_CATEGORY: Record<string, string> = {
  trigger: 'Sự kiện kích hoạt (Trigger)',
  pain: 'Nỗi đau (Pain)',
  'desired-outcome': 'Kết quả mong muốn (Desired Outcome)',
  obstacle: 'Trở ngại (Obstacle)',
  'previous-solution': 'Giải pháp từng thử (Previous Solution)',
  'buying-criteria': 'Tiêu chí mua (Buying Criteria)',
  'decision-process': 'Quy trình quyết định (Decision Process)',
  'perceived-value': 'Giá trị cảm nhận (Perceived Value)',
  satisfaction: 'Mức hài lòng (Satisfaction)',
  'referral-signal': 'Tín hiệu giới thiệu (Referral Signal)',
}
export const EVIDENCE_AUTHOR: Record<string, string> = {
  'khach-noi-nguyen-van': 'Khách nói nguyên văn',
  'nhan-vien-nhan-dinh': 'Nhận định của nhân viên',
  'ai-de-xuat': 'AI đề xuất (đã duyệt)',
}
export const WHO_STATUS: Record<string, string> = {
  nhap: 'Nháp',
  'cho-nghien-cuu': 'Chờ nghiên cứu',
  'san-sang-thu-nghiem': 'Sẵn sàng thử nghiệm',
  'dang-thu-nghiem': 'Đang thử nghiệm',
  'co-tin-hieu-tich-cuc': 'Có tín hiệu tích cực',
  'da-kiem-chung': 'Đã kiểm chứng',
  'bi-bac-bo': 'Bị bác bỏ',
  'tam-dung': 'Tạm dừng',
}

export const NEED_KINDS: Record<string, string> = { job: 'Việc cần làm', pain: 'Nỗi đau', gain: 'Sung sướng' }

export const customerName = (c: GrowthRecord | undefined | null): string => (c ? c.anonymousName || c.fullName || '(chưa đặt tên)' : '—')

/** Tên khách theo mã (Tt trong plugin). */
export const customerLabel = (c: GrowthRecord | undefined | null, id = ''): string => (c ? `${c.id} · ${customerName(c)}` : id || '—')

// ---------- kiểm tra hồ sơ ----------

/** Cảnh báo hồ sơ khách (pd). */
export function customerWarnings(c: GrowthRecord): string[] {
  const t: string[] = []
  if (!String(c.fullName ?? '').trim() && !String(c.anonymousName ?? '').trim()) t.push('Cần họ tên hoặc tên ẩn danh.')
  if (c.phone && !c.phoneConsent) t.push('Có số điện thoại nhưng chưa đánh dấu khách đồng ý lưu.')
  if (c.phone && normPhone(String(c.phone)).length < 9) t.push('Số điện thoại có vẻ không đúng.')
  for (const [k, v] of [
    ['landArea', c.landArea],
    ['numberOfFloors', c.numberOfFloors],
    ['numberOfBedrooms', c.numberOfBedrooms],
    ['householdMembers', c.householdMembers],
    ['constructionBudget', c.constructionBudget],
  ] as const) {
    if (v != null && (!Number.isFinite(v) || v < 0)) t.push(`${k}: phải là số không âm.`)
  }
  if (c.numberOfFloors != null && c.numberOfFloors > 10) t.push('Số phòng ban bất thường (> 10).')
  return t
}

/** Khách có thể trùng (wc): cùng SĐT, hoặc cùng họ tên + địa điểm. */
export function customerDuplicates(c: GrowthRecord, all: GrowthRecord[]): { id: string; reason: string }[] {
  const out: { id: string; reason: string }[] = []
  const phone = normPhone(String(c.phone ?? ''))
  const name = norm(String(c.fullName ?? ''))
  for (const a of all) {
    if (a.id === c.id || a.deletedAt) continue
    if (phone && phone.length >= 9 && normPhone(String(a.phone ?? '')) === phone) out.push({ id: a.id, reason: 'Trùng số điện thoại' })
    else if (name && norm(String(a.fullName ?? '')) === name && norm(String(a.landLocation ?? '')) === norm(String(c.landLocation ?? '')))
      out.push({ id: a.id, reason: 'Trùng họ tên + địa điểm doanh nghiệp' })
  }
  return out
}

// ---------- tài chính hợp đồng (Yn / Fr) ----------

/** Tổng; null nếu có số thiếu (yt). */
export function sumAll(xs: (number | null | undefined)[]): number | null {
  let t = 0
  for (const n of xs) {
    if (n == null || !Number.isFinite(n)) return null
    t += n
  }
  return t
}
/** a − b − c…; null nếu thiếu (co). */
export function minus(a: number | null | undefined, ...rest: (number | null | undefined)[]): number | null {
  if (a == null) return null
  let n = a
  for (const x of rest) {
    if (x == null) return null
    n -= x
  }
  return n
}
export function ratio(a: number | null | undefined, b: number | null | undefined): number | null {
  return a == null || b == null || b === 0 || !Number.isFinite(a) || !Number.isFinite(b) ? null : a / b
}

export interface Installment {
  id: string
  label: string
  dueDate: string
  amountDue: number | null
  paidDate: string
  amountPaid: number | null
}

export const MISSING_LABEL: Record<string, string> = {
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

/** Tiền đến hạn / thực thu: có lịch thanh toán thì tính theo lịch, không thì theo ô tổng (lc). */
export function dueCollected(c: GrowthRecord, asOf?: string) {
  const inst = (c.installments ?? []) as Installment[]
  if (inst.length) {
    const due = inst.filter((r) => !asOf || !r.dueDate || r.dueDate <= asOf)
    const paid = inst.filter((r) => r.paidDate && (!asOf || r.paidDate <= asOf))
    return { due: sumAll(due.map((r) => r.amountDue)), collected: paid.length ? sumAll(paid.map((r) => r.amountPaid)) : 0, usesInstallments: true }
  }
  return { due: (c.amountDue ?? null) as number | null, collected: (c.amountCollected ?? null) as number | null, usesInstallments: false }
}

export interface ContractFinance {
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

/** Chỉ số tài chính một hợp đồng (Yn). Thiếu số thì kết quả null — KHÔNG coi là 0. */
export function contractFinance(c: GrowthRecord, basis: string): ContractFinance {
  const missing: ContractFinance['missing'] = []
  const need = (k: string) => {
    if (c[k] == null) missing.push({ field: k, label: MISSING_LABEL[k] ?? k, contractId: c.id })
  }
  const signedNet = minus(c.signedDesignFee, c.discounts, c.refunds)
  ;['signedDesignFee', 'discounts', 'refunds'].forEach(need)
  const { due, collected, usesInstallments } = dueCollected(c)
  if (due == null) missing.push({ field: 'amountDue', label: MISSING_LABEL.amountDue!, contractId: c.id })
  if (collected == null) missing.push({ field: 'amountCollected', label: MISSING_LABEL.amountCollected!, contractId: c.id })
  const outstanding = minus(due, collected)
  const revenue = basis === 'recognized' ? (c.recognizedRevenue ?? null) : basis === 'collected' ? collected : signedNet
  if (basis === 'recognized') need('recognizedRevenue')
  ;['directDesignCost', 'additionalServiceCost', 'acquisitionCostAllocated', 'salesCostAllocated'].forEach(need)
  const before = minus(revenue, c.directDesignCost, c.additionalServiceCost)
  const after = minus(before, c.acquisitionCostAllocated, c.salesCostAllocated)
  const seen = new Set<string>()
  return {
    contractId: c.id,
    signedNet,
    recognized: c.recognizedRevenue ?? null,
    due,
    collected,
    outstanding,
    collectionRate: ratio(collected, due),
    revenueForBasis: revenue,
    directCost: c.directDesignCost ?? null,
    additionalCost: c.additionalServiceCost ?? null,
    marketingCost: c.acquisitionCostAllocated ?? null,
    salesCost: c.salesCostAllocated ?? null,
    contributionBeforeAcq: before,
    contributionAfterAcq: after,
    missing: missing.filter((m) => (seen.has(m.field) ? false : (seen.add(m.field), true))),
    usesInstallments,
  }
}

export interface CustomerFinance {
  customerId: string
  contractIds: string[]
  signedNet: number | null
  recognized: number | null
  due: number | null
  collected: number | null
  outstanding: number | null
  collectionRate: number | null
  contributionBeforeAcq: number | null
  contributionAfterAcq: number | null
  missing: { field: string; label: string; contractId: string }[]
  warnings: string[]
}

/** Gộp hợp đồng đã ký/huỷ của một khách (Fr, không lọc kỳ). */
export function customerFinance(customerId: string, contracts: GrowthRecord[], basis: string): CustomerFinance {
  const picked = contracts.filter((c) => c.customerId === customerId && !c.deletedAt && (SIGNED_STATUSES.includes(c.contractStatus) || c.contractStatus === 'huy'))
  const fin = picked.map((c) => contractFinance(c, basis))
  const some = fin.length > 0
  const sum = (f: (x: ContractFinance) => number | null) => (some ? sumAll(fin.map(f)) : null)
  return {
    customerId,
    contractIds: picked.map((c) => c.id),
    signedNet: sum((x) => x.signedNet),
    recognized: sum((x) => x.recognized),
    due: sum((x) => x.due),
    collected: sum((x) => x.collected),
    outstanding: sum((x) => x.outstanding),
    collectionRate: some ? ratio(sum((x) => x.collected), sum((x) => x.due)) : null,
    contributionBeforeAcq: sum((x) => x.contributionBeforeAcq),
    contributionAfterAcq: sum((x) => x.contributionAfterAcq),
    missing: fin.flatMap((x) => x.missing),
    warnings: [],
  }
}

/** Tỷ lệ đợt thu đúng hạn (Vx). */
export function onTimeRatio(contracts: GrowthRecord[]) {
  let paid = 0
  let onTime = 0
  for (const c of contracts) for (const r of (c.installments ?? []) as Installment[]) if (r.paidDate && r.dueDate) {
      paid++
      if (r.paidDate <= r.dueDate) onTime++
    }
  return { ratio: paid ? onTime / paid : null, paid, onTime }
}

export const newInstallment = (n: number, id: string): Installment => ({ id, label: `Đợt ${n}`, dueDate: '', amountDue: null, paidDate: '', amountPaid: null })

// ---------- hành trình khách ----------

export type JourneyTone = 'b0' | 'zoom' | 'lead' | 'ct' | 's2'
export interface JourneyItem {
  date: string
  label: string
  tone: JourneyTone
  detail?: string
  links?: string[]
}

export const LEAD_STAGE_LABEL: Record<string, string> = {
  'tiep-can': '1. Tiếp cận',
  'dang-ky': '2. Đăng ký',
  'sang-loc': '3. Sàng lọc',
  'lead-phu-hop': '4. Lead phù hợp',
  'tu-van': '5. Tư vấn',
  'de-xuat': '6. Đề xuất',
  'ky-hop-dong': '7. Ký hợp đồng tư vấn',
  'thu-phi': '8. Thu phí tư vấn',
}

/** Dòng thời gian hành trình khách (B3). Nhãn form đăng ký bỏ qua phần câu trả lời (cần mẫu form Bước 0). */
export function buildJourney(
  src: {
    research?: GrowthRecord
    lead?: GrowthRecord
    offers: GrowthRecord[]
    contracts: GrowthRecord[]
    surveys: GrowthRecord[]
    interviews: GrowthRecord[]
  },
): JourneyItem[] {
  const out: JourneyItem[] = []
  const { research: r, lead } = src
  if (r) {
    out.push({ date: r.foundDate || String(r.createdAt ?? '').slice(0, 10), label: `Vào Bước 0 — ${ENTRY_SOURCE[r.entrySource] ?? 'Tự nghiên cứu'}`, tone: 'b0', detail: r.whyNoticed })
    for (const f of r.formSubmissions ?? []) out.push({ date: String(f.submittedAt ?? '').slice(0, 10), label: `Gửi form đăng ký (${f.via ?? ''})`, tone: 'b0' })
    for (const z of r.zoomSessions ?? []) {
      out.push({
        date: String(z.scheduledAt ?? '').slice(0, 10),
        label: `Zoom tư vấn 1-1 — ${ZOOM_STATUS[z.status] ?? z.status}`,
        tone: 'zoom',
        detail: [z.notes].filter(Boolean).join(' · '),
        links: ((z.recordings ?? []) as string[]).filter((s) => s.startsWith('http')),
      })
    }
  }
  if (lead) for (const h of lead.stageHistory ?? []) out.push({ date: h.date, label: `Phễu Bước 5 → ${LEAD_STAGE_LABEL[h.to] ?? h.to}`, tone: 'lead', detail: h.condition || h.note })
  for (const o of src.offers) if (o.sentAt) out.push({ date: o.sentAt, label: 'Gửi đề xuất tư vấn', tone: 'lead' })
  for (const o of src.contracts)
    out.push({ date: o.contractDate || String(o.createdAt ?? '').slice(0, 10), label: `Hợp đồng tư vấn — ${CONTRACT_STATUS[o.contractStatus] ?? o.contractStatus}`, tone: 'ct', detail: `${o.id}` })
  for (const o of src.surveys) out.push({ date: o.respondedAt || String(o.createdAt ?? '').slice(0, 10), label: `Khảo sát (Bước 2) — ${o.status === 'da-nop' ? 'đã nộp' : 'nháp'}`, tone: 's2' })
  for (const o of src.interviews)
    out.push({ date: String(o.startedAt || o.createdAt || '').slice(0, 10), label: `Phỏng vấn 45′ (Bước 2) — ${o.status === 'hoan-thanh' ? 'hoàn thành' : 'đang làm'}`, tone: 's2' })
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

// ---------- tóm tắt nhu cầu từ Bước 0 (OC / xd) ----------

interface Need {
  kind: string
  text: string
  star?: boolean
  weight?: number | null
  fit?: string
}
export function topNeeds(needs: Need[] | undefined, kind: string, n = 3): Need[] {
  return (needs ?? [])
    .map((x, i) => ({ x, i }))
    .filter(({ x }) => x.kind === kind && String(x.text ?? '').trim())
    .sort((a, b) => Number(!!b.x.star) - Number(!!a.x.star) || (b.x.weight ?? 0) - (a.x.weight ?? 0) || a.i - b.i)
    .slice(0, n)
    .map(({ x }) => x)
}
const joinVi = (e: string[]) => (e.length <= 1 ? e.join('') : `${e.slice(0, -1).join(', ')} và ${e[e.length - 1]}`)
const lower1 = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
/** Câu tóm tắt một dòng ("Họ cần …, nhưng sợ …, mong …"). */
export function needsSummary(needs: Need[] | undefined): string | null {
  const t = (k: string) => topNeeds(needs, k, 2).map((s) => lower1(s.text.trim().replace(/[.。]+$/, '')))
  const job = t('job')
  const pain = t('pain')
  const gain = t('gain')
  if (!job.length && !pain.length && !gain.length) return null
  const s = [job.length ? `Họ cần ${joinVi(job)}` : '', pain.length ? `${job.length ? 'nhưng ' : 'Họ '}sợ ${joinVi(pain)}` : '', gain.length ? `mong ${joinVi(gain)}` : '']
    .filter(Boolean)
    .join(', ')
  return `${s}.`.replace(/^./, (x) => x.toUpperCase())
}
