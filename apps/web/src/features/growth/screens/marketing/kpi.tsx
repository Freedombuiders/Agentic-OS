import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import type { GrowthRecord } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { growthApi, useGrowthActions, useGrowthDb } from '../../growth-api'
import { growthHref } from '../../routes'
import { addDays, dateTimeVi, dateVi, money, num, pct, today } from '../../lib/format'
import { Section, Stat } from '../../ui/common'
import { KPI_DEFS, LEAD_STAGE_LABEL, computeKpis, funnelCounts, kpiMarkdown, type KpiDef, type KpiInput } from '../../domain/marketing'
import { SimpleSelect } from '../features/parts'

const fmt = (d: KpiDef, v: number | null) => (d.money ? money(v) : d.pct ? pct(v) : num(v))
const ratioOf = (x: { numerator?: number | null; denominator?: number | null }) => (x.denominator !== undefined && x.denominator !== null ? `${num(x.numerator ?? null)}/${x.denominator}` : '')

/** Thẻ tóm tắt số lead theo giai đoạn + nút mở tab Pipeline CRM (phần lead/tư vấn/đề xuất do tab CRM đảm nhiệm). */
export function LeadSummaryTab({ camp }: { camp?: GrowthRecord }) {
  const db = useGrowthDb()!
  const nav = useNavigate()
  const leads = db.list('lead').filter((l) => !camp || l.campaignId === camp.id)
  const f = funnelCounts(leads)
  return (
    <Section
      title="Phễu (lead đã đi qua mỗi giai đoạn, không tính lead trùng)"
      description={camp ? `Chiến dịch: ${camp.name}` : 'Mọi chiến dịch'}
      actions={
        <Button size="sm" onClick={() => nav(growthHref('crm'))}>
          Mở Pipeline CRM
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {f.map((x) => (
          <Stat key={x.stage} label={LEAD_STAGE_LABEL[x.stage]} value={x.count} />
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Chấm lead, tư vấn 30′ và đề xuất được quản lý ở tab “Pipeline”.</p>
    </Section>
  )
}

/** 4.10 Đo lường: KPI theo kỳ, so kỳ trước, ảnh chụp KPI. */
export function KpiTab({ camp }: { camp?: GrowthRecord }) {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const [range, setRange] = useState('30')
  const [cFrom, setCFrom] = useState(addDays(today(), -29))
  const [cTo, setCTo] = useState(today())
  const [cid, setCid] = useState(camp?.id ?? '')
  const to = range === 'custom' ? cTo : today()
  const from = range === 'custom' ? cFrom : addDays(to, -(Number(range) - 1))
  const days = Math.max(1, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 864e5) + 1)
  const pTo = addDays(from, -1)
  const pFrom = addDays(pTo, -(days - 1))
  const base: Omit<KpiInput, 'from' | 'to'> = {
    campaignId: cid,
    leads: db.list('lead'),
    consultations: db.list('consultation'),
    offers: db.list('offer'),
    contracts: db.list('contract'),
    campaigns: db.list('campaign'),
    revenueBasis: db.settings.defaultRevenueBasis,
  }
  const cur = computeKpis({ ...base, from, to })
  const prev = computeKpis({ ...base, from: pFrom, to: pTo })
  const snaps = db.list('metricSnapshot').sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const md = () => kpiMarkdown('Báo cáo Bước 5 — Đo lường Marketing & Sales', `Kỳ ${dateVi(from)} → ${dateVi(to)}${cid ? ` · ${db.get('campaign', cid)?.name ?? cid}` : ''}`, cur, fmt)
  return (
    <div className="space-y-4">
      <Section
        title="Kỳ đo"
        actions={
          <Button
            size="xs"
            variant="outline"
            onClick={async () => {
              try {
                const p = await growthApi.writeOutput(`Reports/Bao-cao-Buoc-5-KPI-${today()}.md`, md())
                toast.success(`Đã xuất Markdown: ${p}`)
              } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Không xuất được.')
              }
            }}
          >
            Xuất Markdown
          </Button>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border p-0.5">
            {['30', '60', '90', 'custom'].map((b) => (
              <button key={b} type="button" onClick={() => setRange(b)} className={cn('rounded px-2.5 py-1 text-xs', range === b && 'bg-primary text-primary-foreground')}>
                {b === 'custom' ? 'Tuỳ chỉnh' : `${b} ngày`}
              </button>
            ))}
          </div>
          {range === 'custom' && (
            <>
              <Input type="date" className="h-8 w-36" value={cFrom} onChange={(e) => setCFrom(e.target.value)} />
              <Input type="date" className="h-8 w-36" value={cTo} onChange={(e) => setCTo(e.target.value)} />
            </>
          )}
          <SimpleSelect className="w-56" value={cid} placeholder="Mọi chiến dịch" onChange={setCid} options={[{ value: '', label: 'Mọi chiến dịch' }, ...db.list('campaign').map((c) => ({ value: c.id, label: c.name }))]} />
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              await act.create('metricSnapshot', { label: `KPI ${from} → ${to}`, periodFrom: from, periodTo: to, campaignId: cid, values: cur }, { summary: 'Lưu ảnh chụp KPI' })
              toast.success('Đã lưu ảnh chụp KPI')
            }}
          >
            Lưu ảnh chụp KPI
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Kỳ {dateVi(from)} → {dateVi(to)} ({days} ngày) · so với kỳ trước {dateVi(pFrom)} → {dateVi(pTo)}.
        </p>
      </Section>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {KPI_DEFS.slice(0, 8).map((d) => {
          const x = cur.find((k) => k.key === d.key)!
          return <Stat key={d.key} label={d.label} value={x.value === null ? 'Chưa đủ dữ liệu' : fmt(d, x.value)} hint={ratioOf(x) || undefined} tone={x.value === null ? 'warn' : undefined} />
        })}
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Chỉ số</TableHead>
              <TableHead>Kỳ này</TableHead>
              <TableHead>Kỳ trước</TableHead>
              <TableHead>Tử / mẫu</TableHead>
              <TableHead>Công thức</TableHead>
              <TableHead>Ghi chú</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {KPI_DEFS.map((d) => {
              const x = cur.find((k) => k.key === d.key)!
              const p = prev.find((k) => k.key === d.key)!
              return (
                <TableRow key={d.key}>
                  <TableCell className="font-medium">{d.label}</TableCell>
                  <TableCell className={cn(x.value === null && 'text-amber-600')}>{fmt(d, x.value)}</TableCell>
                  <TableCell>{fmt(d, p.value)}</TableCell>
                  <TableCell>{ratioOf(x)}</TableCell>
                  <TableCell className="min-w-64 text-xs whitespace-normal">{d.formula}</TableCell>
                  <TableCell className="min-w-48 text-xs whitespace-normal">{x.note.replace(/^Kỳ [^·]*·?\s*/, '')}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
      {snaps.length > 0 && (
        <Section title="Ảnh chụp KPI đã lưu">
          <ul className="space-y-1 text-sm">
            {snaps.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2">
                <span>
                  {b.label} · lưu {dateTimeVi(b.createdAt)} · {(b.values ?? []).filter((x: { key: string }) => x.key === 'contracts').map((x: { value: number }) => `${x.value} hợp đồng`)} · {(b.values ?? []).filter((x: { key: string }) => x.key === 'leads').map((x: { value: number }) => `${x.value} lead`)}
                </span>
                <Button size="xs" variant="ghost" onClick={() => void act.softDelete('metricSnapshot', b.id, '')}>
                  Xoá
                </Button>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <details className="text-xs">
        <summary className="cursor-pointer">Xem báo cáo KPI dạng văn bản</summary>
        <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded-md bg-muted/40 p-3">{md()}</pre>
      </details>
    </div>
  )
}
