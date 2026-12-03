// Tab "Tổng quan": số liệu chính, biểu đồ, việc hôm nay, khách mới, cơ hội sắp đến hạn.
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { CRM_LIFECYCLES, CRM_LIFECYCLE_LABEL } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { crmApi, useContacts, useCrmMutation, useCrmStats, useDeals, useTasks } from '../../crm-api'
import { crmHref } from '../../routes'
import { Empty, Section, Stat } from '../../ui/common'
import { addDays, dateTimeVi, dateVi, money, num, pct, today } from '../../lib/format'

type Period = 'month' | 'last' | '90' | 'year' | 'custom'

function range(p: Period, cf: string, ct: string): { from?: string; to?: string } {
  const t = today()
  const y = Number(t.slice(0, 4))
  const m = Number(t.slice(5, 7))
  const pad = (n: number) => String(n).padStart(2, '0')
  const lastDay = (yy: number, mm: number) => today(new Date(yy, mm, 0))
  if (p === 'month') return { from: `${y}-${pad(m)}-01`, to: lastDay(y, m) }
  if (p === 'last') {
    const py = m === 1 ? y - 1 : y
    const pm = m === 1 ? 12 : m - 1
    return { from: `${py}-${pad(pm)}-01`, to: lastDay(py, pm) }
  }
  if (p === '90') return { from: addDays(t, -90), to: t }
  if (p === 'year') return { from: `${y}-01-01`, to: `${y}-12-31` }
  return { from: cf || undefined, to: ct || undefined }
}

const chartConfig = { valueVnd: { label: 'Giá trị', color: 'var(--chart-1)' } } satisfies ChartConfig
const srcConfig = { count: { label: 'Khách', color: 'var(--chart-2)' } } satisfies ChartConfig

