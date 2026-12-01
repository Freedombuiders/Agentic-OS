// 5. So sánh nhóm Top với nhóm còn lại (sv/ov/ac): tiền, tỷ lệ & điểm, nguồn khách, gói giải pháp, vấn đề cần giải.
import { useNavigate } from 'react-router'
import { Callout, Empty, Section } from '../../ui/common'
import { useGrowthDb } from '../../growth-api'
import { money, num, pct } from '../../lib/format'
import { growthHref } from '../../routes'
import { activeRun, customerEcon, splitTop, summarizeGroup } from '../../domain/ranking'
import { useCustomerName } from '../surveys/bits'

type Item = { label: string; a: number | null; b: number | null }

function CompareCard({ title, aLabel, bLabel, format, items }: { title: string; aLabel: string; bLabel: string; format: (v: number | null) => string; items: Item[] }) {
  const max = Math.max(1e-9, ...items.flatMap((i) => [Math.abs(i.a ?? 0), Math.abs(i.b ?? 0)]))
  return (
    <Section title={title}>
      <div className="mb-2 flex gap-3 text-[11px] text-muted-foreground">
        <span><span className="mr-1 inline-block size-2 rounded-full bg-emerald-500" />{aLabel}</span>
        <span><span className="mr-1 inline-block size-2 rounded-full bg-slate-400" />{bLabel}</span>
      </div>
      <div className="space-y-3">
        {items.length === 0 && <p className="text-sm text-muted-foreground">Chưa có dữ liệu.</p>}
        {items.map((it) => (
          <div key={it.label} className="space-y-1 text-xs">
            <p>{it.label}</p>
            {([[it.a, 'bg-emerald-500'], [it.b, 'bg-slate-400']] as const).map(([v, c], i) => (
              <div key={i} className="flex items-center gap-2">
                <div className="h-2 flex-1 rounded bg-muted">
                  <div className={`h-2 rounded ${c}`} style={{ width: `${v === null ? 0 : Math.max(2, (Math.abs(v) / max) * 100)}%` }} />
                </div>
                <span className="w-28 text-right tabular-nums">{format(v)}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Section>
  )
}

export function CompareTab() {
  const db = useGrowthDb()
  const navigate = useNavigate()
  const name = useCustomerName()
  if (!db) return null
  const run = activeRun(db.list('rankingRun'), db.meta?.activeRankingRunId)
  if (!run) return <Empty>Chưa có lượt xếp hạng đã chốt. Chốt một lượt ở tab “4. Xếp hạng” để so sánh Top với nhóm còn lại.</Empty>
  const set = db.get('criteriaSet', run.criteriaSetId)
  const customers = db.list('customer')
  const econ = new Map(customers.map((c) => [c.id, customerEcon(c.id, db.list('contract'), set?.revenueBasis ?? 'recognized', { from: run.periodFrom || undefined, to: run.periodTo || undefined })]))
  const { top, rest } = splitTop(run.results)
  const map = new Map(customers.map((c) => [c.id, c]))
  const T = summarizeGroup(top, map, econ)
  const R = summarizeGroup(rest, map, econ)
  const small = db.settings.smallSampleThreshold
  const nn = (s: { n: number; of: number }) => `n=${s.n}/${s.of}`
  const shares = (a: typeof T.sources, b: typeof T.sources): Item[] => [...new Set([...a, ...b].map((x) => x.key))].map((k) => ({ label: k, a: a.find((x) => x.key === k)?.share ?? 0, b: b.find((x) => x.key === k)?.share ?? 0 }))
  const rateFmt = (v: number | null) => (v === null ? 'Chưa đủ dữ liệu' : v <= 1 ? pct(v) : num(v, 1))
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Lượt <b>{run.name}</b> · Top {T.size} khách so với {R.size} khách còn lại. Trung bình chỉ tính trên khách có dữ liệu (n = có dữ liệu / trong nhóm). So sánh mô tả, không phải nhân quả.
      </p>
      {(T.size < small || R.size < small) && (
        <Callout tone="warn">
          Mẫu nhỏ: nhóm Top {T.size} khách, nhóm còn lại {R.size} khách (ngưỡng {small}). Đừng kết luận mạnh từ chênh lệch này.
        </Callout>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <CompareCard
          title="Tiền (trung bình mỗi khách)"
          aLabel={`Top (${T.size})`}
          bLabel={`Còn lại (${R.size})`}
          format={(v) => money(v)}
          items={[
            { label: `Phí tư vấn (${nn(T.fee)} | ${nn(R.fee)})`, a: T.fee.value, b: R.fee.value },
            { label: `Đóng góp sau thu hút (${nn(T.contribution)} | ${nn(R.contribution)})`, a: T.contribution.value, b: R.contribution.value },
            { label: `Chi phí phục vụ (${nn(T.serviceCost)} | ${nn(R.serviceCost)})`, a: T.serviceCost.value, b: R.serviceCost.value },
          ]}
        />
        <CompareCard
          title="Tỷ lệ & điểm"
          aLabel="Top"
          bLabel="Còn lại"
          format={rateFmt}
          items={[
            { label: `Tỷ lệ thu tiền (${nn(T.collectionRate)} | ${nn(R.collectionRate)})`, a: T.collectionRate.value, b: R.collectionRate.value },
            { label: `Tỷ lệ có giới thiệu (${nn(T.referralRate)} | ${nn(R.referralRate)})`, a: T.referralRate.value, b: R.referralRate.value },
            { label: `Độ hài lòng /10 (${nn(T.satisfaction)} | ${nn(R.satisfaction)})`, a: T.satisfaction.value === null ? null : T.satisfaction.value / 10, b: R.satisfaction.value === null ? null : R.satisfaction.value / 10 },
          ]}
        />
        <CompareCard title="Nguồn khách (tỷ trọng)" aLabel="Top" bLabel="Còn lại" format={(v) => pct(v)} items={shares(T.sources, R.sources)} />
        <CompareCard title="Gói giải pháp (tỷ trọng)" aLabel="Top" bLabel="Còn lại" format={(v) => pct(v)} items={shares(T.projectTypes, R.projectTypes)} />
      </div>
      <Section title="Vấn đề cần giải của nhóm Top — bấm để mở hồ sơ gốc">
        <ul className="space-y-1 text-sm">
          {run.results
            .filter((r: { inTop: boolean }) => r.inTop)
            .map((r: { customerId: string }) => (
              <li key={r.customerId}>
                <button type="button" className="underline" onClick={() => navigate(growthHref('khach-hang', { id: r.customerId }))}>
                  {name(r.customerId)}
                </button>
                : {db.get('customer', r.customerId)?.designProblem || <span className="text-muted-foreground">chưa ghi</span>}
              </li>
            ))}
        </ul>
      </Section>
    </div>
  )
}
