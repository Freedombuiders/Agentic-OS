// Tổng quan: tiến độ các bước (kc) và số liệu Market Research (uE) — port từ plugin.
import { MR_BRIEF_DEFAULT, MR_CRITERIA_DEFAULT, MR_SCORE_CRITERIA, type GrowthRecord } from '@aios/shared'
import type { GrowthDb } from '../growth-api'
import { today } from '../lib/format'
import { activeRun, assessmentOf, customerEcon, whoMissing } from './reports-calc'

type R = GrowthRecord

export type StepKey = 'step1' | 'step2' | 'step3' | 'step4'
export const STEP_TITLES: Record<StepKey, string> = {
  step1: 'Bước 2 · Khảo sát khách hàng hiện tại',
  step2: 'Bước 3 · Xác định Top 20%',
  step3: 'Bước 4 · Tìm 3–5 đặc điểm chung',
  step4: 'Bước 5 · Marketing và Sales',
}
/** Tab mở khi bấm "Mở bước". */
export const STEP_TABS: Record<StepKey, 'khao-sat' | 'top-20' | 'dac-diem' | 'marketing-sales'> = {
  step1: 'khao-sat',
  step2: 'top-20',
  step3: 'dac-diem',
  step4: 'marketing-sales',
}

export interface StepInfo {
  step: StepKey
  title: string
  auto: string
  state: string
  todos: string[]
  done: string[]
  override?: { reason: string; at: string; warnings: string[] }
}

const autoState = (started: boolean, todos: string[], ready: boolean) =>
  started ? (ready && !todos.length ? 'san-sang-danh-gia' : todos.length ? 'can-bo-sung' : 'dang-thuc-hien') : 'chua-bat-dau'

export function computeSteps(db: GrowthDb): StepInfo[] {
  const meta = db.meta
  const customers = db.list('customer')
  const surveys = db.list('surveyResponse')
  const interviews = db.list('interview')
  const evidence = db.list('evidence')
  const contracts = db.list('contract')
  const basis = db.settings.defaultRevenueBasis
  const steps: StepInfo[] = []
  {
    const todos: string[] = []
    const done: string[] = []
    const submitted = new Set(surveys.filter((s) => s.status === 'da-nop').map((s) => s.customerId))
    const noSurvey = customers.filter((c) => !submitted.has(c.id)).length
    const interviewed = new Set(interviews.filter((s) => s.status === 'hoan-thanh').map((s) => s.customerId))
    customers.length ? done.push(`${customers.length} hồ sơ khách.`) : todos.push('Chưa có hồ sơ khách hàng nào.')
    if (noSurvey) todos.push(`${noSurvey} khách chưa có phiếu khảo sát đã nộp.`)
    else if (customers.length) done.push('Mọi khách đã có phiếu khảo sát.')
    const need = Math.min(5, customers.length)
    if (interviewed.size < need) todos.push(`Mới phỏng vấn sâu ${interviewed.size} khách — nên có ít nhất ${need}.`)
    else if (customers.length) done.push(`${interviewed.size} khách đã phỏng vấn sâu.`)
    const quotes = evidence.filter((e) => e.author === 'khach-noi-nguyen-van').length
    quotes ? done.push(`${quotes} câu nói nguyên văn.`) : todos.push('Chưa có câu nói nguyên văn nào được ghi thành bằng chứng.')
    const cats = new Set(evidence.map((e) => e.category))
    if (customers.length && cats.size < 5) todos.push(`Phát hiện mới phủ ${cats.size}/10 nhóm phân loại.`)
    steps.push({ step: 'step1', title: STEP_TITLES.step1, auto: autoState(customers.length > 0, todos, noSurvey === 0 && interviewed.size >= need), state: 'chua-bat-dau', todos, done })
  }
  const run = activeRun(db.list('rankingRun'), meta)
  {
    const todos: string[] = []
    const done: string[] = []
    const withC = customers.filter((c) => contracts.some((k) => k.customerId === c.id))
    const noCost = withC.filter((c) =>
      customerEcon(c.id, contracts, 'recognized').missing.some((m) => m.field === 'directDesignCost' || m.field === 'additionalServiceCost'),
    ).length
    const noContrib = withC.filter((c) => customerEcon(c.id, contracts, basis).contributionAfterAcq === null).length
    contracts.length ? done.push(`${contracts.length} hợp đồng của ${withC.length} khách.`) : todos.push('Chưa nhập hợp đồng tư vấn nào.')
    if (noCost) todos.push(`Bước 3 chưa thể chốt vì ${noCost} hồ sơ chưa có dữ liệu chi phí tư vấn – triển khai.`)
    if (noContrib) todos.push(`${noContrib} hồ sơ chưa tính được đóng góp sau thu hút (thiếu doanh thu hoặc chi phí).`)
    if (!db.list('criteriaSet').length) todos.push('Chưa thiết lập bộ tiêu chí.')
    run
      ? done.push(`Lượt "${run.name}" đã chốt: ${run.results.filter((f: R) => f.inTop).length}/${run.eligibleCount} khách Top.`)
      : todos.push('Chưa có lượt xếp hạng đã chốt.')
    steps.push({ step: 'step2', title: STEP_TITLES.step2, auto: autoState(contracts.length > 0, todos, !!run), state: 'chua-bat-dau', todos, done })
  }
  {
    const todos: string[] = []
    const done: string[] = []
    const feats = db.list('feature')
    const selected = run ? feats.filter((f) => assessmentOf(f, run.id).selected) : []
    const whos = db.list('who')
    if (!run) todos.push('Cần lượt xếp hạng đã chốt ở Bước 3 để so sánh nhóm Top.')
    feats.length < 3 ? todos.push(`Thư viện mới có ${feats.length} đặc điểm.`) : done.push(`${feats.length} đặc điểm trong thư viện.`)
    if (run) {
      const top = run.results.filter((k: R) => k.inTop).map((k: R) => k.customerId)
      const few = feats.filter(
        (k) => (k.observations ?? []).filter((g: R) => top.includes(g.customerId) && g.value !== 'chua-ro' && g.value !== null && g.value !== '').length < Math.ceil(top.length / 2),
      ).length
      if (few) todos.push(`${few} đặc điểm có dưới nửa nhóm Top được quan sát.`)
    }
    selected.length < 3 || selected.length > 5 ? todos.push(`Đang chọn ${selected.length} đặc điểm — cần 3–5.`) : done.push(`Đã chọn ${selected.length} đặc điểm.`)
    whos.length < 1 ? todos.push('Chưa có giả thuyết WHO 10X nào.') : done.push(`${whos.length} giả thuyết WHO.`)
    const inc = whos.filter((w) => whoMissing(w).length).length
    if (inc) todos.push(`${inc} giả thuyết còn trống trường bắt buộc.`)
    if (whos.length && !whos.some((w) => w.priority === 'uu-tien')) todos.push('Chưa chọn WHO ưu tiên.')
    steps.push({ step: 'step3', title: STEP_TITLES.step3, auto: autoState(feats.length > 0 || whos.length > 0, todos, selected.length >= 3 && whos.length > 0), state: 'chua-bat-dau', todos, done })
  }
  {
    const todos: string[] = []
    const done: string[] = []
    const camps = db.list('campaign')
    const msgs = db.list('message')
    const contents = db.list('content')
    const chans = db.list('channel')
    const leads = db.list('lead')
    camps.length ? done.push(`${camps.length} chiến dịch.`) : todos.push('Chưa lập chiến dịch cho WHO đã chọn.')
    if (camps.length && !camps.some((c) => (c.journey ?? []).some((j: R) => String(j.customerAction ?? '').trim()))) todos.push('Hành trình mua chưa điền.')
    if (!msgs.some((m) => m.approval === 'da-duyet')) todos.push('Chưa có thông điệp được duyệt.')
    const topics = contents.filter((c) => String(c.topic ?? '').trim()).length
    if (topics < 10) todos.push(`Mới có ${topics}/10 chủ đề nội dung.`)
    if (chans.length < 2) todos.push(`Mới có ${chans.length}/2 kênh ưu tiên.`)
    leads.length ? done.push(`${leads.length} lead.`) : todos.push('Chưa có lead thực tế.')
    steps.push({ step: 'step4', title: STEP_TITLES.step4, auto: autoState(camps.length > 0, todos, leads.length > 0), state: 'chua-bat-dau', todos, done })
  }
  for (const s of steps) {
    const o = meta?.stepOverrides?.[s.step]
    s.state = o ? o.state : s.auto
    if (o) s.override = { reason: o.reason, at: o.at, warnings: o.warnings ?? [] }
  }
  return steps
}

