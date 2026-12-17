import { TrendingUp, Wallet, Receipt, BriefcaseBusiness, MessagesSquare, Bot } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from 'recharts'
import { Page, PageTitle } from '@/components/page-header'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { workspaceI18n } from '@/i18n/workspace'
import { api } from '@/lib/api'
import { intlLocale, useLocale } from '@/lib/i18n'
import { useSystemSummary } from '@/lib/system-summary'
import type { McOverview } from './types'
import { AgentsSection } from './agents-section'
import { BarList, Card, CardSkeleton, Empty, Kpi, Legend, Section, Segmented, num, vnd } from './parts'

type Period = '1' | '7' | '30'
const C = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)']
const PLAT: Record<string, string> = { facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok' }
const short = (d: string) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`
const axis = { tickLine: false, axisLine: false, tickMargin: 6, fontSize: 11 } as const

export function MissionControlPage() {
  const [period, setPeriod] = useState<Period>('7')
  const locale = useLocale()
  const t = workspaceI18n.useT()
  const sys = useSystemSummary()
  const q = useQuery({ queryKey: ['mission-control', period], queryFn: () => api<McOverview>(`/mission-control/overview?days=${period}`), refetchInterval: 30_000 })
  const d = q.data
  const label = period === '1' ? t('mc.periodLabel.today') : t('mc.periodLabel.days', { days: period })

  const fmtVnd = (n: number | null | undefined) => vnd(n, locale)
  const mon = (m: string) => new Date(`${m}-01`).toLocaleString(intlLocale(locale), { month: 'short' })

  const stageLabel = (s: string) => {
    const map: Record<string, string> = {
      working: t('mc.stage.working'),
      review: t('mc.stage.review'),
      approved: t('mc.stage.approved'),
      published: t('mc.stage.published'),
      ranked: t('mc.stage.ranked'),
      discarded: t('mc.stage.discarded'),
    }
    return map[s] ?? s
  }
  const statusLabel = (s: string) => {
    const map: Record<string, string> = {
      sent: t('mc.status.sent'),
      needs_approval: t('mc.status.needs_approval'),
      done: t('mc.status.done'),
      error: t('mc.status.error'),
    }
    return map[s] ?? s
  }
  const careLabel = (s: string) => {
    const map: Record<string, string> = {
      reply: t('mc.care.reply'),
      waiting: t('mc.care.waiting'),
      done: t('mc.care.done'),
    }
    return map[s] ?? s
  }

  const runsCfg = useMemo(
    () => ({ ok: { label: t('mc.chart.succeeded'), color: 'var(--chart-1)' }, fail: { label: t('mc.chart.failed'), color: 'var(--chart-3)' } }) satisfies ChartConfig,
    [t],
  )
  const finCfg = useMemo(
    () => ({ revenueVnd: { label: t('mc.chart.revenue'), color: 'var(--chart-1)' }, costVnd: { label: t('mc.chart.cost'), color: 'var(--chart-2)' } }) satisfies ChartConfig,
    [t],
  )
  const viewsCfg = useMemo(
    () => ({ views: { label: t('mc.chart.views'), color: 'var(--chart-5)' } }) satisfies ChartConfig,
    [t],
  )

  const fin = d?.finance
  const spark = (rows: number[] | undefined) => rows ?? []
  const runSpark = d?.ai.runsByDay.slice(-14).map((r) => r.ok + r.fail)
  const finSpark = fin?.monthly.map((m) => m.revenueVnd)
  const hasFin = !!fin && fin.monthly.some((m) => m.revenueVnd || m.costVnd)
  const crm = d?.crm
  const hasPipe = !!crm && crm.pipeline.some((p) => p.count > 0)
  const careTotal = d?.care.byStatus.reduce((a, s) => a + s.n, 0) ?? 0
  const needReply = d?.care.byStatus.find((s) => s.status === 'reply')?.n ?? 0
  const taskTotal = d?.ai.tasksByStatus.reduce((a, s) => a + s.n, 0) ?? 0
  const stageTotal = d?.content.byStage.reduce((a, s) => a + s.n, 0) ?? 0
  const followers = d?.social.platforms.reduce((a, p) => a + p.followers, 0) ?? 0
  const views = d?.social.platforms.reduce((a, p) => a + p.views, 0) ?? 0
  const agingTotal = d?.receivables?.buckets.reduce((a, b) => a + b.amountVnd, 0) ?? 0

  return (
    <Page wide>
      <PageTitle
        title={t('mc.title')}
        description={t('mc.description')}
        actions={<Segmented<Period> value={period} onChange={setPeriod} options={[{ id: '1', label: t('mc.period.1') }, { id: '7', label: t('mc.period.7') }, { id: '30', label: t('mc.period.30') }]} />}
      />

      {q.isError && <div className="mb-4 rounded-[14px] border border-warn-border bg-warn p-3 text-sm text-warn-foreground">{t('mc.loadError')}</div>}

      {/* KPI row */}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-3 min-[1500px]:grid-cols-6 xl:grid-cols-6">
        {!d ? Array.from({ length: 6 }, (_, i) => <CardSkeleton key={i} h={140} />) : (
          <>
            <Kpi icon={TrendingUp} label={t('mc.kpi.revenue')} value={hasFin ? fmtVnd(fin!.revenueVnd) : '—'} to="/accounting" spark={spark(finSpark)}
              sub={hasFin ? (fin!.revenuePrevMtdVnd != null ? t('mc.kpi.revenueVsSamePeriod', { amount: fmtVnd(fin!.revenuePrevMtdVnd) }) : t('mc.kpi.revenueVsLast', { amount: fmtVnd(fin!.revenuePrevVnd) })) : t('mc.kpi.noLedger')}
              delta={(() => { const base = fin?.revenuePrevMtdVnd ?? fin?.revenuePrevVnd ?? 0; return fin && base > 0 ? Math.round(((fin.revenueVnd - base) / base) * 100) : null })()} />
            <Kpi icon={Wallet} label={t('mc.kpi.cash')} value={fmtVnd(fin?.cashVnd)} to="/accounting" delta={fin?.cashChangePct} sub={fin?.cashVnd == null ? t('mc.kpi.setOpeningBalance') : fin.runwayMonths ? t('mc.kpi.runway', { months: fin.runwayMonths }) : t('mc.kpi.vs28Days')} />
            <Kpi icon={Receipt} label={t('mc.kpi.receivables')} value={fmtVnd(d.receivables?.totalVnd)} to="/accounting" sub={d.receivables?.overdueVnd ? t('mc.kpi.overdueAmount', { amount: fmtVnd(d.receivables.overdueVnd) }) : t('mc.kpi.nothingOverdue')} tone={d.receivables?.overdueVnd ? 'warn' : undefined} />
            <Kpi icon={BriefcaseBusiness} label={t('mc.kpi.openDeals')} value={fmtVnd(crm?.openValueVnd)} to="/crm" sub={t('mc.kpi.openDealsCount', { count: crm?.pipeline.filter((p) => p.kind === 'open').reduce((a, p) => a + p.count, 0) ?? 0 })} />
            <Kpi icon={MessagesSquare} label={t('mc.kpi.zaloReply')} value={String(needReply)} to="/care" tone={needReply ? 'warn' : undefined} sub={d.care.needsHuman ? t('mc.kpi.needHuman', { count: d.care.needsHuman }) : t('mc.kpi.chatsTracked', { count: careTotal })} />
            <Kpi icon={Bot} label={t('mc.kpi.botRuns')} value={String(period === '1' ? d.ai.runsToday : d.ai.runsInPeriod)} to="/runs" spark={runSpark} sub={d.ai.failedInPeriod ? t('mc.kpi.failedPeriod', { count: d.ai.failedInPeriod, period: label }) : label} />
          </>
        )}
      </div>

      <AgentsSection d={d} label={label} />

      <Section title={t('mc.sales.title')} hint={t('mc.sales.hint')}>
        {!d ? <><CardSkeleton /><CardSkeleton /></> : (
          <>
            <Card title={t('mc.sales.pipeline')} to="/crm" sub={t('mc.sales.weighted', { amount: fmtVnd(crm?.weightedValueVnd) })}>
              {hasPipe ? (
                <BarList rows={crm!.pipeline.filter((p) => p.kind === 'open').map((p) => ({ label: p.label, value: p.count, right: `${p.count} · ${fmtVnd(p.valueVnd)}` }))} />
              ) : <Empty text={t('mc.sales.noDeals')} to="/crm" cta={t('mc.sales.openCrm')} />}
            </Card>
            <Card title={t('mc.sales.results', { period: label })} to="/crm">
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                {[
                  [t('mc.sales.dealsWon'), String(crm?.wonInPeriod.count ?? 0), fmtVnd(crm?.wonInPeriod.valueVnd)],
                  [t('mc.sales.winRate'), crm?.winRate != null ? `${Math.round(crm.winRate * 100)}%` : '—', t('mc.sales.lostCount', { count: crm?.lostInPeriod.count ?? 0 })],
                  [t('mc.sales.newContacts'), String(crm?.contacts.newInPeriod ?? 0), t('mc.sales.totalCount', { count: crm?.contacts.total ?? 0 })],
                  [t('mc.sales.contractsSigned'), String(crm?.contracts.signedInPeriod ?? 0), fmtVnd(crm?.contracts.signedValueVnd)],
                  [t('mc.sales.collected'), fmtVnd(crm?.contracts.collectedInPeriodVnd), t('mc.sales.overdueCount', { count: crm?.contracts.overduePayments ?? 0 })],
                  [t('mc.sales.tasksDue'), String((crm?.tasks.overdue ?? 0) + (crm?.tasks.today ?? 0)), t('mc.sales.thisWeek', { count: crm?.tasks.upcoming7d ?? 0 })],
                ].map(([k, v, s]) => (
                  <div key={k} className="rounded-[10px] bg-inner p-3"><div className="text-muted-foreground">{k}</div><div className="mt-0.5 text-lg font-semibold text-foreground">{v}</div><div className="text-muted-foreground">{s}</div></div>
                ))}
              </div>
            </Card>
          </>
        )}
      </Section>

      <Section title={t('mc.care.title')} hint={t('mc.care.hint')}>
        {!d ? <><CardSkeleton /><CardSkeleton /></> : (
          <>
            <Card title={t('mc.care.byStatus')} to="/care" sub={t('mc.care.conversations', { count: careTotal })}>
              {careTotal ? (
                <div className="flex items-center gap-4">
                  <ChartContainer config={{}} className="aspect-square h-32 shrink-0">
                    <PieChart><Pie data={d.care.byStatus} dataKey="n" nameKey="status" innerRadius={38} outerRadius={60} strokeWidth={2} stroke="var(--card)">{d.care.byStatus.map((_, i) => <Cell key={i} fill={C[i % 5]} />)}</Pie></PieChart>
                  </ChartContainer>
                  <div className="flex-1"><Legend items={d.care.byStatus.map((s, i) => ({ label: careLabel(s.status), value: s.n, color: C[i % 5]! }))} /></div>
                </div>
              ) : <Empty text={t('mc.care.emptyChats')} to="/care" cta={t('mc.care.openCare')} />}
            </Card>
            <Card title={t('mc.care.aiHandles')} to="/care" sub={t('mc.care.flaggedHuman', { count: d.care.needsHuman })}>
              {d.care.byMode.length ? (
                <BarList color="var(--chart-2)" rows={d.care.byMode.map((m) => ({ label: m.mode === 'draft' ? t('mc.careMode.draft') : m.mode === 'auto' ? t('mc.careMode.auto') : t('mc.careMode.observe'), value: m.n }))} />
              ) : <Empty text={t('mc.care.noTracked')} />}
            </Card>
          </>
        )}
      </Section>

      <Section title={t('mc.mkt.title')} hint={t('mc.mkt.hint')}>
        {!d ? <><CardSkeleton /><CardSkeleton /><CardSkeleton /></> : (
          <>
            <Card title={t('mc.mkt.channels')} to="/social" sub={t('mc.mkt.channelsSub', { followers: num(followers), views: num(views), period: label })}>
              {d.social.platforms.length ? (
                <BarList color="var(--chart-5)" rows={d.social.platforms.map((p) => ({ label: `${PLAT[p.platform] ?? p.platform} (${p.channels})`, value: p.followers, right: t('mc.mkt.channelMetrics', { followers: num(p.followers), views: num(p.views), reach: num(p.reach) }) }))} />
              ) : <Empty text={t('mc.mkt.noChannels')} to="/connections" cta={t('mc.mkt.connectChannels')} />}
            </Card>
            <Card title={t('mc.mkt.viewsPerDay')} to="/social" sub={t('mc.mkt.allChannels')}>
              {d.social.viewsByDay.some((v) => v.views) ? (
                <ChartContainer config={viewsCfg} className="aspect-auto h-40 w-full">
                  <BarChart data={d.social.viewsByDay}><CartesianGrid vertical={false} /><XAxis dataKey="day" {...axis} tickFormatter={short} interval="preserveStartEnd" /><ChartTooltip content={<ChartTooltipContent labelFormatter={(l) => short(String(l))} />} /><Bar dataKey="views" fill="var(--color-views)" radius={4} /></BarChart>
                </ChartContainer>
              ) : <Empty text={t('mc.mkt.noViews')} />}
            </Card>
            <Card title={t('mc.mkt.contentByStage')} to="/content" sub={t('mc.mkt.jobsCount', { count: stageTotal })}>
              {stageTotal ? <BarList rows={d.content.byStage.map((s) => ({ label: stageLabel(s.stage), value: s.n }))} /> : <Empty text={t('mc.mkt.noContent')} to="/content" cta={t('mc.mkt.openContent')} />}
            </Card>
            <Card title={t('mc.mkt.dream100')} to="/content/dream100" sub={t('mc.mkt.dreamSub', { channels: d.content.dream.channels, videos: d.content.dream.videos })}>
              {d.content.dream.top.length ? (
                <ul className="space-y-2.5 text-xs">
                  {d.content.dream.top.map((v) => (
                    <li key={v.url} className="flex items-center gap-2"><span className="flex-1 truncate">{v.title}</span><span className="rounded-full bg-tint px-2 py-0.5 font-medium text-tint-foreground">{v.ratio ? `${v.ratio.toFixed(1)}x` : '—'}</span><span className="w-12 text-right tabular-nums text-muted-foreground">{num(v.views)}</span></li>
                  ))}
                </ul>
              ) : <Empty text={t('mc.mkt.noVideos')} to="/content/dream100" cta={t('mc.mkt.openDream')} />}
            </Card>
          </>
        )}
      </Section>

      <Section title={t('mc.fin.title')} hint={t('mc.fin.hint')}>
        {!d ? <><CardSkeleton /><CardSkeleton /></> : (
          <>
            <Card title={t('mc.fin.revVsCost')} to="/accounting" sub={hasFin ? t('mc.fin.profitMonth', { amount: fmtVnd(fin!.profitVnd) }) : undefined} className="[grid-column:span_1]">
              {hasFin ? (
                <ChartContainer config={finCfg} className="aspect-auto h-44 w-full">
                  <BarChart data={fin!.monthly} barGap={2}><CartesianGrid vertical={false} /><XAxis dataKey="month" {...axis} tickFormatter={mon} /><YAxis hide /><ChartTooltip content={<ChartTooltipContent formatter={(v) => fmtVnd(Number(v))} labelFormatter={(l) => mon(String(l))} />} /><Bar dataKey="revenueVnd" fill="var(--color-revenueVnd)" radius={4} /><Bar dataKey="costVnd" fill="var(--color-costVnd)" radius={4} /></BarChart>
                </ChartContainer>
              ) : <Empty text={t('mc.fin.emptyLedger')} to="/accounting" cta={t('mc.fin.openAccounting')} />}
            </Card>
            <Card title={t('mc.fin.aging')} to="/accounting" sub={fmtVnd(d.receivables?.totalVnd)}>
              {agingTotal > 0 ? <BarList color="var(--chart-3)" rows={d.receivables!.buckets.map((b) => ({ label: b.label, value: b.amountVnd, right: `${fmtVnd(b.amountVnd)} · ${b.count}` }))} /> : <Empty text={t('mc.fin.noUnpaid')} to="/crm" cta={t('mc.sales.openCrm')} />}
            </Card>
          </>
        )}
      </Section>

      <Section title={t('mc.ai.title')} hint={t('mc.ai.hint', { period: label })}>
        {!d ? <><CardSkeleton /><CardSkeleton /><CardSkeleton /></> : (
          <>
            <Card title={t('mc.ai.runsPerDay')} to="/runs" sub={t('mc.ai.runsSub', { runs: d.ai.runsInPeriod, failed: d.ai.failedInPeriod })}>
              {d.ai.runsByDay.some((r) => r.ok + r.fail) ? (
                <ChartContainer config={runsCfg} className="aspect-auto h-44 w-full">
                  <BarChart data={d.ai.runsByDay.slice(-14)}><CartesianGrid vertical={false} /><XAxis dataKey="day" {...axis} tickFormatter={short} interval="preserveStartEnd" /><ChartTooltip content={<ChartTooltipContent labelFormatter={(l) => short(String(l))} />} /><Bar dataKey="ok" stackId="a" fill="var(--color-ok)" radius={[0, 0, 4, 4]} /><Bar dataKey="fail" stackId="a" fill="var(--color-fail)" radius={[4, 4, 0, 0]} /></BarChart>
                </ChartContainer>
              ) : <Empty text={t('mc.ai.noRuns')} />}
            </Card>
            <Card title={t('mc.ai.tasksByStatus')} to="/runs" sub={t('mc.ai.tasksCount', { count: taskTotal })}>
              {taskTotal ? (
                <div className="flex items-center gap-4">
                  <ChartContainer config={{}} className="aspect-square h-32 shrink-0">
                    <PieChart><Pie data={d.ai.tasksByStatus} dataKey="n" nameKey="status" innerRadius={38} outerRadius={60} strokeWidth={2} stroke="var(--card)">{d.ai.tasksByStatus.map((_, i) => <Cell key={i} fill={C[i % 5]} />)}</Pie></PieChart>
                  </ChartContainer>
                  <div className="flex-1"><Legend items={d.ai.tasksByStatus.map((s, i) => ({ label: statusLabel(s.status), value: s.n, color: C[i % 5]! }))} /></div>
                </div>
              ) : <Empty text={t('mc.ai.noTasks')} to="/bot-city" cta={t('mc.ai.openBotCity')} />}
            </Card>
            <Card title={t('mc.ai.busiestBots')} to="/bot-city" sub={label}>
              {d.ai.topBots.length ? <BarList color="var(--chart-4)" rows={d.ai.topBots.map((b) => ({ label: b.name, value: b.runs }))} /> : <Empty text={t('mc.ai.noActivity')} />}
            </Card>
          </>
        )}
      </Section>

      <Section title={t('mc.sys.title')} hint={t('mc.sys.hint')}>
        {!d ? <><CardSkeleton /><CardSkeleton /></> : (
          <>
            <Card title={t('mc.sys.connections')} to="/connections" sub={t('mc.sys.connectedOf', { connected: sys.connected, total: sys.total })}>
              <ul className="space-y-2 text-xs">
                {sys.services.slice(0, 7).map((s) => (
                  <li key={s.id} className="flex items-center gap-2"><span className={`size-2 rounded-full ${s.state === 'ok' ? 'bg-emerald-500' : s.state === 'warn' ? 'bg-amber-500' : 'bg-muted-foreground/40'}`} /><span className="flex-1 truncate">{s.name}</span><span className="text-muted-foreground">{s.detail}</span></li>
                ))}
              </ul>
            </Card>
            <Card title={t('mc.sys.kb')} to="/brain" sub={t('mc.sys.secondBrain')}>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-[10px] bg-inner p-3"><div className="text-muted-foreground">{t('mc.sys.notes')}</div><div className="mt-0.5 text-lg font-semibold">{num(d.brain.notes)}</div></div>
                <div className="rounded-[10px] bg-inner p-3"><div className="text-muted-foreground">{t('mc.sys.vaults')}</div><div className="mt-0.5 text-lg font-semibold">{d.brain.folders}</div></div>
              </div>
            </Card>
            <Card title={t('mc.sys.subs')} to="/settings" sub={t('mc.sys.monthlySpend')}>
              {d.subscriptions.count ? (
                <div><div className="text-2xl font-semibold">${d.subscriptions.monthlyUsd.toLocaleString(intlLocale(locale))}<span className="text-sm font-normal text-muted-foreground">{t('mc.sys.perMonth')}</span></div><div className="mt-1 text-xs text-muted-foreground">{t('mc.sys.servicesCount', { count: d.subscriptions.count })}</div></div>
              ) : <Empty text={t('mc.sys.noSubs')} to="/settings" cta={t('mc.sys.addSubs')} />}
            </Card>
          </>
        )}
      </Section>
    </Page>
  )
}
