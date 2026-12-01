// Logic thuần cho B4 · Đặc điểm chung (+ giả thuyết WHO 10X). Port từ plugin: rv, Hi, ur, av, Tf, or, ho, ys, hc, dc, mC.
import type { GrowthRecord } from '@aios/shared'

export const FEATURE_CATEGORIES: Record<string, string> = {
  'hoan-canh': 'Hoàn cảnh',
  'du-an': 'Dự án',
  'su-kien-kich-hoat': 'Sự kiện kích hoạt',
  'noi-dau': 'Nỗi đau',
  'hanh-vi-tim-kiem': 'Hành vi tìm kiếm',
  'dieu-kien-quyet-dinh': 'Điều kiện quyết định',
}
export const FEATURE_DATA_TYPES: Record<string, string> = { boolean: 'Có / Không / Chưa rõ', category: 'Danh mục', number: 'Số' }
export const FEATURE_DATA_TYPES_SHORT: Record<string, string> = { boolean: 'Có/Không', category: 'Danh mục', number: 'Số' }
/** Vòng đổi ô Có/Không trong ma trận: trống → Có → Không → ? → trống. */
export const BOOL_CYCLE: (string | null)[] = [null, 'co', 'khong', 'chua-ro']
export const BOOL_LABEL: Record<string, string> = { co: 'Có', khong: 'Không', 'chua-ro': '?' }

export const ASSESS_KEYS: [string, string][] = [
  ['stability', 'Tính ổn định'],
  ['observableBeforeSale', 'Khả năng nhận diện trước bán'],
  ['fitCapability', 'Phù hợp năng lực Tony Hoang'],
  ['marketingUsability', 'Dùng được cho Marketing'],
  ['confidence', 'Mức tin cậy'],
]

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
export const WHO_STATUS_KEYS = Object.keys(WHO_STATUS)
export const WHO_PRIORITY: Record<string, string> = { '': 'Chưa xếp ưu tiên', 'uu-tien': 'WHO ưu tiên', 'du-phong': 'WHO dự phòng' }
export const EXP_RESULT: Record<string, string> = { 'chua-co': 'Chưa có', 'ung-ho': 'Ủng hộ giả thuyết', 'bac-bo': 'Bác bỏ giả thuyết', 'chua-ket-luan': 'Chưa kết luận' }
export const EXP_RESULT_SHORT: Record<string, string> = { 'chua-co': 'chưa có kết quả', 'ung-ho': 'ỦNG HỘ', 'bac-bo': 'BÁC BỎ', 'chua-ket-luan': 'chưa kết luận' }
export const EXP_DECISION: Record<string, string> = { 'tiep-tuc': 'Tiếp tục', 'toi-uu': 'Tối ưu', 'thay-doi': 'Thay đổi', dung: 'Dừng' }

