// Logic Bước 2 (khảo sát, phỏng vấn, bằng chứng) — hàm thuần, port từ plugin (nC, Mf, Cs, sC, lC, md, uC, hC, gd, Ss, kc).
import type { GrowthRecord } from '@aios/shared'
import { EVIDENCE_CATEGORIES, INTERVIEW_PARTS, type SurveyQuestion, type SurveySection } from './surveys-data'

type Rec = GrowthRecord
export type AnswerValue = string | number | string[] | null | undefined

export const hasAnswer = (v: unknown): boolean => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)

export const allQuestions = (sections: SurveySection[]): SurveyQuestion[] => sections.flatMap((s) => s.questions)

export function questionVisible(q: SurveyQuestion, answers: Record<string, AnswerValue>): boolean {
  const s = q.showIf
  if (!s) return true
  const v = answers[s.questionId]
  if (s.oneOf) return typeof v === 'string' && s.oneOf.includes(v)
  if (s.equals !== undefined && s.equals !== '') return v === s.equals
  if (s.includes) return Array.isArray(v) ? v.includes(s.includes) : v === s.includes
  if (s.notEmpty) return hasAnswer(v)
  return true
}

export const visibleQuestions = (sections: SurveySection[], answers: Record<string, AnswerValue>) => allQuestions(sections).filter((q) => questionVisible(q, answers))

export function surveyProgress(template: Rec, response: Rec) {
  const vis = visibleQuestions(template.sections as SurveySection[], response.answers ?? {})
  return { answered: vis.filter((q) => hasAnswer(response.answers?.[q.id])).length, visible: vis.length }
}

