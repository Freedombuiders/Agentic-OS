// Thẻ "Biểu đồ hiệu suất" (lưới 2×2, chồng kỳ trước) và thẻ "Video gần đây" của Tổng quan kênh.
import { useId, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import { Info, Play } from 'lucide-react'
import type { ChannelDashboard } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/components/ui/chart'
import { Switch } from '@/components/ui/switch'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { intlLocale, useLocale } from '@/lib/i18n'
import { marketingI18n } from '@/i18n/marketing'
import { fmtAgo, fmtCompact, fmtInt } from './marketing-api'
import { platformName } from './marketing-api'
import { Empty, SectionCard } from './overview-parts'

type DayPost = ChannelDashboard['dayPosts'][number]
interface Row { i: number; day: string; cur: number | null; prevDay: string | null; prev: number | null; post: DayPost | null; prevPost: DayPost | null }

const cumulative = (xs: Array<number | null>): Array<number | null> => {
  let acc = 0; let seen = false
  return xs.map((x) => { if (x !== null) { acc += x; seen = true } return seen ? acc : null })
}
const forwardFill = (xs: Array<number | null>): Array<number | null> => {
  let last: number | null = null
  return xs.map((x) => { if (x !== null) last = x; return last })
}

function useDayLabel() {
  const locale = useLocale()
  return (d: string | null) => d ? new Date(`${d}T12:00:00Z`).toLocaleDateString(intlLocale(locale), { month: 'short', day: 'numeric', timeZone: 'UTC' }) : ''
}

function buildRows(cur: Array<number | null>, prev: Array<number | null>, days: string[], prevDays: string[], posts: Map<string, DayPost>): Row[] {
  return days.map((day, i) => ({ i, day, cur: cur[i] ?? null, prevDay: prevDays[i] ?? null, prev: prev[i] ?? null, post: posts.get(day) ?? null, prevPost: posts.get(prevDays[i] ?? '') ?? null }))
}

function PostLine({ p }: { p: DayPost }) {
  return (
    <div className="mt-1.5 flex items-center gap-2 border-t pt-1.5">
      <span className="relative block aspect-[9/16] w-7 shrink-0 overflow-hidden rounded bg-muted">
        {p.thumbnailUrl ? <img src={p.thumbnailUrl} alt="" className="size-full object-cover" /> : <Play className="absolute inset-0 m-auto size-3 text-muted-foreground" />}
      </span>
      <span className="line-clamp-2 min-w-0 max-w-[12rem] break-words text-xs leading-snug">{p.title}</span>
    </div>
  )
}

function ChartTip({ active, payload, showPrev, label, fmtDay }: { active?: boolean; payload?: ReadonlyArray<{ payload?: Row }>; showPrev: boolean; label: string; fmtDay: (d: string | null) => string }) {
  const t = marketingI18n.useT()
  const r = payload?.[0]?.payload
  if (!active || !r) return null
  return (
    <div className="grid min-w-36 gap-0.5 rounded-lg border bg-background px-2.5 py-1.5 text-xs shadow-xl">
      <div className="flex items-center justify-between gap-4"><span className="text-muted-foreground">{fmtDay(r.day)}</span><b className="tabular-nums">{r.cur === null ? '—' : fmtInt(r.cur)}</b></div>
      {r.post ? <PostLine p={r.post} /> : null}
      {showPrev ? (
        <>
          <div className="mt-1 flex items-center justify-between gap-4 text-muted-foreground"><span>{t('overview.charts.prevShort', { date: fmtDay(r.prevDay) })}</span><b className="tabular-nums">{r.prev === null ? '—' : fmtInt(r.prev)}</b></div>
          {r.prevPost ? <PostLine p={r.prevPost} /> : null}
        </>
      ) : null}
      <span className="sr-only">{label}</span>
    </div>
  )
}

function MiniChart({ title, kind, rows, showPrev, open, empty }: { title: string; kind: 'bar' | 'line'; rows: Row[]; showPrev: boolean; open: (id: string) => void; empty: boolean }) {
  const t = marketingI18n.useT()
  const fmtDay = useDayLabel()
  const uid = useId().replace(/:/g, '')
  const cfg = { cur: { label: title, color: 'var(--chart-1)' }, prev: { label: t('overview.charts.prev'), color: 'var(--muted-foreground)' } } satisfies ChartConfig
  const common = (
    <>
      <CartesianGrid vertical={false} />
      <XAxis dataKey="i" tickLine={false} axisLine={false} minTickGap={24} tickFormatter={(i: number) => fmtDay(rows[i]?.day ?? null)} />
      <YAxis width={40} tickLine={false} axisLine={false} tickFormatter={(v: number) => fmtCompact(v)} />
      <ChartTooltip cursor={{ strokeOpacity: 0.3 }} content={(p) => <ChartTip active={p.active} payload={p.payload as ReadonlyArray<{ payload?: Row }>} showPrev={showPrev} label={title} fmtDay={fmtDay} />} />
    </>
  )
  const hatch = `hatch-${uid}`
  return (
    <div className="min-w-0">
      <h4 className="mb-1 text-sm font-medium">{title}</h4>
      {empty ? <Empty>{t('overview.daily.empty')}</Empty> : (
        <div role="img" aria-label={t('overview.charts.aria', { title })}>
          <ChartContainer config={cfg} className="h-44 w-full">
            {kind === 'bar' ? (
              <BarChart data={rows} margin={{ left: 0, right: 8, top: 4 }} barGap={1}>
                <defs><pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--muted)" /><line x1="0" y1="0" x2="0" y2="6" stroke="var(--muted-foreground)" strokeOpacity={0.5} strokeWidth={2} /></pattern></defs>
                {common}
                {showPrev ? <Bar isAnimationActive={false} dataKey="prev" fill={`url(#${hatch})`} radius={[3, 3, 0, 0]} /> : null}
                <Bar isAnimationActive={false} dataKey="cur" fill="var(--color-cur)" radius={[3, 3, 0, 0]} cursor="pointer"
                  onClick={(d: { payload?: Row }) => { const id = d.payload?.post?.postId; if (id) open(id) }} />
              </BarChart>
            ) : (
              <LineChart data={rows} margin={{ left: 0, right: 8, top: 4 }}>
                {common}
                {showPrev ? <Line isAnimationActive={false} dataKey="prev" type="monotone" stroke="var(--muted-foreground)" strokeDasharray="4 4" strokeWidth={2} dot={false} connectNulls /> : null}
                <Line isAnimationActive={false} dataKey="cur" type="monotone" stroke="var(--color-cur)" strokeWidth={2} dot={false} connectNulls />
              </LineChart>
            )}
          </ChartContainer>
        </div>
      )}
    </div>
  )
}