export function OverviewScreen() {
  const [period, setPeriod] = useState<Period>('month')
  const [cf, setCf] = useState('')
  const [ct, setCt] = useState('')
  const r = useMemo(() => range(period, cf, ct), [period, cf, ct])
  const stats = useCrmStats(r)
  const dueTasks = useTasks({ scope: 'open' })
  const recent = useContacts({ sort: 'created', limit: 6 })
  const deals = useDeals({ status: 'open' })
  const done = useCrmMutation(crmApi.updateTask)

  const s = stats.data
  const t = today()
  const urgent = (dueTasks.data ?? []).filter((x) => x.dueAt.slice(0, 10) <= t).slice(0, 8)
  const closing = (deals.data?.items ?? [])
    .filter((d) => d.expectedClose)
    .sort((a, b) => a.expectedClose.localeCompare(b.expectedClose))
    .slice(0, 6)

  const empty = s && s.contacts.total === 0 && s.companies === 0 && s.pipeline.every((p) => p.count === 0)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <ToggleGroup type="single" variant="outline" size="sm" value={period} onValueChange={(v) => v && setPeriod(v as Period)}>
          <ToggleGroupItem value="month">Tháng này</ToggleGroupItem>
          <ToggleGroupItem value="last">Tháng trước</ToggleGroupItem>
          <ToggleGroupItem value="90">90 ngày</ToggleGroupItem>
          <ToggleGroupItem value="year">Năm nay</ToggleGroupItem>
          <ToggleGroupItem value="custom">Tuỳ chọn</ToggleGroupItem>
        </ToggleGroup>
        {period === 'custom' && (
          <div className="flex items-center gap-1.5 text-xs">
            <Input type="date" className="h-8 w-36" value={cf} onChange={(e) => setCf(e.target.value)} />
            <span>đến</span>
            <Input type="date" className="h-8 w-36" value={ct} onChange={(e) => setCt(e.target.value)} />
          </div>
        )}
        {s && <span className="text-xs text-muted-foreground">{dateVi(s.from)} – {dateVi(s.to)}</span>}
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-6">
        {stats.isLoading && <Skeleton className="h-24 w-full" />}
        {stats.isError && <Empty>Không tải được số liệu CRM.</Empty>}

      {empty && (
        <Section title="Bắt đầu với CRM" description="Chưa có dữ liệu. Chọn một cách để đưa khách vào:">
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm"><Link to={crmHref('khach-hang')}>Thêm khách đầu tiên</Link></Button>
            <Button asChild size="sm" variant="outline"><Link to={crmHref('nhap-xuat')}>Nhập từ file CSV</Link></Button>
            <Button asChild size="sm" variant="outline"><Link to={crmHref('nhap-xuat')}>Nhập từ 10X Tony Business Growth OS</Link></Button>
            <Button asChild size="sm" variant="ghost"><Link to={crmHref('cai-dat')}>Chỉnh giai đoạn, nguồn khách</Link></Button>
          </div>
        </Section>
      )}

      {s && (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <Stat label="Khách mới trong kỳ" value={num(s.contacts.newInPeriod)} hint={`Tổng ${num(s.contacts.total)} khách`} />
            <Stat label="Pipeline đang theo" value={money(s.openValueVnd)} />
            <Stat label="Giá trị dự báo" value={money(s.weightedValueVnd)} hint="Theo xác suất giai đoạn" />
            <Stat label="Thắng trong kỳ" value={`${num(s.wonInPeriod.count)} · ${money(s.wonInPeriod.valueVnd)}`} tone="good" />
            <Stat label="Tỷ lệ thắng" value={pct(s.winRate)} hint={`Thua ${num(s.lostInPeriod.count)}`} />
            <Stat label="Đã thu trong kỳ" value={money(s.contracts.collectedInPeriodVnd)} tone="good" />
            <Stat label="Còn phải thu" value={money(s.contracts.receivableVnd)} tone={s.contracts.receivableVnd > 0 ? 'warn' : undefined} />
            <Stat label="Đợt quá hạn" value={num(s.contracts.overduePayments)} tone={s.contracts.overduePayments > 0 ? 'bad' : undefined} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="Pipeline theo giai đoạn" actions={<Button asChild size="sm" variant="ghost"><Link to={crmHref('pipeline')}>Mở pipeline</Link></Button>}>
              <ChartContainer config={chartConfig} className="h-56 w-full">
                <BarChart data={s.pipeline}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} interval={0} fontSize={11} />
                  <YAxis hide />
                  <ChartTooltip content={<ChartTooltipContent formatter={(v, _n, item) => `${money(Number(v))} (${(item.payload as { count: number }).count} cơ hội)`} />} />
                  <Bar dataKey="valueVnd" fill="var(--color-valueVnd)" radius={4} />
                </BarChart>
              </ChartContainer>
            </Section>

            <Section title="Khách theo vòng đời" actions={<Button asChild size="sm" variant="ghost"><Link to={crmHref('khach-hang')}>Xem khách</Link></Button>}>
              <div className="space-y-1.5">
                {CRM_LIFECYCLES.map((l) => {
                  const n = s.contacts.byLifecycle[l] ?? 0
                  const max = Math.max(1, ...CRM_LIFECYCLES.map((k) => s.contacts.byLifecycle[k] ?? 0))
                  return (
                    <Link key={l} to={crmHref('khach-hang', { lifecycle: l })} className="flex items-center gap-2 text-xs hover:underline">
                      <span className="w-20 shrink-0">{CRM_LIFECYCLE_LABEL[l]}</span>
                      <span className="h-2 rounded bg-primary/70" style={{ width: `${(n / max) * 100}%`, minWidth: n ? 4 : 0 }} />
                      <span className="tabular-nums text-muted-foreground">{n}</span>
                    </Link>
                  )
                })}
              </div>
            </Section>

            <Section title="Khách theo nguồn">
              {s.contacts.bySource.length === 0 ? (
                <Empty>Chưa có khách.</Empty>
              ) : (
                <ChartContainer config={srcConfig} className="h-48 w-full">
                  <BarChart data={s.contacts.bySource.slice(0, 8)} layout="vertical">
                    <CartesianGrid horizontal={false} />
                    <YAxis dataKey="source" type="category" tickLine={false} axisLine={false} width={80} fontSize={11} />
                    <XAxis type="number" hide />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="count" fill="var(--color-count)" radius={4} />
                  </BarChart>
                </ChartContainer>
              )}
            </Section>

            <Section
              title={`Việc hôm nay & quá hạn (${s.tasks.today + s.tasks.overdue})`}
              actions={<Button asChild size="sm" variant="ghost"><Link to={crmHref('viec-can-lam')}>Tất cả việc</Link></Button>}
            >
              {urgent.length === 0 ? (
                <Empty>Không có việc nào đến hạn.</Empty>
              ) : (
                <ul className="space-y-1.5">
                  {urgent.map((x) => (
                    <li key={x.id} className="flex items-start gap-2 text-sm">
                      <Checkbox className="mt-0.5" checked={false} onCheckedChange={() => done.mutate([x.id, { doneAt: new Date().toISOString() }])} />
                      <div className="min-w-0">
                        <p className="truncate">{x.title}</p>
                        <p className={`text-xs ${x.dueAt.slice(0, 10) < t ? 'text-destructive' : 'text-muted-foreground'}`}>
                          {x.dueAt.length > 10 ? dateTimeVi(x.dueAt) : dateVi(x.dueAt)}
                          {x.contactName && x.contactId && <> · <Link className="hover:underline" to={crmHref('khach-hang', { id: x.contactId })}>{x.contactName}</Link></>}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title="Khách mới gần đây" actions={<Button asChild size="sm" variant="ghost"><Link to={crmHref('khach-hang')}>Tất cả</Link></Button>}>
              {(recent.data?.items ?? []).length === 0 ? (
                <Empty>Chưa có khách.</Empty>
              ) : (
                <ul className="space-y-1.5">
                  {recent.data!.items.map((c) => (
                    <li key={c.id} className="flex justify-between gap-2 text-sm">
                      <Link className="truncate hover:underline" to={crmHref('khach-hang', { id: c.id })}>{c.name}</Link>
                      <span className="shrink-0 text-xs text-muted-foreground">{CRM_LIFECYCLE_LABEL[c.lifecycle]} · {dateVi(c.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title="Cơ hội sắp đến hạn chốt" actions={<Button asChild size="sm" variant="ghost"><Link to={crmHref('pipeline')}>Pipeline</Link></Button>}>
              {closing.length === 0 ? (
                <Empty>Chưa có cơ hội nào có ngày dự kiến chốt.</Empty>
              ) : (
                <ul className="space-y-1.5">
                  {closing.map((d) => (
                    <li key={d.id} className="flex justify-between gap-2 text-sm">
                      <Link className="truncate hover:underline" to={crmHref('pipeline', { id: d.id })}>{d.title}</Link>
                      <span className={`shrink-0 text-xs ${d.expectedClose < t ? 'text-destructive' : 'text-muted-foreground'}`}>
                        {money(d.valueVnd, '—')} · {dateVi(d.expectedClose)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
        </>
      )}
      </div>
    </div>
  )
}
