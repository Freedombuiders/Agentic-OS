// Logic thuần cho B5 · Marketing & Sales: hành trình, thông điệp, nội dung, sổ chi phí, KPI/CAC.
// Công thức KPI port nguyên từ plugin (Fi, uo, Yn, lc, ar, nd, id). Dữ liệu lead/tư vấn/đề xuất/hợp đồng chỉ để đọc.
import type { GrowthRecord } from '@aios/shared'

type Rec = GrowthRecord

export const CTA_DEFAULT = 'Bình luận BẢN ĐỒ để nhận BẢN ĐỒ TĂNG TRƯỞNG BẰNG AI™.'
export const LINK_DEFAULT = 'https://bandoxaynha.com/'

export const CAMPAIGN_STATUS: Record<string, string> = { nhap: 'Nháp', 'dang-chay': 'Đang chạy', 'tam-dung': 'Tạm dừng', 'ket-thuc': 'Kết thúc' }
export const MSG_APPROVAL: Record<string, string> = { nhap: 'Nháp', 'cho-duyet': 'Chờ duyệt', 'da-duyet': 'Đã duyệt', ngung: 'Ngừng dùng' }
export const CONTENT_FORMAT: Record<string, string> = {
  'bai-viet': 'Bài viết',
  qa: 'Q&A',
  'visual-insight': 'Visual Insight',
  illustration: 'Illustration',
  graph: 'Graph',
  reel: 'Reel',
  checklist: 'Checklist',
  'case-study': 'Case Study',
}
export const CONTENT_STATUS: Record<string, string> = { 'y-tuong': 'Ý tưởng', 'dang-viet': 'Đang viết', 'cho-duyet': 'Chờ duyệt', 'da-dang': 'Đã đăng', huy: 'Huỷ' }
export const CHANNEL_DECISION: Record<string, string> = { 'tiep-tuc': 'Tiếp tục', 'toi-uu': 'Tối ưu', dung: 'Dừng' }
export const COST_TYPES: Record<string, string> = { marketing: 'Marketing', sales: 'Sales' }

export const JOURNEY_FIELDS: [string, string][] = [
  ['customerAction', 'Hành động của khách'],
  ['customerQuestion', 'Câu hỏi trong đầu khách'],
  ['fear', 'Nỗi sợ'],
  ['needToBelieve', 'Điều khách cần tin'],
  ['proofNeeded', 'Bằng chứng cần cung cấp'],
  ['kisatoAction', 'Hành động của Tony Hoang'],
  ['exitCondition', 'Điều kiện chuyển bước'],
]
export const JOURNEY_STAGES = [
  { key: 'phat-sinh', label: '1. Phát sinh nhu cầu' },
  { key: 'tim-mau', label: '2. Tìm công cụ' },
  { key: 'nhan-ra', label: '3. Nhận ra vấn đề' },
  { key: 'tim-phuong-phap', label: '4. Tìm phương pháp' },
  { key: 'so-sanh', label: '5. So sánh đơn vị' },
  { key: 'tu-van', label: '6. Tư vấn' },
  { key: 'ky', label: '7. Ký tư vấn' },
]
export const defaultJourney = () => JOURNEY_STAGES.map((s) => ({ ...s, customerAction: '', customerQuestion: '', fear: '', needToBelieve: '', proofNeeded: '', kisatoAction: '', exitCondition: '' }))

export const MESSAGE_FIELDS: [string, string][] = [
  ['who', 'WHO'],
  ['context', 'Bối cảnh (Context)'],
  ['pain', 'Nỗi đau (Pain)'],
  ['consequence', 'Hệ quả (Consequence)'],
  ['mechanism', 'Cơ chế (Mechanism)'],
  ['desiredOutcome', 'Kết quả mong muốn'],
  ['cta', 'CTA'],
  ['link', 'Link'],
]

/** fC: xem trước thông điệp. */
export function messagePreview(m: Rec): string {
  return [m.who && `Gửi ${m.who}.`, m.context, m.pain, m.consequence, m.mechanism, m.desiredOutcome, m.cta, m.link]
    .filter((t) => t && String(t).trim())
    .join('\n\n')
}

