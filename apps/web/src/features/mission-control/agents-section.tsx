// Mission Control › Hiệu quả agent: tổng quan, bảng xếp hạng từng agent, tỷ lệ thành công theo ngày.
import { useMemo } from 'react'
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { workspaceI18n } from '@/i18n/workspace'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { McAgent, McOverview } from './types'
import { Card, CardSkeleton, Empty, Section, num, vnd } from './parts'

const C = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)']
const short = (d: string) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`
const pct = (r: number | null | undefined) => (r == null ? '—' : `${Math.round(r * 1000) / 10}%`)
const initials = (n: string) => n.split(/[\s-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')

function Delta({ cur, prev, points }: { cur: number | null; prev: number | null; points?: string }) {
  if (cur == null || prev == null || (!points && prev === 0)) return null
  const d = points ? Math.round((cur - prev) * 1000) / 10 : Math.round(((cur - prev) / prev) * 100)
  if (!Number.isFinite(d)) return null
  return (
    <span className={cn('rounded-full px-1.5 py-px text-[11px] font-medium', d >= 0 ? 'bg-ok text-ok-foreground' : 'bg-warn text-warn-foreground')}>
      {d >= 0 ? '+' : ''}{d}{points ?? '%'}
    </span>
  )
}

function Tile({ label, value, sub, delta, accent }: { label: string; value: string; sub: string; delta?: React.ReactNode; accent?: boolean }) {
  return (
    <div className={cn('rounded-[12px] bg-inner p-3.5', accent && 'bg-gradient-to-br from-violet-500/15 to-fuchsia-500/10 ring-1 ring-violet-500/25')}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="text-[22px] font-semibold leading-none tracking-tight">{value}</span>
        {delta}
      </div>
      <div className="mt-1.5 truncate text-xs text-muted-foreground">{sub}</div>
    </div>
  )
}

export function AgentsSection({ d, label }: { d: McOverview | undefined; label: string }) {
  const t = workspaceI18n.useT()
  const locale = useLocale()
  const fmt = (n: number | null | undefined) => vnd(n, locale)
  const cfg = useMemo(() => ({ rate: { label: t('mc.ag.success'), color: 'var(--chart-1)' } }) satisfies ChartConfig, [t])

  const ago = (s: string | null) => {
    if (!s) return '—'
    const m = Math.max(0, Math.round((Date.now() - new Date(s.replace(' ', 'T')).getTime()) / 60000))
    if (m < 1) return t('mc.ag.justNow')
    if (m < 60) return t('mc.ag.minAgo', { n: m })
    if (m < 60 * 24) return t('mc.ag.hAgo', { n: Math.round(m / 60) })
    return t('mc.ag.dAgo', { n: Math.round(m / 1440) })
  }
  const hours = (min: number) => t('mc.ag.hours', { h: num(Math.round(min / 60)) })

  const a = d?.agents
  const s = a?.summary
  const list = a?.list ?? []
  const maxRuns = Math.max(1, ...list.map((x) => x.runs))
  const series = s?.successByDay.filter((x) => x.rate != null) ?? []
  const minRate = series.length ? Math.max(0, Math.floor(Math.min(...series.map((x) => x.rate!)) / 5) * 5 - 5) : 0

  return (
    <Section title={t('mc.ag.title')} hint={t('mc.ag.hint', { period: label })}>
      {!d ? <><CardSkeleton h={120} /><CardSkeleton /></> : !a || !list.length ? (
        <Card title={t('mc.ag.board')} to="/bot-city"><Empty text={t('mc.ag.none')} to="/bot-city" cta={t('mc.ai.openBotCity')} /></Card>
      ) : (
        <>
          <div className="grid gap-2.5 [grid-column:1/-1] grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
            <Tile label={t('mc.ag.won')} value={fmt(s!.wonVnd)} accent sub={t('mc.ag.wonSub', { count: s!.wonCount, pipeline: fmt(s!.openVnd) })} />
            <Tile label={t('mc.ag.saved')} value={hours(s!.minutesSaved)} accent sub={t('mc.ag.savedSub', { amount: fmt(s!.valueSavedVnd) })} />
            <Tile label={t('mc.ag.success')} value={pct(s!.successRate)} sub={t('mc.ag.successSub', { runs: num(s!.runs) })} delta={<Delta cur={s!.successRate} prev={s!.prevSuccessRate} points={t('mc.ag.pts')} />} />
            <Tile label={t('mc.ag.tasks')} value={`${s!.tasksDone}/${s!.tasksTotal}`} sub={t('mc.ag.tasksSub', { pct: s!.tasksTotal ? Math.round((s!.tasksDone / s!.tasksTotal) * 100) : 0 })} />
            <Tile label={t('mc.ag.active')} value={String(s!.active)} sub={t('mc.ag.activeSub', { total: s!.total })} delta={<Delta cur={s!.runs} prev={s!.prevRuns} />} />
          </div>

          <Card title={t('mc.ag.board')} to="/bot-city" sub={t('mc.ag.boardSub', { rate: fmt(s!.hourlyVnd) })} className="[grid-column:1/-1]">
            <div className="-mx-1 overflow-x-auto">
              <table className="w-full min-w-[820px] text-xs">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    {(['agent', 'runs', 'success', 'tasks', 'won', 'pipeline', 'saved', 'last'] as const).map((k, i) => (
                      <th key={k} className={cn('px-2 pb-2 font-medium', i > 0 && 'text-right', k === 'success' && 'w-40 text-left')}>{t(`mc.ag.col.${k}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list.map((x, i) => <Row key={x.id} x={x} i={i} maxRuns={maxRuns} fmt={fmt} ago={ago} hours={hours} pausedLabel={t('mc.ag.paused')} dealsLabel={(n) => t('mc.ag.deals', { count: n })} />)}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title={t('mc.ag.successByDay')} to="/runs" sub={t('mc.ag.successByDaySub')} className="[grid-column:1/-1]">
            {series.length > 1 ? (
              <ChartContainer config={cfg} className="aspect-auto h-44 w-full">
                <AreaChart data={series} margin={{ left: 0, right: 8, top: 6 }}>
                  <defs>
                    <linearGradient id="mc-ag-rate" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={6} fontSize={11} tickFormatter={short} interval="preserveStartEnd" />
                  <YAxis domain={[minRate, 100]} tickLine={false} axisLine={false} width={36} fontSize={11} tickFormatter={(v) => `${v}%`} />
                  <ChartTooltip content={<ChartTooltipContent labelFormatter={(l) => short(String(l))} formatter={(v) => `${v}%`} />} />
                  <Area dataKey="rate" type="monotone" stroke="var(--chart-1)" strokeWidth={2} fill="url(#mc-ag-rate)" isAnimationActive={false} />
                </AreaChart>
              </ChartContainer>
            ) : <Empty text={t('mc.ai.noRuns')} />}
          </Card>
        </>
      )}
    </Section>
  )
}

