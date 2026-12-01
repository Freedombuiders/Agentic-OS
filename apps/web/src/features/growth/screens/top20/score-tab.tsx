// 3. Chấm điểm: bảng điểm 0–10 (tự động + chấm tay ghi đè).
import type { GrowthRecord } from '@aios/shared'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Empty, Section } from '../../ui/common'
import { useGrowthActions, useGrowthDb } from '../../growth-api'
import { num } from '../../lib/format'
import { effectiveScore, type Criterion } from '../../domain/ranking'
import { Tone, useCustomerName } from '../surveys/bits'
import { recomputeAuto, runContext, setManualScore } from './actions'
import { NumInput, RunBar } from './bits'
import { toast } from 'sonner'

export function ScoreTab({ runId, setRunId, run }: { runId: string; setRunId: (v: string) => void; run?: GrowthRecord }) {
  const db = useGrowthDb()
  const act = useGrowthActions()
  const name = useCustomerName()
  if (!db) return null
  if (!run) return <RunBar runId={runId} setRunId={setRunId} />
  const ctx = runContext(db, run)
  const criteria = ctx.set.criteria as Criterion[]
  const draft = run.status === 'nhap'
  return (
    <div className="space-y-3">
      <RunBar runId={runId} setRunId={setRunId} />
      <Section
        title={`Bảng điểm 0–10 — ${run.name}`}
        actions={draft ? <Button size="xs" variant="outline" onClick={() => void recomputeAuto(db, act, run.id).then(() => toast.success('Đã tính lại điểm tự động từ dữ liệu hợp đồng'))}>Tính lại điểm tự động</Button> : <Tone tone="green">Đã chốt — chỉ xem</Tone>}
      >
        <p className="mb-2 text-xs text-muted-foreground">Ô có số = điểm hiệu lực. Nhập vào ô để chấm tay (ghi đè điểm tự động). Xoá ô chấm tay để quay về điểm tự động. Ô trống = thiếu dữ liệu.</p>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Khách</TableHead>
                {criteria.map((c) => (
                  <TableHead key={c.key} className="whitespace-normal">
                    {c.label}
                    <div className="text-[11px] font-normal">
                      {c.weight}%{c.required ? ' · bắt buộc' : ''}
                    </div>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {ctx.ids.map((id) => (
                <TableRow key={id}>
                  <TableCell>{name(id)}</TableCell>
                  {criteria.map((c) => {
                    const eff = effectiveScore(run.scores ?? [], id, c.key)
                    const man = (run.scores ?? []).find((s: GrowthRecord) => s.customerId === id && s.key === c.key && s.source === 'manual')
                    const auto = (run.scores ?? []).find((s: GrowthRecord) => s.customerId === id && s.key === c.key && s.source === 'auto')
                    return (
                      <TableCell key={c.key} title={auto?.note ?? ''} className={cn(!eff || eff.value === null ? 'bg-amber-50 dark:bg-amber-950/30' : man && 'bg-sky-50 dark:bg-sky-950/30')}>
                        {draft ? (
                          <NumInput className="w-24" min={0} max={10} value={man?.value ?? null} placeholder={auto?.value != null ? `tự động ${num(auto.value, 1)}` : 'thiếu'} onCommit={(v) => void setManualScore(act, run, id, c.key, v)} />
                        ) : (
                          <span>
                            {!eff || eff.value === null ? '—' : num(eff.value, 1)}
                            {man ? ' ✎' : ''}
                          </span>
                        )}
                      </TableCell>
                    )
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {!ctx.ids.length && <Empty>Không có khách đủ điều kiện. Khách cần ít nhất một hợp đồng đã ký trong kỳ.</Empty>}
      </Section>
    </div>
  )
}