export const WHO_FIELDS: { key: string; label: string; required: boolean }[] = [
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
export const WHO_WIDE = ['whoIs', 'context', 'top20Evidence', 'interviewEvidence', 'unverifiedAssumptions', 'validationCriteria', 'testMessage']

export const WHO_DEMO_EXAMPLES = [
  { code: 'WHO 10X–01', name: 'Chủ doanh nghiệp ôm hết việc', whoIs: 'Chủ doanh nghiệp SME việc gì cũng tự làm, muốn dùng AI để đội tự chạy mà không cần chủ.' },
  { code: 'WHO 10X–02', name: 'Doanh nghiệp nhiều chi nhánh', whoIs: 'Doanh nghiệp vừa có nhiều chi nhánh, muốn một hệ thống chung mà mỗi chi nhánh vẫn chủ động.' },
  { code: 'WHO 10X–03', name: 'Chủ bận rộn, ngợp công cụ', whoIs: 'Chủ doanh nghiệp bận rộn, đã thử nhiều công cụ AI nhưng chưa biết chọn lộ trình phù hợp.' },
]

type Rec = GrowthRecord

export interface Observation {
  id: string
  customerId: string
  featureId: string
  value: string | number | null
  evidenceIds: string[]
  note: string
  createdAt: string
  updatedAt: string
  origin: string
}
export interface Assessment {
  rankingRunId: string
  stability: number | null
  observableBeforeSale: number | null
  fitCapability: number | null
  marketingUsability: number | null
  confidence: number | null
  selected: boolean
  note: string
  updatedAt: string
}

const nowIso = () => new Date().toISOString()
const rid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 10)}`

/** rv: khách có đặc điểm? true/false/null (chưa rõ). */
export function observationPositive(f: Rec, o: { value?: unknown } | undefined): boolean | null {
  if (!o || o.value === null || o.value === undefined || o.value === '') return null
  if (f.dataType === 'boolean') return o.value === 'co' ? true : o.value === 'khong' ? false : null
  if (f.dataType === 'category') return f.positiveValue ? String(o.value) === f.positiveValue : null
  const n = typeof o.value === 'number' ? o.value : Number(String(o.value).replace(',', '.'))
  if (!Number.isFinite(n) || f.numberThreshold === null || f.numberThreshold === undefined || !f.numberOp) return null
  return f.numberOp === '>=' ? n >= f.numberThreshold : n <= f.numberThreshold
}

/** Hi: tách nhóm Top / còn lại từ kết quả xếp hạng (bỏ dòng chưa có điểm). */
export function splitTopRest(results: { customerId: string; totalScore: number | null; inTop: boolean }[]) {
  const t = results.filter((r) => r.totalScore !== null && r.totalScore !== undefined)
  return { top: t.filter((r) => r.inTop).map((r) => r.customerId), rest: t.filter((r) => !r.inTop).map((r) => r.customerId) }
}

/** Dt: lượt xếp hạng đang dùng = meta.activeRankingRunId (nếu đã chốt), không thì lượt chốt mới nhất. */
export function activeRankingRun(runs: Rec[], activeId?: string): Rec | undefined {
  const done = runs.filter((r) => r.status === 'da-chot')
  return done.find((r) => r.id === activeId) ?? [...done].sort((a, b) => String(b.finalizedAt).localeCompare(String(a.finalizedAt)))[0]
}

export interface FeatureStats {
  featureId: string
  topSize: number
  restSize: number
  topHas: number
  topKnown: number
  restHas: number
  restKnown: number
  topRate: number | null
  restRate: number | null
  difference: number | null
  lift: number | null
  topCoverage: number | null
  restCoverage: number | null
  topMean: number | null
  restMean: number | null
  warnings: string[]
}

/** ur: tính TopRate/RestRate/Chênh lệch/Lift + cảnh báo mẫu nhỏ. */
export function featureStats(f: Rec, top: string[], rest: string[], threshold: number): FeatureStats {
  const obs = new Map<string, Observation>((f.observations ?? []).map((o: Observation) => [o.customerId, o]))
  const calc = (ids: string[]) => {
    let has = 0
    let known = 0
    const vals: number[] = []
    for (const id of ids) {
      const o = obs.get(id)
      const p = observationPositive(f, o)
      if (p !== null) {
        known++
        if (p) has++
      }
      if (f.dataType === 'number' && o && o.value !== null && o.value !== '') {
        const n = Number(String(o.value).replace(',', '.'))
        if (Number.isFinite(n)) vals.push(n)
      }
    }
    return { has, known, mean: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null }
  }
  const T = calc(top)
  const R = calc(rest)
  const topRate = T.known ? T.has / T.known : null
  const restRate = R.known ? R.has / R.known : null
  const w: string[] = []
  if (!top.length) w.push('Chưa có nhóm Top — cần một lượt xếp hạng đã chốt ở Bước 3.')
  if (T.known < threshold) w.push(`Nhóm Top chỉ có ${T.known} khách có dữ liệu (dưới ${threshold}) — mẫu quá nhỏ.`)
  if (R.known < threshold) w.push(`Nhóm còn lại chỉ có ${R.known} khách có dữ liệu (dưới ${threshold}) — mẫu quá nhỏ.`)
  if (f.dataType === 'category' && !f.positiveValue) w.push("Chưa chọn giá trị được coi là 'có đặc điểm'.")
  if (f.dataType === 'number' && (f.numberThreshold === null || f.numberThreshold === undefined || !f.numberOp)) w.push('Chưa đặt ngưỡng cho đặc điểm dạng số.')
  let lift: number | null = null
  if (topRate !== null && restRate !== null) {
    if (restRate > 0) lift = topRate / restRate
    else w.push('Nhóm còn lại 0% có đặc điểm — Lift không xác định (không chia cho 0).')
  }
  return {
    featureId: f.id,
    topSize: top.length,
    restSize: rest.length,
    topHas: T.has,
    topKnown: T.known,
    restHas: R.has,
    restKnown: R.known,
    topRate,
    restRate,
    difference: topRate !== null && restRate !== null ? topRate - restRate : null,
    lift,
    topCoverage: top.length ? T.known / top.length : null,
    restCoverage: rest.length ? R.known / rest.length : null,
    topMean: T.mean,
    restMean: R.mean,
    warnings: w,
  }
}

/** av: điểm gợi ý sắp xếp = chênh lệch × độ phủ nhóm Top; null khi mẫu chưa đủ. */
export function suggestScore(s: FeatureStats, threshold: number): number | null {
  return s.difference === null || s.topKnown < threshold || s.restKnown < threshold ? null : s.difference * Math.min(1, s.topCoverage ?? 0)
}

/** $C: tỉ lệ có đặc điểm trong hồ sơ Market Research (chỉ tham khảo). */
export function marketRate(profiles: Rec[], featureId: string) {
  let has = 0
  let known = 0
  for (const r of profiles) {
    const a = r.featureObs?.[featureId]
    if (a === 'co') {
      has++
      known++
    } else if (a === 'khong') known++
  }
  return { has, known, rate: known ? has / known : null }
}

/** Tf: những thiếu sót của một đặc điểm. */
export function featureIssues(e: Rec): string[] {
  const t: string[] = []
  if (!String(e.name ?? '').trim()) t.push('Đặc điểm cần tên.')
  if (!String(e.identificationRule ?? '').trim()) t.push('Cần quy tắc nhận diện (làm sao biết khách có đặc điểm này).')
  const pv: string[] = e.possibleValues ?? []
  if (e.dataType === 'category' && !pv.length) t.push('Kiểu danh mục cần danh sách giá trị.')
  if (e.dataType === 'category' && e.positiveValue && !pv.includes(e.positiveValue)) t.push("Giá trị 'có đặc điểm' phải nằm trong danh sách.")
  if (e.dataType === 'number' && (e.numberThreshold === null || e.numberThreshold === undefined || !e.numberOp)) t.push('Kiểu số cần ngưỡng và phép so sánh.')
  return t
}

export function assessmentOf(f: Rec, runId: string): Assessment {
  return (
    (f.assessments ?? []).find((a: Assessment) => a.rankingRunId === runId) ?? {
      rankingRunId: runId,
      stability: null,
      observableBeforeSale: null,
      fitCapability: null,
      marketingUsability: null,
      confidence: null,
      selected: false,
      note: '',
      updatedAt: '',
    }
  )
}
/** ys: trả patch {assessments} sau khi sửa đánh giá của một lượt xếp hạng. */
export function withAssessment(f: Rec, runId: string, patch: Partial<Assessment>) {
  const a = { ...assessmentOf(f, runId), ...patch, rankingRunId: runId, updatedAt: nowIso() }
  return { assessments: [...(f.assessments ?? []).filter((x: Assessment) => x.rankingRunId !== runId), a] }
}
/** ho: trả patch {observations} sau khi ghi một quan sát. */
export function withObservation(f: Rec, customerId: string, value: Observation['value'], evidenceIds?: string[], note?: string) {
  const list: Observation[] = f.observations ?? []
  const cur = list.find((o) => o.customerId === customerId)
  const t = nowIso()
  const next: Observation = cur
    ? { ...cur, value, evidenceIds: evidenceIds ?? cur.evidenceIds, note: note ?? cur.note, updatedAt: t }
    : { id: rid('obs'), customerId, featureId: f.id, value, evidenceIds: evidenceIds ?? [], note: note ?? '', createdAt: t, updatedAt: t, origin: 'user' }
  return { observations: [...list.filter((o) => o.customerId !== customerId), next] }
}

export const hasObservation = (o: Observation) => o.value !== null && o.value !== '' && o.value !== 'chua-ro'

/** hc: nhãn các mục bắt buộc còn trống của thẻ WHO. */
export function whyMissing(w: Rec): string[] {
  return WHO_FIELDS.filter((f) => f.required && !String(w[f.key] ?? '').trim()).map((f) => f.label)
}

/** dc: có đủ điều kiện chuyển trạng thái không. */
export function whoCanTransition(w: Rec, to: string, experiments: Rec[]): { ok: boolean; reasons: string[] } {
  const r: string[] = []
  const ex = experiments.filter((e) => e.whoId === w.id)
  if (to === 'san-sang-thu-nghiem' || to === 'dang-thu-nghiem') {
    const m = whyMissing(w)
    if (m.length) r.push(`Còn thiếu: ${m.join(', ')}.`)
    if (!(w.linkedEvidenceIds ?? []).length) r.push('Chưa liên kết bằng chứng nào.')
  }
  if (to === 'dang-thu-nghiem' && !ex.length) r.push('Chưa có thử nghiệm kiểm chứng nào gắn với giả thuyết.')
  if (to === 'co-tin-hieu-tich-cuc' && !ex.some((e) => e.result === 'ung-ho' || e.result === 'chua-ket-luan')) r.push('Cần ít nhất một thử nghiệm đã có kết quả.')
  if (to === 'da-kiem-chung' && !ex.filter((e) => e.result === 'ung-ho' && String(e.resultEvidence ?? '').trim()).length)
    r.push("Cần ít nhất một thử nghiệm kết quả 'Ủng hộ' có ghi bằng chứng (lead, tư vấn, hợp đồng, đóng góp kinh tế thực tế).")
  if (to === 'bi-bac-bo' && !ex.some((e) => e.result === 'bac-bo')) r.push("Nên có thử nghiệm kết quả 'Bác bỏ' — hoặc ghi rõ lý do bác bỏ.")
  return { ok: r.length === 0, reasons: r }
}

/** If: patch chuyển trạng thái (ném lỗi nếu vi phạm quy tắc). */
export function whoTransitionPatch(w: Rec, to: string, note: string, experiments: Rec[], by: string, force = false) {
  const c = whoCanTransition(w, to, experiments)
  if (!c.ok && !force) throw new Error(c.reasons.join(' '))
  if (!c.ok && to === 'da-kiem-chung')
    throw new Error("Không thể chuyển sang 'Đã kiểm chứng' khi chưa có thử nghiệm ủng hộ kèm bằng chứng. " + c.reasons.join(' '))
  if (!c.ok && !note.trim()) throw new Error('Chuyển trạng thái khi chưa đủ điều kiện phải ghi lý do.')
  return {
    status: to,
    history: [
      ...(w.history ?? []),
      {
        at: nowIso(),
        by: by || 'người dùng',
        action: c.ok ? 'Chuyển trạng thái' : 'Chuyển trạng thái (bỏ qua cảnh báo)',
        fromStatus: w.status,
        toStatus: to,
        note: [note, ...c.reasons].filter(Boolean).join(' · '),
      },
    ],
  }
}

/** jx: patch sửa nội dung thẻ WHO; gộp lịch sử nếu sửa liên tiếp < 10 phút; tăng version. */
export function whoEditPatch(w: Rec, changes: Record<string, unknown>, by: string) {
  const keys = Object.keys(changes).filter((k) => JSON.stringify(w[k]) !== JSON.stringify(changes[k]))
  if (!keys.length) return null
  const hist: any[] = w.history ?? []
  const last = hist[hist.length - 1]
  const merge = !!last && last.action === 'Sửa nội dung' && Date.now() - new Date(last.at).getTime() < 10 * 60 * 1000
  const history = merge
    ? [...hist.slice(0, -1), { ...last, at: nowIso(), changedFields: [...new Set([...(last.changedFields ?? []), ...keys])] }]
    : [...hist, { at: nowIso(), by: by || 'người dùng', action: 'Sửa nội dung', note: '', changedFields: keys }]
  return { ...changes, history, version: merge ? w.version : (w.version ?? 1) + 1 }
}

export function newWhoData(count: number, userName: string, extra: Record<string, unknown> = {}) {
  const code = `WHO 10X–${String(count + 1).padStart(2, '0')}`
  return {
    ...extra,
    code,
    owner: userName,
    history: [{ at: nowIso(), by: userName || 'người dùng', action: 'Tạo giả thuyết', toStatus: 'nhap', note: '' }],
  }
}

/** Ảnh chụp WHO (mC) gắn vào chiến dịch. */
export function whoSnapshot(w: Rec, featureName: (id: string) => string | undefined) {
  return {
    whoId: w.id,
    version: w.version,
    takenAt: nowIso(),
    code: w.code,
    name: w.name,
    features: (w.linkedFeatureIds ?? []).map(featureName).filter((x: string | undefined): x is string => !!x),
    pain: w.urgentProblem,
    trigger: w.trigger,
    decisionCondition: [w.financialCondition, w.decisionAuthority, w.buyingTimeline].filter(Boolean).join(' · '),
    evidence: [w.top20Evidence, w.interviewEvidence].filter(Boolean).join('\n'),
    unknowns: w.unverifiedAssumptions,
  }
}

export const pctText = (v: number | null | undefined) => (v === null || v === undefined ? 'Chưa đủ dữ liệu' : `${(v * 100).toFixed(1)}%`)
export const diffText = (v: number | null) => (v === null ? 'Chưa đủ dữ liệu' : `${(v * 100).toFixed(1)} điểm %`)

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
export const EVIDENCE_SOURCE: Record<string, string> = {
  survey: 'Phiếu khảo sát',
  interview: 'Phỏng vấn',
  contract: 'Hợp đồng',
  document: 'Tài liệu',
  observation: 'Quan sát',
  consultation: 'Tư vấn',
}
export const EVIDENCE_VERIFY: Record<string, string> = { 'chua-xac-minh': 'Chưa xác minh', 'can-xac-minh': 'Cần xác minh', 'da-xac-minh': 'Đã xác minh' }
