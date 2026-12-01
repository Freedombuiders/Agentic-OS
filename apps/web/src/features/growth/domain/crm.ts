// Pipeline CRM: giai đoạn lead, điểm lead WHO 10X, trùng lặp, phễu, buổi tư vấn 30 phút, việc hôm nay.
// Port từ plugin: gt/Jt/bf, ar/Nf/vx, dC/Bf, id, Sa, Ta/po/go/wd/bC/Ff.
import type { GrowthRecord } from '@aios/shared'
import { addDays, norm, normPhone, today, uid } from '../lib/format'
import type { BatchOp } from '../growth-api'

export const LEAD_STAGES = ['tiep-can', 'dang-ky', 'sang-loc', 'lead-phu-hop', 'tu-van', 'de-xuat', 'ky-hop-dong', 'thu-phi'] as const
export type LeadStage = (typeof LEAD_STAGES)[number]

export const STAGE_LABEL: Record<string, string> = {
  'tiep-can': '1. Tiếp cận',
  'dang-ky': '2. Đăng ký',
  'sang-loc': '3. Sàng lọc',
  'lead-phu-hop': '4. Lead phù hợp',
  'tu-van': '5. Tư vấn',
  'de-xuat': '6. Đề xuất',
  'ky-hop-dong': '7. Ký hợp đồng tư vấn',
  'thu-phi': '8. Thu phí tư vấn',
}
export const STAGE_DESC: Record<string, string> = {
  'tiep-can': 'Khách đã thấy/tương tác với nội dung hoặc kênh.',
  'dang-ky': 'Khách để lại thông tin liên hệ hoặc bình luận từ khoá CTA.',
  'sang-loc': 'Đã liên hệ lại và hỏi đủ 5 tiêu chí chấm điểm.',
  'lead-phu-hop': 'Điểm lead WHO 10X đạt hạng A hoặc B (đã xác minh điều kiện bắt buộc).',
  'tu-van': 'Cuộc tư vấn 30 phút đã diễn ra.',
  'de-xuat': 'Đã gửi đề xuất dịch vụ tư vấn.',
  'ky-hop-dong': 'Hợp đồng tư vấn đã ký, có ngày ký.',
  'thu-phi': 'Đã thu ít nhất một khoản phí tư vấn (có ngày thực thu).',
}
export const stageIndex = (s: string) => LEAD_STAGES.indexOf(s as LeadStage)
/** Chuyển từ giai đoạn from về trước to? (kC) */
export const isBackward = (from: string, to: string) => stageIndex(to) < stageIndex(from)

export const CONSULT_STATUS: Record<string, string> = { 'da-hen': 'Đã hẹn', 'da-dien-ra': 'Đã diễn ra', 'vang-mat': 'Vắng mặt', huy: 'Huỷ' }
export const OFFER_STATUS: Record<string, string> = { nhap: 'Nháp', 'da-gui': 'Đã gửi', 'chap-nhan': 'Chấp nhận', 'tu-choi': 'Từ chối' }

// ---------- điểm lead ----------

export const LEAD_CRITERIA = ['land', 'timeline', 'budget', 'decision', 'functional-problem'] as const
export const REQUIRED_CRITERIA = ['land', 'decision']
export const CRITERION_LABEL: Record<string, string> = {
  land: 'Nền tảng doanh nghiệp',
  timeline: 'Thời điểm triển khai',
  budget: 'Ngân sách',
  decision: 'Quyền quyết định',
  'functional-problem': 'Vấn đề vận hành',
}
export const CRITERION_SCALE: Record<string, string[]> = {
  land: ['0 = chưa có quy trình, dữ liệu / chưa rõ', '1 = có quy trình nhưng còn rời rạc (chưa ghi lại, mỗi người một kiểu)', '2 = đã có quy trình, dữ liệu rõ ràng'],
  timeline: ['0 = trên 12 tháng hoặc chưa định', '1 = 6–12 tháng', '2 = dưới 6 tháng'],
  budget: ['0 = chưa có / chưa nói được', '1 = có khoảng ngân sách nhưng chưa chắc', '2 = ngân sách rõ, phù hợp quy mô'],
  decision: ['0 = không tham gia quyết định', '1 = ảnh hưởng / đồng quyết định nhưng vắng người chính', '2 = người quyết định hoặc có mặt đủ người quyết định'],
  'functional-problem': ['0 = chỉ cần mua một công cụ', '1 = có băn khoăn vận hành chung chung', '2 = nêu rõ điểm nghẽn vận hành / tăng trưởng cần giải'],
}

