import { useGrowthDb } from '../../growth-api'
import { Section, Stat } from '../../ui/common'
import { LEAD_STAGES, STAGE_LABEL, funnelCounts, funnelRates, leadGrade } from '../../domain/crm'
import { num, pct } from '../../lib/format'

export function FunnelPane() {
  const db = useGrowthDb()!
  const all = db.list('lead')
  const dup = all.filter((l) => l.duplicateOf).length
  const rows = funnelRates(funnelCounts(all))
  const max = Math.max(1, ...rows.map((r) => r.count))
  const scored = all.filter((l) => !l.duplicateOf && leadGrade(l.score).total !== null)
  const fit = scored.filter((l) => ['A', 'B'].includes(leadGrade(l.score).grade ?? '') && leadGrade(l.score).confirmed).length
  const first = rows[0]!.count
  const last = rows[rows.length - 1]!.count
  const sign = rows.find((r) => r.stage === 'ky-hop-dong')!.count
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Lead (không trùng)" value={num(first)} />
        <Stat label="Lead trùng (không tính KPI)" value={num(dup)} />
        <Stat label="Lead phù hợp (A/B đã xác minh)" value={scored.length ? `${fit}/${scored.length}` : '—'} />
        <Stat label="Lead → ký hợp đồng" value={first ? pct(sign / first) : '—'} hint={`${sign}/${first} · thu phí ${last}`} />
      </div>
      <Section title="Phễu (lead đã đi qua mỗi giai đoạn, không tính lead trùng)">
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.stage} className="grid grid-cols-[9rem_1fr_9rem] items-center gap-2 text-xs sm:grid-cols-[12rem_1fr_11rem]">
              <span>{STAGE_LABEL[r.stage]}</span>
              <div className="h-5 rounded bg-muted">
                <div className="h-5 rounded bg-primary/70" style={{ width: `${(r.count / max) * 100}%` }} />
              </div>
              <span className="tabular-nums">
                {r.count}
                {r.rate !== null && <span className="text-muted-foreground"> · đi tiếp {pct(r.rate, 0)}</span>}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground">Tỷ lệ chuyển = số lead đã tới giai đoạn này / số lead đã tới giai đoạn liền trước. {LEAD_STAGES.length} giai đoạn.</p>
      </Section>
    </div>
  )
}