/** Ghi trạng thái thủ công (eC) vào meta.stepOverrides. state null = bỏ ghi đè. */
export function buildOverrides(meta: R, step: StepKey, state: string | null, reason: string, todos: string[], by: string, auto: string) {
  if (state && state !== auto && !reason.trim()) throw new Error('Chuyển trạng thái thủ công phải ghi lý do.')
  const next: Record<string, unknown> = { ...(meta.stepOverrides ?? {}) }
  const warnings = state === 'da-xac-nhan' ? todos : []
  if (state === null) delete next[step]
  else next[step] = { state, reason, at: new Date().toISOString(), by: by || 'người dùng', warnings }
  return { stepOverrides: next, warnings }
}

export function mrStats(db: GrowthDb) {
  const profiles = db.list('researchProfile')
  const crit = (db.meta?.mrCriteria?.length ? db.meta.mrCriteria[db.meta.mrCriteria.length - 1] : MR_CRITERIA_DEFAULT) as typeof MR_CRITERIA_DEFAULT
  const brief = { ...MR_BRIEF_DEFAULT, ...(db.meta?.mrBrief ?? {}) }
  const t = today()
  const total = (p: R): number | null => {
    let n = 0
    let w = 0
    let k = 0
    for (const c of MR_SCORE_CRITERIA) {
      const v = p[`score_${c.key}`]
      if (typeof v !== 'number' || !Number.isFinite(v)) continue
      k++
      const h = crit.weights[c.key] ?? 1
      n += v * h
      w += h
    }
    return k === MR_SCORE_CRITERIA.length && w > 0 ? Math.round((n / w) * MR_SCORE_CRITERIA.length * 10) / 10 : null
  }
  const late = (d: string) => !!d && d < t
  return {
    count: profiles.length,
    target: brief.target,
    rankA: profiles.filter((p) => {
      const s = total(p)
      return s !== null && s >= crit.thresholdA
    }).length,
    overdue: profiles.filter((p) => p.status !== 'loai' && p.status !== 'da-chuyen-doi' && late(p.nextContactDate)).length,
  }
}
