import { UserRoundPlus, Layers, ChartNoAxesCombined, Trophy, Target, Wallet, Receipt, CalendarClock } from 'lucide-react'
// Tab "Tổng quan": số liệu chính, biểu đồ, việc hôm nay, khách new, cơ hội sắp đến hạn.
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { CRM_LIFECYCLES } from '@aios/shared'
import { useLocale } from '@/lib/i18n'
import { crmI18n } from '@/i18n/crm'
import { lifecycleLabel, sourceLabel, stageLabel } from '../../lib/labels'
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

export function OverviewScreen() {
  const tr = crmI18n.useT()
  const locale = useLocale()
  const [period, setPeriod] = useState<Period>('month')
  const [cf, setCf] = useState('')
  const [ct, setCt] = useState('')
  const r = useMemo(() => range(period, cf, ct), [period, cf, ct])
  const stats = useCrmStats(r)
  const dueTasks = useTasks({ scope: 'open' })
  const recent = useContacts({ sort: 'created', limit: 6 })
  const deals = useDeals({ status: 'open' })
  const done = useCrmMutation(crmApi.updateTask)

  const chartConfig = useMemo(
    () => ({ valueVnd: { label: tr('field.value'), color: 'var(--chart-1)' } }) satisfies ChartConfig,
    [tr],
  )
  const srcConfig = useMemo(
    () => ({ count: { label: tr('overview.chart.customersLabel'), color: 'var(--chart-2)' } }) satisfies ChartConfig,
    [tr],
  )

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
          <ToggleGroupItem value="month">{tr('overview.period.month')}</ToggleGroupItem>
          <ToggleGroupItem value="last">{tr('overview.period.last')}</ToggleGroupItem>
          <ToggleGroupItem value="90">{tr('overview.period.90')}</ToggleGroupItem>
          <ToggleGroupItem value="year">{tr('overview.period.year')}</ToggleGroupItem>
          <ToggleGroupItem value="custom">{tr('overview.period.custom')}</ToggleGroupItem>
        </ToggleGroup>
        {period === 'custom' && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <Input type="date" className="h-8 w-36" value={cf} onChange={(e) => setCf(e.target.value)} />
            <span>{tr('overview.to')}</span>
            <Input type="date" className="h-8 w-36" value={ct} onChange={(e) => setCt(e.target.value)} />
          </div>
        )}
        {s && <span className="text-xs text-muted-foreground">{dateVi(s.from, locale)} – {dateVi(s.to, locale)}</span>}
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-6">
        {stats.isLoading && <Skeleton className="h-24 w-full" />}
        {stats.isError && <Empty>{tr('overview.loadError')}</Empty>}

      {empty && (
        <Section title={tr('overview.startTitle')} description={tr('overview.startDesc')}>
          <div className="flex flex-wrap gap-2 [&>a]:h-auto [&>a]:max-w-full [&>a]:py-2 [&>a]:whitespace-normal">
            <Button asChild size="sm"><Link to={crmHref('customers')}>{tr('overview.addFirstContact')}</Link></Button>
            <Button asChild size="sm" variant="outline"><Link to={crmHref('import-export')}>{tr('overview.importCsv')}</Link></Button>
            <Button asChild size="sm" variant="outline"><Link to={crmHref('import-export')}>{tr('overview.import10x')}</Link></Button>
            <Button asChild size="sm" variant="ghost"><Link to={crmHref('settings')}>{tr('overview.editStages')}</Link></Button>
          </div>
        </Section>
      )}

      {s && (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <Stat icon={UserRoundPlus} ratio={[s.contacts.newInPeriod, s.contacts.total]} label={tr('overview.stat.newContacts')} value={num(s.contacts.newInPeriod, 0, undefined, locale)} hint={tr('overview.stat.totalHint', { count: num(s.contacts.total, 0, undefined, locale) })} />
            <Stat icon={Layers} points={s.pipeline.filter(p => p.kind === 'open').map(p => ({ label: stageLabel(p.label, locale), value: p.valueVnd }))} label={tr('overview.stat.openPipeline')} value={money(s.openValueVnd, undefined, locale)} />
            <Stat icon={ChartNoAxesCombined} ratio={[s.weightedValueVnd, s.openValueVnd]} label={tr('overview.stat.forecast')} value={money(s.weightedValueVnd, undefined, locale)} hint={tr('overview.stat.forecastHint')} />
            <Stat icon={Trophy} label={tr('overview.stat.wonInPeriod')} value={`${num(s.wonInPeriod.count, 0, undefined, locale)} · ${money(s.wonInPeriod.valueVnd, undefined, locale)}`} tone="good" />
            <Stat icon={Target} ratio={[s.wonInPeriod.count, s.wonInPeriod.count + s.lostInPeriod.count]} label={tr('overview.stat.winRate')} value={pct(s.winRate, 1, undefined, locale)} hint={tr('overview.stat.lostHint', { count: num(s.lostInPeriod.count, 0, undefined, locale) })} />
            <Stat icon={Wallet} label={tr('overview.stat.collected')} value={money(s.contracts.collectedInPeriodVnd, undefined, locale)} tone="good" />
            <Stat icon={Receipt} label={tr('overview.stat.outstanding')} value={money(s.contracts.receivableVnd, undefined, locale)} tone={s.contracts.receivableVnd > 0 ? 'warn' : undefined} />
            <Stat icon={CalendarClock} label={tr('overview.stat.overdue')} value={num(s.contracts.overduePayments, 0, undefined, locale)} tone={s.contracts.overduePayments > 0 ? 'bad' : undefined} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Section title={tr('overview.chart.pipeline')} actions={<Button asChild size="sm" variant="ghost"><Link to={crmHref('pipeline')}>{tr('overview.chart.openPipeline')}</Link></Button>}>
              <ChartContainer config={chartConfig} className="h-56 w-full">
                <BarChart data={s.pipeline.map((p) => ({ ...p, label: stageLabel(p.label, locale) }))}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} interval={0} fontSize={11} />
                  <YAxis hide />
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        formatter={(v, _n, item) => {
                          const count = (item.payload as { count: number }).count
                          return tr(count === 1 ? 'overview.chart.dealCountOne' : 'overview.chart.dealCountMany', {
                            value: money(Number(v), undefined, locale),
                            count,
                          })
                        }}
                      />
                    }
                  />
                  <Bar dataKey="valueVnd" fill="var(--color-valueVnd)" radius={4} />
                </BarChart>
              </ChartContainer>
            </Section>

            <Section title={tr('overview.chart.byLifecycle')} actions={<Button asChild size="sm" variant="ghost"><Link to={crmHref('customers')}>{tr('overview.chart.viewContacts')}</Link></Button>}>
              <div className="space-y-1.5">
                {CRM_LIFECYCLES.map((l) => {
                  const n = s.contacts.byLifecycle[l] ?? 0
                  const max = Math.max(1, ...CRM_LIFECYCLES.map((k) => s.contacts.byLifecycle[k] ?? 0))
                  return (
                    <Link key={l} to={crmHref('customers', { lifecycle: l })} className="flex items-center gap-2 text-xs hover:underline">
                      <span className="w-24 shrink-0">{lifecycleLabel(l, locale)}</span>
                      <span className="h-2 rounded bg-primary/70" style={{ width: `${(n / max) * 100}%`, minWidth: n ? 4 : 0 }} />
                      <span className="tabular-nums text-muted-foreground">{n}</span>
                    </Link>
                  )
                })}
              </div>
            </Section>

            <Section title={tr('overview.chart.bySource')}>
              {s.contacts.bySource.length === 0 ? (
                <Empty>{tr('contacts.empty')}</Empty>
              ) : (
                <ChartContainer config={srcConfig} className="h-48 w-full">
                  <BarChart data={s.contacts.bySource.slice(0, 8).map((x) => ({ ...x, source: sourceLabel(x.source, locale) }))} layout="vertical">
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
              title={tr('overview.urgentTitle', { count: s.tasks.today + s.tasks.overdue })}
              actions={<Button asChild size="sm" variant="ghost"><Link to={crmHref('tasks')}>{tr('overview.allTasks')}</Link></Button>}
            >
              {urgent.length === 0 ? (
                <Empty>{tr('overview.nothingDue')}</Empty>
              ) : (
                <ul className="space-y-1.5">
                  {urgent.map((x) => (
                    <li key={x.id} className="flex items-start gap-2 text-sm">
                      <Checkbox className="mt-0.5" checked={false} aria-label={tr('tasks.markDone')} onCheckedChange={() => done.mutate([x.id, { doneAt: new Date().toISOString() }])} />
                      <div className="min-w-0">
                        <p className="truncate">{x.title}</p>
                        <p className={`text-xs ${x.dueAt.slice(0, 10) < t ? 'text-destructive' : 'text-muted-foreground'}`}>
                          {x.dueAt.length > 10 ? dateTimeVi(x.dueAt, locale) : dateVi(x.dueAt, locale)}
                          {x.contactName && x.contactId && <> · <Link className="hover:underline" to={crmHref('customers', { id: x.contactId })}>{x.contactName}</Link></>}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title={tr('overview.recentContacts')} actions={<Button asChild size="sm" variant="ghost"><Link to={crmHref('customers')}>{tr('common.all')}</Link></Button>}>
              {(recent.data?.items ?? []).length === 0 ? (
                <Empty>{tr('contacts.empty')}</Empty>
              ) : (
                <ul className="space-y-1.5">
                  {recent.data!.items.map((c) => (
                    <li key={c.id} className="flex justify-between gap-2 text-sm">
                      <Link className="truncate hover:underline" to={crmHref('customers', { id: c.id })}>{c.name}</Link>
                      <span className="shrink-0 text-xs text-muted-foreground">{lifecycleLabel(c.lifecycle, locale)} · {dateVi(c.createdAt, locale)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title={tr('overview.closingSoon')} actions={<Button asChild size="sm" variant="ghost"><Link to={crmHref('pipeline')}>{tr('tab.pipeline')}</Link></Button>}>
              {closing.length === 0 ? (
                <Empty>{tr('overview.noClosing')}</Empty>
              ) : (
                <ul className="space-y-1.5">
                  {closing.map((d) => (
                    <li key={d.id} className="flex justify-between gap-2 text-sm">
                      <Link className="truncate hover:underline" to={crmHref('pipeline', { id: d.id })}>{d.title}</Link>
                      <span className={`shrink-0 text-xs ${d.expectedClose < t ? 'text-destructive' : 'text-muted-foreground'}`}>
                        {money(d.valueVnd, '—', locale)} · {dateVi(d.expectedClose, locale)}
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
