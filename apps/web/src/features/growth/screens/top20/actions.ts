// Thao tác Bước 3 (gc, Jx, ad, _f, vc, sd của plugin) trên useGrowthActions.
import type { GrowthRecord } from '@aios/shared'
import type { GrowthDb, useGrowthActions } from '../../growth-api'
import { DEFAULT_CRITERIA } from '../../domain/ranking-data'
import { autoScores, computeRun, latestCriteriaSets, validateCriteria, type Criterion } from '../../domain/ranking'
import { nowIso } from '../../lib/format'

type Act = ReturnType<typeof useGrowthActions>
type Rec = GrowthRecord

export const latestSets = (db: GrowthDb) => latestCriteriaSets(db.list('criteriaSet'))

export async function ensureCriteria(db: GrowthDb, act: Act): Promise<Rec> {
  const l = latestSets(db)
  if (l.length) return l[0]!
  return act.create(
    'criteriaSet',
    { name: 'Bộ tiêu chí Tony Hoang mặc định', versionId: 'v1', criteria: DEFAULT_CRITERIA, missingDataRule: 'loai-khoi-xep-hang', revenueBasis: db.settings.defaultRevenueBasis },
    { origin: 'system', summary: 'Tạo bộ tiêu chí mặc định v1' },
  )
}

/** Lưu bộ tiêu chí; bản đã khoá (đã dùng trong lượt chốt) → tạo phiên bản mới, bản cũ giữ nguyên. */
export async function saveCriteria(act: Act, set: Rec, next: { criteria: Criterion[]; missingDataRule: string; revenueBasis: string }) {
  const errs = validateCriteria(next.criteria)
  if (errs.length) throw new Error(errs.join(' '))
  if (!set.locked) return act.patch('criteriaSet', set.id, { ...next })
  const v = Number(/^v(\d+)$/.exec(set.versionId)?.[1] ?? '1') + 1
  return act.create(
    'criteriaSet',
    { name: set.name, versionId: `v${v}`, supersedes: set.id, ...next, locked: false },
    { origin: 'user', summary: `Tạo phiên bản tiêu chí v${v} (bản ${set.versionId} đã dùng trong lượt chốt nên được giữ nguyên)` },
  )
}

export function runContext(db: GrowthDb, run: Rec) {
  const set = db.get('criteriaSet', run.criteriaSetId)
  if (!set) throw new Error('Lượt xếp hạng trỏ tới bộ tiêu chí không còn tồn tại.')
  return { set, ...computeRun(run, set, db.list('customer'), db.list('contract')) }
}

export async function recomputeAuto(db: GrowthDb, act: Act, runId: string) {
  const run = db.get('rankingRun', runId)
  if (!run) return
  if (run.status === 'da-chot') throw new Error('Lượt đã chốt — không tính lại. Tạo lượt mới để dùng dữ liệu mới.')
  const c = runContext(db, run)
  const auto = autoScores(c.ids, c.set.criteria, { econ: c.econ, contracts: db.list('contract') })
  const manual = (run.scores ?? []).filter((s: Rec) => s.source === 'manual')
  return act.patch('rankingRun', runId, { scores: [...manual, ...auto] })
}

export async function createRun(db: GrowthDb, act: Act, o: { name: string; periodFrom: string; periodTo: string; topPercent: number }) {
  const set = latestSets(db)[0] ?? (await ensureCriteria(db, act))
  const r = await act.create('rankingRun', { name: o.name, criteriaSetId: set.id, criteriaVersionId: set.versionId, periodFrom: o.periodFrom, periodTo: o.periodTo, topPercent: o.topPercent }, { summary: `Tạo lượt xếp hạng ${o.name}` })
  // dữ liệu mới nhất: dựng ngữ cảnh trực tiếp với bản ghi vừa tạo
  const c = computeRun(r, set, db.list('customer'), db.list('contract'))
  const auto = autoScores(c.ids, set.criteria, { econ: c.econ, contracts: db.list('contract') })
  return act.patch('rankingRun', r.id, { scores: auto })
}

export async function setManualScore(act: Act, run: Rec, customerId: string, key: string, value: number | null) {
  if (value !== null && (!Number.isFinite(value) || value < 0 || value > 10)) throw new Error('Điểm phải từ 0 đến 10.')
  if (run.status === 'da-chot') throw new Error('Lượt đã chốt — không sửa điểm.')
  const rest = (run.scores ?? []).filter((s: Rec) => !(s.customerId === customerId && s.key === key && s.source === 'manual'))
  const add = value === null ? [] : [{ customerId, key, value, source: 'manual', note: '' }]
  return act.patch('rankingRun', run.id, { scores: [...rest, ...add] })
}

/** Chốt lượt: lưu kết quả bất biến, khoá bộ tiêu chí, đặt meta.activeRankingRunId. */
export async function finalizeRun(db: GrowthDb, act: Act, runId: string) {
  const run = db.get('rankingRun', runId)
  if (!run) return
  const c = runContext(db, run)
  if (!c.eligibleCount) throw new Error('Chưa có khách nào đủ dữ liệu để xếp hạng.')
  const r = await act.patch(
    'rankingRun',
    runId,
    { status: 'da-chot', finalizedAt: nowIso(), results: c.rows, topCount: c.topCount, eligibleCount: c.eligibleCount },
    { summary: `Chốt lượt xếp hạng: ${c.eligibleCount} khách đủ điều kiện, Top ${run.topPercent}% = ${c.topSize} khách` },
  )
  await act.patch('criteriaSet', c.set.id, { locked: true })
  if (db.meta) await act.patch('meta', db.meta.id, { activeRankingRunId: runId })
  return r
}