export function validateAnswer(q: SurveyQuestion, v: unknown): string {
  if (!hasAnswer(v)) return ''
  if (q.type === 'number' && (typeof v !== 'number' || !Number.isFinite(v))) return 'Phải là số.'
  if (q.type === 'number' && typeof v === 'number' && v < 0) return 'Không được âm.'
  if (q.type === 'scale' && typeof v === 'number' && (v < (q.scaleMin ?? 0) || v > (q.scaleMax ?? 10))) return `Thang ${q.scaleMin ?? 0}–${q.scaleMax ?? 10}.`
  if (q.type === 'date' && typeof v === 'string' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return 'Ngày dạng YYYY-MM-DD.'
  if (q.type === 'single' && q.options && typeof v === 'string' && !q.options.includes(v)) return 'Giá trị không nằm trong danh sách.'
  return ''
}

export function emptyInterviewParts() {
  return INTERVIEW_PARTS.map((p) => blankPart(p.id))
}
export const blankPart = (partId: string) => ({ partId, verbatim: '', interpretation: '', painTags: [] as string[], behaviorTags: [] as string[], triggerTags: [] as string[], needsVerification: false, probesAsked: [] as string[] })

/** Số giây đã trôi (md). */
export function elapsedSec(iv: Rec, now = Date.now()): number {
  return iv.timerRunningSince ? iv.elapsedSec + Math.max(0, (now - new Date(iv.timerRunningSince).getTime()) / 1000) : iv.elapsedSec
}

/** Dữ liệu bằng chứng từ một câu trả lời khảo sát (uC). */
export function evidenceFromAnswer(resp: Rec, q: SurveyQuestion, category: string, verbatim: boolean) {
  const a = resp.answers?.[q.id]
  return {
    customerId: resp.customerId,
    sourceType: 'survey',
    sourceId: resp.id,
    sourceField: `${q.id}: ${q.text}`,
    category,
    content: Array.isArray(a) ? a.join('; ') : String(a ?? ''),
    author: verbatim ? 'khach-noi-nguyen-van' : 'nhan-vien-nhan-dinh',
    verification: 'chua-xac-minh',
  }
}

/** Dữ liệu bằng chứng từ một phần phỏng vấn (hC). */
export function evidenceFromPart(iv: Rec, partId: string, field: 'verbatim' | 'interpretation', category: string) {
  const part = (iv.parts ?? []).find((p: Rec) => p.partId === partId)
  const script = INTERVIEW_PARTS.find((p) => p.id === partId)
  return {
    customerId: iv.customerId,
    sourceType: 'interview',
    sourceId: iv.id,
    sourceField: `${script?.title ?? partId} · ${field === 'verbatim' ? 'nguyên văn' : 'nhận định'}`,
    category,
    content: part?.[field] ?? '',
    author: field === 'verbatim' ? 'khach-noi-nguyen-van' : 'nhan-vien-nhan-dinh',
    verification: part?.needsVerification ? 'can-xac-minh' : 'chua-xac-minh',
    tags: [...(part?.painTags ?? []), ...(part?.behaviorTags ?? []), ...(part?.triggerTags ?? [])],
  }
}

export const defaultPartCategory = (partId: string) =>
  partId === 'p1' ? 'trigger' : partId === 'p2' ? 'pain' : partId === 'p3' ? 'decision-process' : partId === 'p4' ? 'perceived-value' : 'referral-signal'

/** Gom bằng chứng theo nhóm phân loại (gd). */
export function groupEvidence(ev: Rec[]) {
  const m = new Map<string, Rec[]>()
  for (const e of ev) m.set(e.category, [...(m.get(e.category) ?? []), e])
  return [...m.entries()]
    .map(([category, items]) => ({
      category,
      total: items.length,
      verbatim: items.filter((r) => r.author === 'khach-noi-nguyen-van').length,
      customers: new Set(items.map((r) => r.customerId)).size,
      items,
    }))
    .sort((a, b) => b.customers - a.customers || b.total - a.total)
}

/** Đếm thẻ phỏng vấn theo số khách (Ss). */
export function tagCounts(interviews: Rec[], key: 'painTags' | 'triggerTags' | 'behaviorTags') {
  const m = new Map<string, Set<string>>()
  for (const iv of interviews)
    for (const p of iv.parts ?? [])
      for (const t of p[key] ?? []) {
        if (!m.has(t)) m.set(t, new Set())
        m.get(t)!.add(iv.customerId)
      }
  return [...m.entries()].map(([tag, s]) => ({ tag, customers: s.size })).sort((a, b) => b.customers - a.customers)
}

/** Kiểm tra đầu ra Bước 2 (kc → step1). */
export function step2Check(customers: Rec[], responses: Rec[], interviews: Rec[], evidence: Rec[]) {
  const todos: string[] = []
  const done: string[] = []
  const submitted = new Set(responses.filter((r) => r.status === 'da-nop').map((r) => r.customerId))
  const missing = customers.filter((c) => !submitted.has(c.id)).length
  const interviewed = new Set(interviews.filter((r) => r.status === 'hoan-thanh').map((r) => r.customerId))
  if (customers.length) done.push(`${customers.length} hồ sơ khách.`)
  else todos.push('Chưa có hồ sơ khách hàng nào.')
  if (missing) todos.push(`${missing} khách chưa có phiếu khảo sát đã nộp.`)
  else if (customers.length) done.push('Mọi khách đã có phiếu khảo sát.')
  const need = Math.min(5, customers.length)
  if (interviewed.size < need) todos.push(`Mới phỏng vấn sâu ${interviewed.size} khách — nên có ít nhất ${need}.`)
  else if (customers.length) done.push(`${interviewed.size} khách đã phỏng vấn sâu.`)
  const verb = evidence.filter((e) => e.author === 'khach-noi-nguyen-van').length
  if (verb) done.push(`${verb} câu nói nguyên văn.`)
  else todos.push('Chưa có câu nói nguyên văn nào được ghi thành bằng chứng.')
  const cats = new Set(evidence.map((e) => e.category))
  if (customers.length && cats.size < 5) todos.push(`Phát hiện mới phủ ${cats.size}/10 nhóm phân loại.`)
  return { todos, done, ready: customers.length > 0 && !todos.length }
}

export const CATEGORY_OPTIONS = Object.entries(EVIDENCE_CATEGORIES).map(([value, label]) => ({ value, label }))