export function PerformanceCharts({ d, views, open, description }: { d: ChannelDashboard; views: boolean; open: (id: string) => void; description?: string }) {
  const t = marketingI18n.useT()
  const [showPrev, setShowPrev] = useState(false)
  const switchId = useId()
  const days = useMemo(() => d.reachDaily.map((x) => x.day), [d.reachDaily])
  const prevDays = useMemo(() => d.reachDailyPrev.map((x) => x.day), [d.reachDailyPrev])
  const posts = useMemo(() => new Map(d.dayPosts.map((p) => [p.day, p])), [d.dayPosts])
  const m = useMemo(() => {
    const reach = d.reachDaily.map((x) => x.reach); const reachP = d.reachDailyPrev.map((x) => x.reach)
    const fol = d.followsDaily.map((x) => x.newFollows); const folP = d.followsDailyPrev.map((x) => x.newFollows)
    const hasFollowers = d.followsDaily.some((x) => x.followers !== null)
    const cumFol = hasFollowers ? forwardFill(d.followsDaily.map((x) => x.followers)) : cumulative(fol)
    const cumFolP = hasFollowers ? forwardFill(d.followsDailyPrev.map((x) => x.followers)) : cumulative(folP)
    return {
      reach: buildRows(reach, reachP, days, prevDays, posts), cumReach: buildRows(cumulative(reach), cumulative(reachP), days, prevDays, new Map()),
      fol: buildRows(fol, folP, days, prevDays, new Map()), cumFol: buildRows(cumFol, cumFolP, days, prevDays, new Map()),
      noReach: !reach.some((x) => x !== null), noFol: !fol.some((x) => x !== null), noCumFol: !cumFol.some((x) => x !== null),
    }
  }, [d, days, prevDays, posts])
  const metric = views ? t('overview.kpi.views') : t('overview.kpi.reach')
  return (
    <SectionCard title={t('overview.charts.title')} description={description}
      action={
        <label htmlFor={switchId} className="flex shrink-0 cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <Switch id={switchId} size="sm" checked={showPrev} onCheckedChange={setShowPrev} aria-label={t('overview.charts.showPrev')} />
          {t('overview.charts.showPrev')}
        </label>
      }>
      <div className="grid gap-x-4 gap-y-5 md:grid-cols-2">
        <MiniChart title={views ? t('overview.viewsPerDay') : t('overview.reachPerDay')} kind="bar" rows={m.reach} showPrev={showPrev} open={open} empty={m.noReach} />
        <MiniChart title={t('overview.charts.cumulative', { metric })} kind="line" rows={m.cumReach} showPrev={showPrev} open={open} empty={m.noReach} />
        <MiniChart title={t('overview.newFollowsPerDay')} kind="bar" rows={m.fol} showPrev={showPrev} open={open} empty={m.noFol} />
        <MiniChart title={t('overview.charts.cumFollowers')} kind="line" rows={m.cumFol} showPrev={showPrev} open={open} empty={m.noCumFol} />
      </div>
    </SectionCard>
  )
}