function Row({ x, i, maxRuns, fmt, ago, hours, pausedLabel, dealsLabel }: {
  x: McAgent; i: number; maxRuns: number; fmt: (n: number) => string; ago: (s: string | null) => string; hours: (m: number) => string; pausedLabel: string; dealsLabel: (n: number) => string
}) {
  const rate = x.successRate ?? 0
  return (
    <tr className="border-t">
      <td className="px-2 py-2.5">
        <div className="flex items-center gap-2.5">
          <span className="relative flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white" style={{ background: C[i % C.length] }}>
            {initials(x.name)}
            {x.runs > 0 && !x.paused && <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-card bg-emerald-500" />}
          </span>
          <div className="min-w-0">
            <div className="truncate font-medium text-foreground">{x.name}</div>
            {x.paused && <div className="text-[11px] text-muted-foreground">{pausedLabel}</div>}
          </div>
        </div>
      </td>
      <td className="px-2 text-right tabular-nums">
        <div className="font-medium">{num(x.runs)}</div>
        <div className="ml-auto mt-1 h-1 w-14 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-[var(--chart-4)]" style={{ width: `${(x.runs / maxRuns) * 100}%` }} /></div>
      </td>
      <td className="px-2">
        <div className="flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
            <div className={cn('h-full rounded-full', rate >= 0.95 ? 'bg-emerald-500' : rate >= 0.9 ? 'bg-[var(--chart-1)]' : 'bg-amber-500')} style={{ width: `${rate * 100}%` }} />
          </div>
          <span className="w-11 text-right tabular-nums">{pct(x.successRate)}</span>
        </div>
      </td>
      <td className="px-2 text-right tabular-nums">{x.tasks.done}<span className="text-muted-foreground">/{x.tasks.total}</span></td>
      <td className="px-2 text-right tabular-nums">{x.wonVnd ? <span className="font-semibold text-foreground">{fmt(x.wonVnd)}</span> : <span className="text-muted-foreground">—</span>}{x.wonCount > 0 && <div className="text-[11px] text-muted-foreground">{dealsLabel(x.wonCount)}</div>}</td>
      <td className="px-2 text-right tabular-nums">{x.openVnd ? fmt(x.openVnd) : <span className="text-muted-foreground">—</span>}</td>
      <td className="px-2 text-right tabular-nums"><div>{hours(x.minutesSaved)}</div><div className="text-[11px] text-muted-foreground">{fmt(x.valueSavedVnd)}</div></td>
      <td className="px-2 text-right text-muted-foreground">{ago(x.lastAt)}</td>
    </tr>
  )
}
