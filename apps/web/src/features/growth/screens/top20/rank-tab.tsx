// 4. Xếp hạng Top 10/20/30%: thiết lập, kết quả, chốt lượt.
import type { GrowthRecord } from '@aios/shared'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Callout, Section, Stat, useConfirm } from '../../ui/common'
import { useGrowthActions, useGrowthDb } from '../../growth-api'
import { dateVi } from '../../lib/format'
import { TIE_RULES } from '../../domain/ranking-data'
import { type RankRow } from '../../domain/ranking'
import { LabeledField, Pick, Tone, useCustomerName } from '../surveys/bits'
import { finalizeRun, runContext } from './actions'
import { NumInput, RunBar } from './bits'

export function RankTab({ runId, setRunId, run }: { runId: string; setRunId: (v: string) => void; run?: GrowthRecord }) {
  const db = useGrowthDb()
  const act = useGrowthActions()
  const name = useCustomerName()
  const { ask, dialog } = useConfirm()
  if (!db) return null
  if (!run) return <RunBar runId={runId} setRunId={setRunId} />
  const draft = run.status === 'nhap'
  const live = runContext(db, run)
  const rows: RankRow[] = draft ? live.rows : run.results
  const eligible = draft ? live.eligibleCount : run.eligibleCount
  const topCount = draft ? live.topCount : run.topCount
  const topSize = rows.filter((r) => r.inTop).length
  const preset = [10, 20, 30].includes(run.topPercent) ? String(run.topPercent) : 'custom'
  const small = db.settings.smallSampleThreshold
  return (
    <div className="space-y-3">
      {dialog}
      <RunBar runId={runId} setRunId={setRunId} />
      <Section
        title="Thiết lập xếp hạng"
        actions={
          draft ? (
            <Button
              size="sm"
              onClick={async () => {
                const ok = await ask({
                  title: 'Chốt lượt xếp hạng?',
                  description: `Kết quả được lưu thành ảnh chụp bất biến; bộ tiêu chí ${run.criteriaVersionId} bị khoá (sửa trọng số sau này tạo phiên bản mới). ${live.warnings.length ? `Còn ${live.warnings.length} cảnh báo.` : ''}`,
                  confirmText: 'Chốt',
                })
                if (!ok) return
                await finalizeRun(db, act, run.id)
                toast.success('Đã chốt lượt xếp hạng')
              }}
            >
              Chốt lượt
            </Button>
          ) : (
            <Tone tone="green">Đã chốt {dateVi(run.finalizedAt)}</Tone>
          )
        }
      >
        <div className="grid gap-3 sm:grid-cols-4">
          <LabeledField label="Tỷ lệ Top">
            <Pick
              disabled={!draft}
              value={preset}
              onChange={(v) => v !== 'custom' && void act.patch('rankingRun', run.id, { topPercent: Number(v) })}
              options={[
                { value: '10', label: 'Top 10%' },
                { value: '20', label: 'Top 20%' },
                { value: '30', label: 'Top 30%' },
                { value: 'custom', label: 'Tuỳ chỉnh' },
              ]}
            />
          </LabeledField>
          <LabeledField label="Tỷ lệ (%)">
            <NumInput disabled={!draft} value={run.topPercent} min={1} max={100} onCommit={(v) => v !== null && void act.patch('rankingRun', run.id, { topPercent: v })} />
          </LabeledField>
          <LabeledField label="Ngưỡng điểm tuyệt đối (tuỳ chọn)">
            <NumInput disabled={!draft} value={run.absoluteMinScore ?? null} min={0} max={10} placeholder="không đặt" onCommit={(v) => void act.patch('rankingRun', run.id, { absoluteMinScore: v })} />
          </LabeledField>
          <LabeledField label="Đồng điểm tại ranh giới">
            <Pick disabled={!draft} value={run.tieRule} onChange={(v) => void act.patch('rankingRun', run.id, { tieRule: v })} options={Object.entries(TIE_RULES).map(([value, label]) => ({ value, label }))} />
          </LabeledField>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <Stat label="Khách đủ điều kiện" value={eligible} />
          <Stat label="TopCount = CEIL(N × %)" value={topCount} hint={`CEIL(${eligible} × ${run.topPercent}%)`} />
          <Stat label="Số khách trong nhóm Top" value={topSize} tone="good" />
        </div>
        {eligible > 0 && eligible < small && (
          <Callout tone="warn" className="mt-2">
            Mẫu chỉ có {eligible} khách (dưới ngưỡng mẫu nhỏ {small}) — kết quả xếp hạng chỉ mang tính tham khảo.
          </Callout>
        )}
        {draft && live.warnings.map((w) => <Callout key={w} tone="warn" className="mt-2">{w}</Callout>)}
        {!draft && <p className="mt-2 text-xs text-muted-foreground">Đây là ảnh chụp lúc chốt — dữ liệu sửa sau đó không làm đổi kết quả lượt này.</p>}
      </Section>
      <Section title="Kết quả">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Hạng</TableHead>
                <TableHead>Khách</TableHead>
                <TableHead className="text-right">Điểm</TableHead>
                <TableHead>Top</TableHead>
                <TableHead>Ghi chú</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.customerId} className={r.inTop ? 'bg-emerald-50 dark:bg-emerald-950/30' : r.totalScore === null ? 'bg-amber-50 dark:bg-amber-950/30' : ''}>
                  <TableCell>{r.rank ?? '—'}</TableCell>
                  <TableCell>{name(r.customerId)}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.totalScore === null ? '—' : r.totalScore.toFixed(2)}</TableCell>
                  <TableCell>{r.inTop && <Tone tone="green">TOP</Tone>}</TableCell>
                  <TableCell className="whitespace-normal text-xs">
                    {[r.tieAtBoundary && 'đồng điểm ranh giới', r.belowThreshold && 'dưới ngưỡng', r.excludedReason, r.totalScore !== null && r.usedWeightTotal < 100 && `trọng số dùng ${r.usedWeightTotal}%`].filter(Boolean).join('; ')}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Section>
    </div>
  )
}