export function RecentVideos({ d, open }: { d: ChannelDashboard; open: (id: string) => void }) {
  const t = marketingI18n.useT()
  const note = t('overview.recent.note')
  return (
    <SectionCard title={t('overview.recent.title')}
      description={undefined}
      action={null}>
      <div className="-mt-1 mb-2 flex items-center gap-1 text-xs text-muted-foreground">
        <span>{note}</span>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild><button type="button" aria-label={t('overview.recent.info')} className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"><Info className="size-3.5" /></button></TooltipTrigger>
            <TooltipContent className="max-w-60">{t('overview.recent.infoText')}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
      {d.recent.length === 0 ? <Empty>{t('overview.recent.empty')}</Empty> : (
        <ol className="space-y-1">
          {d.recent.map((r, k) => {
            const young = r.ageHours < 48 || r.value48h === null
            const value = young ? r.current : r.value48h
            const platform = d.page.channelId.split(':')[0] ?? ''
            return (
              <li key={r.postId}>
                <button type="button" onClick={() => open(r.postId)} className="flex w-full min-w-0 items-center gap-2.5 rounded-[10px] p-1.5 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="w-4 shrink-0 text-center text-xs tabular-nums text-muted-foreground">{k + 1}</span>
                  <span className="relative block aspect-[9/16] w-9 shrink-0 overflow-hidden rounded-md bg-muted">
                    {r.thumbnailUrl ? <img src={r.thumbnailUrl} alt="" loading="lazy" className="size-full object-cover" /> : <Play className="absolute inset-0 m-auto size-3.5 text-muted-foreground" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-sm font-medium">{r.title || t('common.noContent')}</span>
                      {r.isNewest ? <Badge variant="secondary" className="shrink-0 bg-primary/15 text-primary">{t('overview.recent.newest')}</Badge> : null}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{platformName(platform)} · {fmtAgo(r.publishedAt)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <b className="block text-sm tabular-nums">{fmtCompact(value)}</b>
                    {young && value !== null ? <span className="block text-[10px] text-muted-foreground">{t('overview.recent.soFar')}</span> : null}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </SectionCard>
  )
}