export const LEAD_STAGES = ['tiep-can', 'dang-ky', 'sang-loc', 'lead-phu-hop', 'tu-van', 'de-xuat', 'ky-hop-dong', 'thu-phi']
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
const CONTRACT_SIGNED = ['da-ky', 'dang-thuc-hien', 'hoan-thanh', 'tam-dung']
const SCORE_KEYS = ['land', 'timeline', 'budget', 'decision', 'functional-problem']
const SCORE_VERIFY = ['land', 'decision']

/** id: phễu — số lead đã đi qua mỗi giai đoạn (không tính lead trùng). */
export function funnelCounts(leads: Rec[]) {
  const ls = leads.filter((l) => !l.deletedAt && !l.duplicateOf)
  return LEAD_STAGES.map((stage, i) => ({
    stage,
    count: ls.filter((l) => {
      const seen = new Set<string>((l.stageHistory ?? []).map((s: { to: string }) => s.to))
      seen.add(l.stage)
      return LEAD_STAGES.slice(i).some((s) => seen.has(s))
    }).length,
  }))
}

/** Số lead/phù hợp/tư vấn/ký của một chủ đề nội dung — đếm từ lead gắn contentId. */
export function contentFunnel(contentId: string, leads: Rec[]) {
  const u = leads.filter((l) => !l.duplicateOf && l.contentId === contentId)
  const reach = (stage: string) =>
    u.filter((l) => (l.stageHistory ?? []).some((m: { to: string }) => LEAD_STAGES.indexOf(m.to) >= LEAD_STAGES.indexOf(stage)) || LEAD_STAGES.indexOf(l.stage) >= LEAD_STAGES.indexOf(stage)).length
  return { gen: u.length, qual: reach('lead-phu-hop'), cons: reach('tu-van'), sign: reach('ky-hop-dong') }
}

// ---------- số học an toàn (null = chưa đủ dữ liệu) ----------
export function sumNullable(xs: (number | null | undefined)[]): number | null {
  let t = 0
  for (const n of xs) {
    if (n === null || n === undefined || !Number.isFinite(n)) return null
    t += n
  }
  return t
}
export function minusNullable(a: number | null, ...rest: (number | null)[]): number | null {
  if (a === null) return null
  let n = a
  for (const i of rest) {
    if (i === null) return null
    n -= i
  }
  return n
}
export const safeDiv = (a: number | null, b: number | null): number | null => (a === null || b === null || b === 0 || !Number.isFinite(a) || !Number.isFinite(b) ? null : a / b)
const inRangeDay = (v: string | null | undefined, from?: string, to?: string) => {
  if (!v) return false
  const d = v.slice(0, 10)
  return (!from || d >= from) && (!to || d <= to)
}

// ---------- điểm lead (ar / nd) ----------
const gradeOf = (n: number) => (n >= 8 ? 'A' : n >= 5 ? 'B' : n >= 3 ? 'C' : 'D')
/** nd: lead hạng A/B được công nhận (đủ 5 tiêu chí; A phải xác minh Nền tảng DN + Quyền quyết định). */
export function isLeadAB(score: any): boolean {
  if (!score) return false
  let total = 0
  for (const k of SCORE_KEYS) {
    const c = score.criteria?.[k]?.score ?? null
    if (c === null) return false
    total += c
  }
  const g = gradeOf(total)
  if (g === 'A' && SCORE_VERIFY.some((k) => !score.criteria?.[k]?.verified)) return false
  return g === 'A' || g === 'B'
}

// ---------- hợp đồng (Yn / lc) ----------
function dueCollected(c: Rec) {
  const inst: any[] = c.installments ?? []
  if (inst.length) {
    const paid = inst.filter((r) => r.paidDate)
    return { due: sumNullable(inst.map((r) => r.amountDue)), collected: paid.length ? sumNullable(paid.map((r) => r.amountPaid)) : 0 }
  }
  return { due: c.amountDue ?? null, collected: c.amountCollected ?? null }
}
export function contractEconomics(c: Rec, basis: string) {
  const signedNet = minusNullable(c.signedDesignFee ?? null, c.discounts ?? null, c.refunds ?? null)
  const { collected } = dueCollected(c)
  const revenue = basis === 'recognized' ? (c.recognizedRevenue ?? null) : basis === 'collected' ? collected : signedNet
  const before = minusNullable(revenue, c.directDesignCost ?? null, c.additionalServiceCost ?? null)
  return { signedNet, directCost: c.directDesignCost ?? null, contributionBeforeAcq: before }
}