export interface LeadCriterion {
  score: number | null
  verified: boolean
  note: string
}
export interface LeadScore {
  id: string
  version: number
  scoredAt: string
  scoredBy: string
  criteria: Record<string, LeadCriterion>
}
export const emptyCriteria = (): Record<string, LeadCriterion> => Object.fromEntries(LEAD_CRITERIA.map((k) => [k, { score: null, verified: false, note: '' }]))

export const gradeOf = (n: number) => (n >= 8 ? 'A' : n >= 5 ? 'B' : n >= 3 ? 'C' : 'D')

export interface LeadGrade {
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

/** Hạng lead (ar). Thiếu tiêu chí thì không có tổng; hạng A cần xác minh land + decision. */
export function leadGrade(s: LeadScore | null | undefined): LeadGrade {
  if (!s) return { total: null, minPossible: 0, maxPossible: 10, known: 0, missing: LEAD_CRITERIA.map((k) => CRITERION_LABEL[k]!), grade: null, confirmed: false, label: 'Chưa chấm', reasons: ['Chưa chấm điểm lead.'] }
  let t = 0
  let known = 0
  const missing: string[] = []
  for (const k of LEAD_CRITERIA) {
    const c = s.criteria?.[k]?.score ?? null
    if (c === null) missing.push(CRITERION_LABEL[k]!)
    else {
      t += c
      known++
    }
  }
  const max = t + missing.length * 2
  if (missing.length) {
    const lo = gradeOf(t)
    const hi = gradeOf(max)
    return { total: null, minPossible: t, maxPossible: max, known, missing, grade: null, confirmed: false, label: lo === hi ? `${lo} (tạm — thiếu dữ liệu)` : `Thiếu dữ liệu (${hi}–${lo})`, reasons: [`Thiếu dữ liệu: ${missing.join(', ')}.`] }
  }
  const g = gradeOf(t)
  let confirmed = true
  const reasons: string[] = []
  if (g === 'A') {
    const un = REQUIRED_CRITERIA.filter((k) => !s.criteria[k]?.verified)
    if (un.length) {
      confirmed = false
      reasons.push(`Chưa xác minh: ${un.map((k) => CRITERION_LABEL[k]).join(', ')} — chưa công nhận hạng A.`)
    }
  }
  return { total: t, minPossible: t, maxPossible: t, known, missing, grade: g, confirmed, label: confirmed ? g : `${g} (chưa xác minh)`, reasons }
}
/** Lead phù hợp: hạng A/B đã xác nhận (nd). */
export const isFitLead = (s: LeadScore | null | undefined) => {
  const g = leadGrade(s)
  return g.confirmed && (g.grade === 'A' || g.grade === 'B')
}

/** Phiên bản điểm mới dựa trên điểm hiện có (vd). */
export function nextScore(cur: LeadScore | null | undefined, by: string): LeadScore {
  return { id: uid('ls'), version: (cur?.version ?? 0) + 1, scoredAt: new Date().toISOString(), scoredBy: by, criteria: cur ? structuredClone(cur.criteria) : emptyCriteria() }
}

// ---------- trùng lặp ----------

export function dupKeys(l: { phone?: string; email?: string; name?: string; area?: string }): string[] {
  const t: string[] = []
  const p = normPhone(l.phone ?? '')
  if (p.length >= 9) t.push(`p:${p}`)
  if ((l.email ?? '').trim()) t.push(`e:${(l.email ?? '').trim().toLowerCase()}`)
  if (!t.length && (l.name ?? '').trim() && (l.area ?? '').trim()) t.push(`n:${norm(l.name!)}|${norm(l.area!)}`)
  return t
}
/** Lead cũ nhất trùng với lead này (Bf). */
export function findDuplicate(l: { id?: string; phone?: string; email?: string; name?: string; area?: string }, all: GrowthRecord[]): GrowthRecord | null {
  const keys = new Set(dupKeys(l))
  if (!keys.size) return null
  return (
    all
      .filter((x) => x.id !== l.id && !x.duplicateOf && !x.deletedAt)
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
      .find((x) => dupKeys(x as never).some((k) => keys.has(k))) ?? null
  )
}

// ---------- phễu ----------

/** Ngày vào phễu của lead (cc). */
export const leadDate = (l: GrowthRecord) => l.stageHistory?.[0]?.date || String(l.createdAt ?? '').slice(0, 10)

/** Số lead đã đi qua mỗi giai đoạn, không tính lead trùng (id). */
export function funnelCounts(leads: GrowthRecord[]) {
  const ok = leads.filter((l) => !l.deletedAt && !l.duplicateOf)
  return LEAD_STAGES.map((stage, i) => ({
    stage,
    count: ok.filter((l) => {
      const set = new Set<string>((l.stageHistory ?? []).map((s: { to: string }) => s.to))
      set.add(l.stage)
      return LEAD_STAGES.slice(i).some((s) => set.has(s))
    }).length,
  }))
}
/** Tỷ lệ chuyển giữa hai giai đoạn liền kề. */
export function funnelRates(counts: { stage: string; count: number }[]) {
  return counts.map((c, i) => ({ ...c, prev: i ? counts[i - 1]!.count : null, rate: i && counts[i - 1]!.count ? c.count / counts[i - 1]!.count : null }))
}

// ---------- tạo / đổi giai đoạn (trả về thao tác để gọi batch) ----------

export interface StageChange {
  date: string
  condition: string
  note: string
  evidence: string
}

/** Lead sau khi chuyển giai đoạn (po). */
export function withStage(lead: GrowthRecord, to: string, ch: StageChange, by: string): GrowthRecord {
  if (lead.stage === to) return lead
  return {
    ...lead,
    stage: to,
    stageHistory: [...(lead.stageHistory ?? []), { id: uid('st'), from: lead.stage, to, date: ch.date, by, condition: ch.condition, note: ch.note, evidence: ch.evidence }],
  } as GrowthRecord
}

export function newLeadData(d: { name: string; phone?: string; email?: string; area?: string } & Record<string, unknown>, dup: GrowthRecord | null, by: string, stage = 'dang-ky') {
  return {
    ...d,
    stage,
    duplicateOf: dup?.id ?? '',
    stageHistory: [{ id: uid('st'), from: '', to: stage, date: today(), by, condition: '', note: dup ? `Trùng với ${dup.id}` : '', evidence: '' }],
  }
}

// ---------- buổi tư vấn 30 phút (Sa) ----------

export interface ConsultPart {
  id: string
  title: string
  minutes: number
  main: string
  probes: string[]
  checks?: string[]
}
export const CONSULT_PARTS: ConsultPart[] = [
  { id: 'c1', title: '0–3 phút · Xác định mục tiêu', minutes: 3, main: 'Hôm nay anh/chị muốn ra về với điều gì rõ ràng nhất về doanh nghiệp?', probes: ['Nếu cuộc trao đổi này thành công, anh/chị sẽ biết thêm điều gì?', 'Ai trong ban lãnh đạo cần nghe kết quả này?'], checks: ['Đã thống nhất mục tiêu cuộc tư vấn'] },
  {
    id: 'c2',
    title: '3–8 phút · Xác minh điều kiện xuất phát',
    minutes: 5,
    main: 'Cho em xác nhận lại hiện trạng doanh nghiệp, thời điểm, ngân sách và ai quyết định.',
    probes: ['Doanh thu, số nhân sự, kênh bán chính?', 'Quy trình, dữ liệu đã rõ chưa?', 'Dự kiến bắt đầu triển khai khi nào?', 'Khoảng ngân sách đầu tư?', 'Ai sẽ ký quyết định cuối cùng?'],
    checks: ['Đã xác minh hiện trạng doanh nghiệp', 'Đã xác minh thời điểm triển khai', 'Đã xác minh ngân sách', 'Đã xác minh quyền quyết định'],
  },
  {
    id: 'c3',
    title: '8–15 phút · Khám phá cách vận hành',
    minutes: 7,
    main: 'Một ngày bình thường của doanh nghiệp diễn ra thế nào?',
    probes: ['Việc gì cũng phải chờ ai duyệt?', 'Khách hàng đi từ lúc biết tới lúc mua ra sao?', 'Mùa cao điểm thì đội xoay xở ra sao?', 'Số liệu đang nằm ở đâu: Excel, Zalo, sổ sách?'],
    checks: ['Đã có bức tranh vận hành các bộ phận'],
  },
  {
    id: 'c4',
    title: '15–21 phút · Chẩn đoán điểm nghẽn',
    minutes: 6,
    main: 'Trong các công cụ đã thử, điều gì làm anh/chị thấy chưa hợp với công ty mình?',
    probes: ['Khâu nào hay bị tắc nhất?', 'Điều gì lo nhất nếu triển khai xong mới phát hiện?', 'Đã có sơ đồ quy trình nào chưa?'],
    checks: ['Đã chỉ ra ít nhất một điểm nghẽn cụ thể'],
  },
  {
    id: 'c5',
    title: '21–26 phút · Làm rõ tiêu chí quyết định',
    minutes: 5,
    main: 'Anh/chị sẽ dựa vào những tiêu chí nào để chọn đơn vị tư vấn?',
    probes: ['Điều gì là bắt buộc phải có?', 'Đang cân nhắc thêm đơn vị nào?', 'Điều gì khiến anh/chị chưa quyết?'],
    checks: ['Đã ghi tiêu chí quyết định'],
  },
  {
    id: 'c6',
    title: '26–30 phút · Thống nhất bước tiếp theo',
    minutes: 4,
    main: 'Bước tiếp theo phù hợp nhất với doanh nghiệp là gì?',
    probes: ['Có cần buổi gặp đủ thành viên quyết định không?', 'Khi nào gửi đề xuất là phù hợp?'],
    checks: ['Đã thống nhất bước tiếp theo và thời hạn'],
  },
]

export const emptyParts = () => CONSULT_PARTS.map((p) => ({ partId: p.id, notes: '', verified: Object.fromEntries((p.checks ?? []).map((a) => [a, false])), probesAsked: [] as string[] }))

export function newConsultationData(lead: GrowthRecord | undefined, leadId: string, scheduledAt: string, consultant: string) {
  return { leadId, customerId: lead?.customerId ?? '', scheduledAt, consultant, parts: emptyParts() }
}

/** Xuất phiếu chẩn đoán dạng Markdown (wC). */
export function consultationMarkdown(c: GrowthRecord, lead: GrowthRecord | undefined): string {
  const out = [`# Phiếu chẩn đoán tư vấn — ${c.id}`, '', `- Lead: ${lead ? `${lead.name} (${lead.id})` : '—'}`, `- Ngày diễn ra: ${c.heldAt || 'chưa diễn ra'}`, `- Người tư vấn: ${c.consultant || '—'}`, '']
  for (const p of CONSULT_PARTS) {
    const a = (c.parts ?? []).find((s: { partId: string }) => s.partId === p.id)
    out.push(`## ${p.title}`, '', a?.notes?.trim() || '_Chưa ghi chú._', '')
    const v = Object.entries((a?.verified ?? {}) as Record<string, boolean>)
    if (v.length) out.push(...v.map(([k, ok]) => `- [${ok ? 'x' : ' '}] ${k}`), '')
  }
  out.push('## Chẩn đoán', '', c.diagnosis || '_Chưa ghi._', '', '## Bước tiếp theo', '', c.nextStep || '_Chưa thống nhất._', '')
  return out.join('\n')
}

/** Đề xuất xuất Markdown (theo OFFER_FIELDS). */
export function offerMarkdown(o: GrowthRecord, fields: { key: string; label: string; type: string }[], demo: boolean, fmtMoney: (v: number | null) => string): string {
  return [
    `# Đề xuất dịch vụ tư vấn tăng trưởng — ${o.id}`,
    demo ? '\n> [!warning] CASE GIẢ LẬP – DỮ LIỆU MINH HỌA\n' : '',
    ...fields.map((f) => `## ${f.label}\n\n${f.type === 'money' ? fmtMoney(o[f.key] ?? null) : String(o[f.key] || '_Chưa nhập._')}\n`),
  ].join('\n')
}

// ---------- khách chấp nhận → khách hàng + hợp đồng (Ff) ----------

/**
 * Thao tác batch ghi nhận hợp đồng tư vấn từ lead: tạo khách (nếu lead chưa có), tạo hợp đồng nối leadId/customerId,
 * đánh dấu đề xuất chấp nhận, chuyển lead sang "ký hợp đồng" (nếu chưa tới). Dùng "$ref:" để nối mã vừa tạo.
 */
export function acceptOps(
  lead: GrowthRecord,
  opt: { contractDate: string; signedDesignFee: number | null; offer?: GrowthRecord; by: string; research?: GrowthRecord },
): BatchOp[] {
  const ops: BatchOp[] = []
  // Lead đến từ hồ sơ Bước 0 (nv/Ac trong plugin): dùng lại khách đã chuyển từ hồ sơ nếu có.
  const r = opt.research && !opt.research.deletedAt ? opt.research : undefined
  const existing = lead.customerId || r?.convertedCustomerId || ''
  const cus = existing || '$ref:cus'
  if (!existing)
    ops.push({
      op: 'create',
      kind: 'customer',
      ref: 'cus',
      data: {
        fullName: lead.name,
        phone: lead.phone,
        residenceArea: lead.area,
        acquisitionSource: 'Phễu WHO 10X',
        sourceLeadId: lead.id,
        sourceResearchId: lead.sourceResearchId ?? '',
        initialContactDate: lead.stageHistory?.[0]?.date ?? '',
        contractStatus: 'da-ky',
        assignedStaff: opt.by,
      },
    })
  ops.push({ op: 'create', kind: 'contract', ref: 'con', data: { customerId: cus, leadId: lead.id, contractDate: opt.contractDate, signedDesignFee: opt.signedDesignFee, contractStatus: 'da-ky' } })
  if (opt.offer) ops.push({ op: 'save', kind: 'offer', record: { ...opt.offer, status: 'chap-nhan', decidedAt: opt.contractDate, customerId: cus } as GrowthRecord })
  let l = { ...lead, customerId: cus } as GrowthRecord
  if (stageIndex(lead.stage) < stageIndex('ky-hop-dong')) l = withStage(l, 'ky-hop-dong', { date: opt.contractDate, condition: 'Hợp đồng tư vấn đã ký', note: '$ref:con', evidence: '$ref:con' }, opt.by)
  ops.push({ op: 'save', kind: 'lead', record: l })
  if (r) {
    // Như plugin: hồ sơ Bước 0 chuyển "Đã chuyển đổi"; đến từ form quảng cáo thì chặng đơn = "Đã chốt".
    const fromForm = r.entrySource === 'quang-cao-form' || (Array.isArray(r.formSubmissions) && r.formSubmissions.length > 0)
    ops.push({
      op: 'save',
      kind: 'researchProfile',
      record: {
        ...r,
        status: 'da-chuyen-doi',
        intakeStatus: fromForm ? 'da-chot' : r.intakeStatus,
        convertedCustomerId: r.convertedCustomerId || cus,
        convertedLeadId: r.convertedLeadId || lead.id,
      } as GrowthRecord,
    })
  }
  return ops
}

// ---------- cần làm hôm nay ----------

export type DueTone = 'late' | 'today' | 'soon'
export interface TodoItem {
  id: string
  kind: 'research' | 'consultation' | 'offer' | 'installment'
  title: string
  detail: string
  date: string
  tone: DueTone
  /** Tab + id để mở. */
  open: { tab: 'market-research' | 'crm' | 'khach-hang'; params: Record<string, string> }
}

const toneOf = (d: string, now: string): DueTone | null => (d < now ? 'late' : d === now ? 'today' : null)

/** Việc cần làm: hẹn liên hệ Bước 0, lịch tư vấn, đề xuất chờ quyết định ≥ 3 ngày, đợt thu tới hạn/quá hạn. */
export function buildTodos(
  db: { research: GrowthRecord[]; consultations: GrowthRecord[]; offers: GrowthRecord[]; contracts: GrowthRecord[]; leads: GrowthRecord[]; customers: GrowthRecord[] },
  now = today(),
): TodoItem[] {
  const out: TodoItem[] = []
  const lead = (id: string) => db.leads.find((l) => l.id === id)
  for (const r of db.research) {
    if (r.deletedAt || r.status === 'loai' || r.status === 'da-chuyen-doi' || !r.nextContactDate) continue
    const tone = toneOf(String(r.nextContactDate), now)
    if (tone) out.push({ id: r.id, kind: 'research', title: r.anonymousName || r.displayName || r.id, detail: 'Hẹn liên hệ (hồ sơ Bước 0)', date: r.nextContactDate, tone, open: { tab: 'market-research', params: { id: r.id } } })
  }
  for (const c of db.consultations) {
    if (c.deletedAt || c.status !== 'da-hen' || !c.scheduledAt) continue
    const d = String(c.scheduledAt).slice(0, 10)
    const tone = toneOf(d, now)
    if (tone) out.push({ id: c.id, kind: 'consultation', title: lead(c.leadId)?.name ?? c.id, detail: `Lịch tư vấn ${String(c.scheduledAt).slice(11, 16)}`.trim(), date: d, tone, open: { tab: 'crm', params: { sub: 'tu-van', id: c.id } } })
  }
  for (const o of db.offers) {
    if (o.deletedAt || o.status !== 'da-gui' || !o.sentAt) continue
    if (addDays(String(o.sentAt).slice(0, 10), 3) <= now) out.push({ id: o.id, kind: 'offer', title: lead(o.leadId)?.name ?? o.id, detail: `Đề xuất gửi ${o.sentAt} chưa có phản hồi — theo dõi`, date: addDays(String(o.sentAt).slice(0, 10), 3), tone: addDays(String(o.sentAt).slice(0, 10), 3) < now ? 'late' : 'today', open: { tab: 'crm', params: { sub: 'de-xuat', id: o.id } } })
  }
  for (const c of db.contracts) {
    if (c.deletedAt || !['da-ky', 'dang-thuc-hien'].includes(c.contractStatus)) continue
    for (const i of (c.installments ?? []) as { label: string; dueDate: string; paidDate: string; amountDue: number | null }[]) {
      if (i.paidDate || !i.dueDate) continue
      const tone = toneOf(i.dueDate, now)
      if (tone) out.push({ id: `${c.id}:${i.label}`, kind: 'installment', title: db.customers.find((x) => x.id === c.customerId)?.fullName || c.customerId || c.id, detail: `${i.label} đến hạn thu (${c.id})`, date: i.dueDate, tone, open: { tab: 'khach-hang', params: { sub: 'hop-dong', contract: c.id } } })
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}
