// B3 · Top 20%: kinh tế, tiêu chí, chấm điểm, xếp hạng, so sánh nhóm, báo cáo (màn fE của plugin).
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useGrowthDb } from '../../growth-api'
import { GROWTH_ROUTES } from '../../routes'
import { SubTabs, useSub } from '../surveys/bits'
import { CompareTab } from './compare-tab'
import { CriteriaTab } from './criteria-tab'
import { EconTab } from './econ-tab'
import { RankTab } from './rank-tab'
import { ReportTab } from './report-tab'
import { ScoreTab } from './score-tab'

const SUBS = [
  { id: 'econ', label: '1. Chi phí & giá trị kinh tế' },
  { id: 'criteria', label: '2. Bộ tiêu chí' },
  { id: 'score', label: '3. Chấm điểm' },
  { id: 'rank', label: '4. Xếp hạng Top 10/20/30%' },
  { id: 'compare', label: '5. So sánh nhóm' },
  { id: 'report', label: '6. Báo cáo & xác nhận' },
] as const

export function Top20Screen() {
  const [sub, setSub] = useSub(SUBS.map((s) => s.id), 'econ')
  const db = useGrowthDb()
  const navigate = useNavigate()
  const [runId, setRunId] = useState('')
  const runs = [...(db?.list('rankingRun') ?? [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  const run = runs.find((r) => r.id === runId) ?? runs[0]
  const rid = run?.id ?? ''
  return (
    <div className="space-y-4">
      <SubTabs items={SUBS} value={sub} onChange={(v) => setSub(v as (typeof SUBS)[number]['id'])} />
      <p className="text-xs text-muted-foreground">
        Hợp đồng tư vấn và lịch thanh toán nhập ở{' '}
        <button type="button" className="underline" onClick={() => navigate(GROWTH_ROUTES.customers + '&sub=hop-dong')}>
          Bước 1 → Hợp đồng và thanh toán
        </button>
        . Bước này chỉ đọc số từ đó để tính giá trị kinh tế và xếp hạng.
      </p>
      {sub === 'econ' && <EconTab />}
      {sub === 'criteria' && <CriteriaTab />}
      {sub === 'score' && <ScoreTab runId={rid} setRunId={setRunId} run={run} />}
      {sub === 'rank' && <RankTab runId={rid} setRunId={setRunId} run={run} />}
      {sub === 'compare' && <CompareTab />}
      {sub === 'report' && <ReportTab />}
    </div>
  )
}