// ---------- KPI ----------
export interface KpiDef {
  key: string
  label: string
  formula: string
  money?: boolean
  pct?: boolean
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
export interface KpiInput {
  from: string
  to: string
  campaignId: string
  leads: Rec[]
  consultations: Rec[]
  offers: Rec[]
  contracts: Rec[]
  campaigns: Rec[]
  revenueBasis: string
}
const leadDate = (l: Rec) => l.stageHistory?.[0]?.date || (l.createdAt ? String(l.createdAt).slice(0, 10) : '')

/** Fi: tính toàn bộ KPI của một kỳ. */
export function computeKpis(e: KpiInput): KpiValue[] {
  const { from: t, to: n } = e
  const cid = e.campaignId
  const live = (xs: Rec[]) => xs.filter((x) => !x.deletedAt)
  const a = live(e.leads).filter((l) => !cid || l.campaignId === cid)
  const ids = new Set(a.map((l) => l.id))
  const s = a.filter((l) => !l.duplicateOf && inRangeDay(leadDate(l), t, n))
  const dup = a.filter((l) => l.duplicateOf && inRangeDay(leadDate(l), t, n)).length
  const ab = s.filter((l) => isLeadAB(l.score))
  const ok = (id: string) => !cid || ids.has(id)
  const cons = live(e.consultations).filter((c) => ok(c.leadId))
  const sched = cons.filter((c) => inRangeDay(c.scheduledAt, t, n))
  const held = cons.filter((c) => c.status === 'da-dien-ra' && inRangeDay(c.heldAt, t, n))
  const offers = live(e.offers).filter((o) => ok(o.leadId) && o.status !== 'nhap' && inRangeDay(o.sentAt, t, n))
  const cs = live(e.contracts).filter((c) => !cid || ids.has(c.leadId))
  const signed = cs.filter((c) => CONTRACT_SIGNED.includes(c.contractStatus) && inRangeDay(c.contractDate, t, n))
  const fromFunnel = signed.filter((c) => !!c.leadId)
  const noDate = cs.filter((c) => CONTRACT_SIGNED.includes(c.contractStatus) && !c.contractDate).length
  const eco = signed.map((c) => contractEconomics(c, e.revenueBasis))
  let due = 0
  let paid = 0
  let dueMissing = 0
  let paidMissing = 0
  let noSchedule = 0
  for (const c of cs.filter((x) => CONTRACT_SIGNED.includes(x.contractStatus))) {
    const inst: any[] = c.installments ?? []
    if (!inst.length) {
      noSchedule++
      continue
    }
    for (const r of inst) {
      if (r.dueDate && inRangeDay(r.dueDate, t, n)) {
        if (r.amountDue === null || r.amountDue === undefined) dueMissing++
        else due += r.amountDue
      }
      if (r.paidDate && inRangeDay(r.paidDate, t, n)) {
        if (r.amountPaid === null || r.amountPaid === undefined) paidMissing++
        else paid += r.amountPaid
      }
    }
  }
  const costs = live(e.campaigns)
    .filter((c) => !cid || c.id === cid)
    .flatMap((c) => (c.costEntries ?? []) as any[])
    .filter((c) => inRangeDay(c.date, t, n))
  const cost = (type: string) => {
    const m = costs.filter((c) => c.type === type)
    return { v: sumNullable(m.map((c) => c.amount)), n: m.length }
  }
  const mk = cost('marketing')
  const sl = cost('sales')
  const totalCost = sumNullable([mk.v, sl.v])
  const signedNet = sumNullable(eco.map((x) => x.signedNet))
  const direct = sumNullable(eco.map((x) => x.directCost))
  const before = sumNullable(eco.map((x) => x.contributionBeforeAcq))
  const after = minusNullable(before, mk.v, sl.v)
  const missNote = (k: 'signedNet' | 'directCost' | 'contributionBeforeAcq') => {
    const m = eco.filter((x) => x[k] === null).length
    return m ? `${m}/${eco.length} hợp đồng thiếu dữ liệu → chưa đủ dữ liệu.` : ''
  }
  const period = `Kỳ ${t || '…'} → ${n || '…'}`
  const U = (key: string, value: number | null, note = '', numerator?: number | null, denominator?: number | null): KpiValue => ({
    key,
    value,
    note: [period, note].filter(Boolean).join(' · '),
    numerator,
    denominator,
  })
  return [
    U('leads', s.length, dup ? `Đã loại ${dup} lead trùng.` : ''),
    U('leadsAB', ab.length),
    U('abRate', safeDiv(ab.length, s.length), s.length ? '' : 'Chưa có lead trong kỳ — không chia cho 0.', ab.length, s.length),
    U('consultScheduled', sched.length),
    U('consultHeld', held.length),
    U('offersSent', offers.length),
    U('contracts', signed.length, [`${fromFunnel.length} từ phễu lead.`, noDate ? `${noDate} hợp đồng đã ký nhưng thiếu ngày ký — không tính vào kỳ nào.` : ''].filter(Boolean).join(' ')),
    U('signRate', safeDiv(fromFunnel.length, held.length), held.length ? '' : 'Chưa có cuộc tư vấn đã diễn ra — không chia cho 0.', fromFunnel.length, held.length),
    U('signedFee', signed.length ? signedNet : 0, missNote('signedNet')),
    U('feeDue', dueMissing ? null : due, [dueMissing ? `${dueMissing} khoản thiếu số tiền.` : '', noSchedule ? `${noSchedule} hợp đồng chưa có lịch thanh toán — không tính.` : ''].filter(Boolean).join(' ')),
    U('collected', paidMissing ? null : paid, [paidMissing ? `${paidMissing} khoản đã thu nhưng thiếu số tiền.` : '', noSchedule ? `${noSchedule} hợp đồng chưa có lịch thanh toán — không tính.` : ''].filter(Boolean).join(' ')),
    U('marketingCost', mk.v, mk.v === null ? 'Có khoản chi thiếu số tiền.' : `${mk.n} khoản`),
    U('salesCost', sl.v, sl.v === null ? 'Có khoản chi thiếu số tiền.' : `${sl.n} khoản`),
    U(
      'cac',
      safeDiv(totalCost, fromFunnel.length),
      fromFunnel.length ? `Mẫu số: ${fromFunnel.length} hợp đồng từ phễu (không tính ${signed.length - fromFunnel.length} hợp đồng ngoài phễu).` : 'Chưa có hợp đồng từ phễu trong kỳ — không chia cho 0.',
      totalCost,
      fromFunnel.length,
    ),
    U('directCost', signed.length ? direct : 0, missNote('directCost')),
    U('contribBefore', signed.length ? before : 0, missNote('contributionBeforeAcq')),
    U('contribAfter', signed.length ? after : minusNullable(0, mk.v, sl.v), ''),
  ]
}

/** Tổng chi phí (null nếu có khoản thiếu số tiền) của một kênh trong sổ chi phí chiến dịch. */
export const channelCost = (entries: { channelId: string; amount: number | null }[], channelId: string) => sumNullable(entries.filter((c) => c.channelId === channelId).map((c) => c.amount))

export function kpiMarkdown(title: string, period: string, vals: KpiValue[], fmt: (d: KpiDef, v: number | null) => string): string {
  const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>')
  const rows = KPI_DEFS.map((d) => {
    const v = vals.find((x) => x.key === d.key)!
    const ratio = v.denominator !== undefined && v.denominator !== null ? `${v.numerator ?? ''}/${v.denominator}` : ''
    return `| ${esc(d.label)} | ${fmt(d, v.value)} | ${ratio} | ${esc(d.formula)} | ${esc(v.note)} |`
  })
  return [`# ${title}`, '', `_${period}_ · 10X Tony Business Growth OS`, '', '## 1. KPI kỳ đo', '', '| Chỉ số | Giá trị | Tử/mẫu | Công thức | Ghi chú |', '| --- | --- | --- | --- | --- |', ...rows, ''].join('\n')
}
