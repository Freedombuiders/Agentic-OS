import { useMemo } from 'react'
import { useGrowthDb } from '../../growth-api'
import { activeRankingRun, splitTopRest } from '../../domain/features'

/** Lượt xếp hạng đã chốt đang dùng (chỉ đọc) + nhóm Top/còn lại. */
export function useRun() {
  const db = useGrowthDb()!
  const run = activeRankingRun(db.list('rankingRun'), db.meta?.activeRankingRunId)
  const split = useMemo(() => (run ? splitTopRest(run.results ?? []) : { top: [] as string[], rest: [] as string[] }), [run])
  return { run, split }
}
