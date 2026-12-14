// /kol/:id?tab=growth: số tăng trưởng của KOL, gộp từ kênh của các thương hiệu dùng KOL này.
// Bố cục mượn tab Growth của Freedom OS: thẻ KPI so kỳ trước, xu hướng theo ngày, người theo dõi từng kênh,
// phân bổ nền tảng/định dạng, bài nổi bật, giờ đăng tốt nhất.
import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import {
  Activity, ArrowDown, ArrowUp, BarChart3, Clock, ExternalLink, Eye, Film, Layers, LineChart, Newspaper, Radio, RefreshCw, Share2, Trophy, Users, Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { KOL_GROWTH_PERIODS, type KolGrowthDto } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Skeleton } from '@/components/ui/skeleton'
import { kolI18n } from '@/i18n/kol'
import { api } from '@/lib/api'
import { intlLocale, useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { PlatformChip } from '@/features/channels/channel-ui'
import { fmtAgo, fmtCompact, fmtInt } from '@/features/marketing/marketing-api'
import { followerChange, followerDailyTotal, followerTotals, momentum, pctChange, sortPosts, useKolGrowth, type PostSortKey } from './kol-api'

type T = ReturnType<typeof kolI18n.useT>
type TrendMetric = 'views' | 'reach' | 'engagements' | 'followsGained' | 'posts'
const TREND_METRICS: TrendMetric[] = ['views', 'reach', 'engagements', 'followsGained', 'posts']
const COLOR: Record<TrendMetric | 'followers' | 'interactions' | 'er' | 'videos' | 'shares', string> = {
  followers: 'var(--chart-5)', views: 'var(--chart-1)', reach: 'var(--chart-2)', interactions: 'var(--chart-3)', engagements: 'var(--chart-3)',
  er: 'var(--chart-4)', posts: 'var(--chart-5)', videos: 'var(--chart-2)', shares: 'var(--chart-4)', followsGained: 'var(--chart-5)',
}
const pct = (r: number | null, digits = 1) => (r === null ? '—' : `${(r * 100).toFixed(digits)}%`)

// ── mảnh dùng chung ───────────────────────────────────────────────────

function Panel({ title, icon, aside, children, className }: { title: string; icon: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={cn('gap-3.5 p-4 md:p-5', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold"><span className="text-muted-foreground [&_svg]:size-4">{icon}</span>{title}</h2>
        {aside && <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">{aside}</div>}
      </div>
      {children}
    </Card>
  )
}

function Delta({ value, title }: { value: number | null; title?: string }) {
  if (value === null || !Number.isFinite(value)) return <span className="text-xs text-muted-foreground" title={title}>—</span>
  const up = value >= 0
  return (
    <span title={title} className={cn('inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums', up ? 'bg-ok/15 text-ok-foreground' : 'bg-destructive/10 text-destructive')}>
      {up ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}{Math.abs(value * 100).toFixed(Math.abs(value) < 0.1 ? 1 : 0)}%
    </span>
  )
}

/** Đường nhỏ trong thẻ KPI (SVG thuần, không trục). */
function Sparkline({ values, color, height = 32 }: { values: number[]; color: string; height?: number }) {
  if (values.length < 2 || values.every((v) => v === values[0])) return <div style={{ height }} />
  const max = Math.max(...values); const min = Math.min(...values); const span = max - min || 1
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 100, height - 2 - ((v - min) / span) * (height - 4)] as const)
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ')
  return (
    <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }} aria-hidden>
      <path d={`${line} L100,${height} L0,${height} Z`} fill={color} opacity={0.12} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function Bar({ ratio, color }: { ratio: number; color: string }) {
  return <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(1, ratio)) * 100}%`, background: color }} /></div>
}

function Kpi({ label, icon, color, value, delta, deltaTitle, spark, foot }: { label: string; icon: ReactNode; color: string; value: string; delta: number | null; deltaTitle: string; spark: number[]; foot: ReactNode }) {
  return (
    <Card className="gap-1.5 overflow-hidden p-3.5 pb-0">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><span className="[&_svg]:size-3.5" style={{ color }}>{icon}</span>{label}</span>
        <Delta value={delta} title={deltaTitle} />
      </div>
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      <div className="truncate text-[11px] text-muted-foreground">{foot}</div>
      <div className="-mx-3.5"><Sparkline values={spark} color={color} /></div>
    </Card>
  )
}

// ── tab ───────────────────────────────────────────────────────────────

export function KolGrowthTab({ kolId }: { kolId: string }) {
  const t = kolI18n.useT()
  const [days, setDays] = useState<number>(30)
  const [live, setLive] = useState(true)
  const q = useKolGrowth(kolId, days, live)
  const g = q.data
  const sync = useMutation({
    mutationFn: () => api('/marketing/insights/sync', { method: 'POST' }),
    onSuccess: () => { toast.success(t('kg.syncStarted')); setTimeout(() => void q.refetch(), 90_000) },
    onError: (e: Error) => toast.error(e.message),
  })
  const hasPosts = !!g && (g.totals.posts > 0 || g.channels.some((c) => c.followers !== null))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <div role="group" aria-label={t('kg.period')} className="inline-flex rounded-[10px] border bg-muted p-[3px]">
          {KOL_GROWTH_PERIODS.map((d) => (
            <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}
              className={cn('rounded-[8px] px-3 py-1 text-sm transition-colors', days === d ? 'bg-card font-medium shadow-xs' : 'text-muted-foreground hover:text-foreground')}>
              {t('kg.days', { n: d })}
            </button>
          ))}
        </div>
        <button type="button" aria-pressed={live} title={live ? t('kg.liveTitle') : t('kg.pausedTitle')} onClick={() => setLive((v) => !v)}
          className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-wide', live ? 'border-ok/40 text-ok-foreground' : 'text-muted-foreground')}>
          <span className={cn('size-2 rounded-full', live ? 'animate-pulse bg-ok' : 'bg-muted-foreground')} />{live ? t('kg.live') : t('kg.paused')}
        </button>
        {g?.updatedAt && <span className="text-xs text-muted-foreground">{t('kg.updated', { ago: fmtAgo(g.updatedAt) })}</span>}
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" disabled={sync.isPending} onClick={() => sync.mutate()}><Radio aria-hidden />{t('kg.sync')}</Button>
          <Button variant="outline" size="sm" onClick={() => void q.refetch()}><RefreshCw aria-hidden className={cn(q.isFetching && 'animate-spin')} />{t('kg.refresh')}</Button>
        </div>
      </div>

      {q.isPending && <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-28" />)}</div>}
      {q.isError && <Card className="p-6 text-sm text-destructive">{q.error.message}</Card>}
      {g && <Setup g={g} t={t} />}
      {g && g.channels.length > 0 && (
        <>
          <KpiGrid g={g} t={t} />
          {hasPosts && (
            <>
              <TrendPanel g={g} t={t} />
              <FollowersPanel g={g} t={t} />
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
                <PlatformPanel g={g} t={t} className="xl:col-span-3" />
                <FormatPanel g={g} t={t} className="xl:col-span-2" />
              </div>
              <TopPostsPanel g={g} t={t} />
              <HoursPanel g={g} t={t} />
            </>
          )}
        </>
      )}
    </div>
  )
}

/** KOL chưa gắn thương hiệu, hoặc thương hiệu chưa gắn kênh: chỉ cách làm. */
function Setup({ g, t }: { g: KolGrowthDto; t: T }) {
  if (!g.brands.length) return (
    <Card className="items-start gap-3 p-6">
      <LineChart className="size-5 text-muted-foreground" />
      <h3 className="font-semibold">{t('kg.noBrand.title')}</h3>
      <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">{t('kg.noBrand.body', { name: g.kol.name })}</p>
      <Button asChild><Link to="/brands">{t('kg.noBrand.cta')}</Link></Button>
    </Card>
  )
  if (!g.channels.length) return (
    <Card className="items-start gap-3 p-6">
      <Radio className="size-5 text-muted-foreground" />
      <h3 className="font-semibold">{t('kg.noChannel.title')}</h3>
      <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">{t('kg.noChannel.body', { brands: g.brands.map((b) => b.name).join(', ') })}</p>
      <Button asChild><Link to={`/brands?tab=brands&brand=${encodeURIComponent(g.brands[0]!.id)}&step=6`}>{t('kg.noChannel.cta')}</Link></Button>
    </Card>
  )
  return null
}

function KpiGrid({ g, t }: { g: KolGrowthDto; t: T }) {
  const c = g.totals; const p = g.previous
  const fol = followerTotals(g.channels)
  const folSpark = useMemo(() => followerDailyTotal(g.channels), [g.channels])
  const vs = t('kg.vsPrev', { n: g.days })
  const daily = (k: TrendMetric) => g.daily.map((d) => d[k])
  const signed = (v: number) => `${v >= 0 ? '+' : ''}${fmtInt(v)}`
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Kpi label={t('kg.k.followers')} icon={<Users />} color={COLOR.followers} value={fmtCompact(fol.total)} delta={fol.pct} deltaTitle={t('kg.fol.aside', { n: g.days })} spark={folSpark}
        foot={fol.net === null ? t('kg.f.noDaily') : t('kg.f.followers', { net: signed(fol.net), n: g.channels.length })} />
      <Kpi label={t('kg.k.views')} icon={<Eye />} color={COLOR.views} value={fmtCompact(c.views)} delta={pctChange(c.views, p.views)} deltaTitle={vs} spark={daily('views')}
        foot={c.posts ? t('kg.f.perPost', { v: fmtCompact(Math.round(c.views / c.posts)) }) : '—'} />
      <Kpi label={t('kg.k.reach')} icon={<Radio />} color={COLOR.reach} value={fmtCompact(c.reach)} delta={pctChange(c.reach, p.reach)} deltaTitle={vs} spark={daily('reach')}
        foot={c.posts ? t('kg.f.perPost', { v: fmtCompact(Math.round(c.reach / c.posts)) }) : '—'} />
      <Kpi label={t('kg.k.interactions')} icon={<Activity />} color={COLOR.interactions} value={fmtCompact(c.interactions)} delta={pctChange(c.interactions, p.interactions)} deltaTitle={vs} spark={daily('engagements')}
        foot={t('kg.f.inter')} />
      <Kpi label={t('kg.k.er')} icon={<Zap />} color={COLOR.er} value={pct(c.engagementRate, 2)} delta={pctChange(c.engagementRate, p.engagementRate)} deltaTitle={vs}
        spark={g.daily.map((d) => (d.reach > 0 ? d.engagements / d.reach : 0))} foot={p.engagementRate !== null ? t('kg.f.erPrev', { v: pct(p.engagementRate, 2) }) : t('kg.f.erHow')} />
      <Kpi label={t('kg.k.posts')} icon={<Newspaper />} color={COLOR.posts} value={fmtInt(c.posts)} delta={pctChange(c.posts, p.posts)} deltaTitle={vs} spark={daily('posts')}
        foot={t('kg.f.perDay', { v: (c.posts / g.days).toFixed(1) })} />
      <Kpi label={t('kg.k.videos')} icon={<Film />} color={COLOR.videos} value={fmtInt(c.videos)} delta={pctChange(c.videos, p.videos)} deltaTitle={vs} spark={[]}
        foot={c.posts ? t('kg.f.videoShare', { v: pct(c.videos / c.posts, 0) }) : '—'} />
      <Kpi label={t('kg.k.shares')} icon={<Share2 />} color={COLOR.shares} value={fmtCompact(c.shares)} delta={pctChange(c.shares, p.shares)} deltaTitle={vs} spark={[]}
        foot={c.reach ? t('kg.f.onViews', { v: pct(c.shares / c.reach, 2) }) : '—'} />
    </div>
  )
}

function useDayLabel() {
  const locale = useLocale()
  return (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(intlLocale(locale), { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

function TrendPanel({ g, t }: { g: KolGrowthDto; t: T }) {
  const [metric, setMetric] = useState<TrendMetric>('views')
  const fmtDay = useDayLabel()
  const values = g.daily.map((d) => d[metric])
  const total = values.reduce((a, b) => a + b, 0)
  const best = values.reduce((b, v, i) => (v > (values[b] ?? 0) ? i : b), 0)
  const rows = g.daily.map((d) => ({ day: d.day, value: d[metric] }))
  const cfg = { value: { label: t(`kg.m.${metric}`), color: COLOR[metric] } } satisfies ChartConfig
  return (
    <Panel title={t('kg.trend.title')} icon={<Activity />} aside={
      <div className="inline-flex flex-wrap rounded-[10px] border bg-muted p-[3px]">
        {TREND_METRICS.map((m) => (
          <button key={m} type="button" aria-pressed={metric === m} onClick={() => setMetric(m)}
            className={cn('rounded-[8px] px-2.5 py-1 text-xs transition-colors', metric === m ? 'bg-card font-medium text-foreground shadow-xs' : 'hover:text-foreground')}>{t(`kg.m.${m}`)}</button>
        ))}
      </div>
    }>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
        <div><div className="text-xs text-muted-foreground">{t('kg.trend.total')}</div><div className="text-3xl font-semibold tabular-nums">{fmtInt(total)}</div></div>
        <div><div className="text-xs text-muted-foreground">{t('kg.trend.last7')}</div><div className="flex h-9 items-center gap-2"><Delta value={momentum(values)} /><span className="text-xs text-muted-foreground">{t('kg.trend.vs7')}</span></div></div>
        {(values[best] ?? 0) > 0 && <div><div className="text-xs text-muted-foreground">{t('kg.trend.best')}</div><div className="flex h-9 items-center gap-1 text-sm"><b className="tabular-nums">{fmtCompact(values[best]!)}</b><span className="text-muted-foreground">· {fmtDay(g.daily[best]!.day)}</span></div></div>}
      </div>
      <ChartContainer config={cfg} className="aspect-auto h-56 w-full">
        <AreaChart data={rows} margin={{ left: 0, right: 8, top: 8 }}>
          <defs><linearGradient id="kg-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--color-value)" stopOpacity={0.3} /><stop offset="100%" stopColor="var(--color-value)" stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={28} tickFormatter={fmtDay} />
          <YAxis width={44} tickLine={false} axisLine={false} tickFormatter={(v: number) => fmtCompact(v)} />
          <ChartTooltip content={<ChartTooltipContent labelFormatter={(_, p) => fmtDay(String(p?.[0]?.payload?.day ?? ''))} />} />
          <Area dataKey="value" type="monotone" stroke="var(--color-value)" strokeWidth={2} fill="url(#kg-fill)" />
        </AreaChart>
      </ChartContainer>
      <p className="text-[11px] text-muted-foreground">{metric === 'posts' ? t('kg.trend.notePosts') : t('kg.trend.note')}</p>
    </Panel>
  )
}

function FollowersPanel({ g, t }: { g: KolGrowthDto; t: T }) {
  const list = [...g.channels].sort((a, b) => (b.followers ?? 0) - (a.followers ?? 0))
  return (
    <Panel title={t('kg.fol.title')} icon={<Users />} aside={t('kg.fol.aside', { n: g.days })}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {list.map((c) => {
          const ch = followerChange(c.series, c.followers)
          return (
            <Link key={c.id} to={`/channels/${encodeURIComponent(c.id)}`} className="flex flex-col gap-1.5 overflow-hidden rounded-xl border p-3.5 pb-0 transition-colors hover:border-primary/40">
              <div className="flex min-w-0 items-center gap-2"><PlatformChip platform={c.platform} /><span className="truncate text-sm font-medium" title={c.name}>{c.name}</span></div>
              {c.brandName && <span className="truncate text-[11px] text-muted-foreground">{c.brandName}</span>}
              <div className="flex items-end justify-between gap-2"><span className="text-2xl font-semibold tabular-nums">{fmtInt(ch.end)}</span><Delta value={ch.pct} /></div>
              <span className="text-[11px] tabular-nums text-muted-foreground">{ch.net === null ? t('kg.f.noDaily') : t('kg.fol.net', { net: `${ch.net >= 0 ? '+' : ''}${fmtInt(ch.net)}` })}</span>
              <div className="-mx-3.5"><Sparkline values={c.series.map((s) => s.followers)} color={COLOR.followers} height={40} /></div>
            </Link>
          )
        })}
      </div>
    </Panel>
  )
}

function PlatformPanel({ g, t, className }: { g: KolGrowthDto; t: T; className?: string }) {
  const max = Math.max(1, ...g.platforms.map((r) => r.views))
  return (
    <Panel title={t('kg.plat.title')} icon={<BarChart3 />} aside={t('kg.plat.aside')} className={className}>
      {!g.platforms.length ? <p className="py-6 text-center text-sm text-muted-foreground">{t('kg.noPosts')}</p> : (
        <table className="w-full text-sm">
          <thead><tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground"><th className="py-1.5 font-medium">{t('kg.col.platform')}</th><th className="px-2 py-1.5 text-right font-medium">{t('kg.col.posts')}</th><th className="px-2 py-1.5 font-medium">{t('kg.col.views')}</th><th className="px-2 py-1.5 text-right font-medium">{t('kg.col.er')}</th></tr></thead>
          <tbody>
            {g.platforms.map((r) => (
              <tr key={r.key} className="border-t">
                <td className="py-2"><PlatformChip platform={r.key} /></td>
                <td className="px-2 py-2 text-right tabular-nums">{fmtInt(r.posts)}</td>
                <td className="w-[45%] px-2 py-2"><div className="flex items-center gap-2"><span className="w-14 shrink-0 text-right tabular-nums">{fmtCompact(r.views)}</span><span className="flex-1"><Bar ratio={r.views / max} color={COLOR.views} /></span></div></td>
                <td className="px-2 py-2 text-right tabular-nums">{pct(r.engagementRate, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  )
}

function FormatPanel({ g, t, className }: { g: KolGrowthDto; t: T; className?: string }) {
  const vpp = (r: KolGrowthDto['formats'][number]) => (r.posts ? r.views / r.posts : 0)
  const maxV = Math.max(1, ...g.formats.map(vpp))
  const maxEr = Math.max(0, ...g.formats.map((r) => r.engagementRate ?? 0))
  return (
    <Panel title={t('kg.fmt.title')} icon={<Layers />} aside={t('kg.fmt.aside')} className={className}>
      {!g.formats.length ? <p className="py-6 text-center text-sm text-muted-foreground">{t('kg.noPosts')}</p> : (
        <ul className="flex flex-col gap-3">
          {g.formats.map((r) => (
            <li key={r.key} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">{t(`kg.format.${r.key}` as Parameters<T>[0])} <span className="font-normal text-muted-foreground">· {t('kg.nPosts', { n: r.posts })}</span></span>
                <span className="tabular-nums text-muted-foreground"><b className="text-foreground">{fmtCompact(Math.round(vpp(r)))}</b> {t('kg.perPost')} · {pct(r.engagementRate, 2)}</span>
              </div>
              <Bar ratio={vpp(r) / maxV} color={COLOR.views} />
              {maxEr > 0 && <Bar ratio={(r.engagementRate ?? 0) / maxEr} color={COLOR.er} />}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

const POST_COLS: PostSortKey[] = ['views', 'reach', 'likes', 'comments', 'shares', 'engagementRate']
const COL_LABEL: Record<PostSortKey, Parameters<T>[0]> = { views: 'kg.col.views', reach: 'kg.col.reach', likes: 'kg.col.likes', comments: 'kg.col.comments', shares: 'kg.col.shares', engagementRate: 'kg.col.er' }

function TopPostsPanel({ g, t }: { g: KolGrowthDto; t: T }) {
  const locale = useLocale()
  const [sort, setSort] = useState<{ key: PostSortKey; dir: 'asc' | 'desc' }>({ key: 'views', dir: 'desc' })
  const [all, setAll] = useState(false)
  const sorted = sortPosts(g.topPosts, sort.key, sort.dir)
  const list = all ? sorted : sorted.slice(0, 10)
  const max = Math.max(1, ...g.topPosts.map((p) => p[sort.key === 'engagementRate' ? 'views' : sort.key] ?? 0))
  const barKey = sort.key === 'engagementRate' ? 'views' : sort.key
  const toggle = (key: PostSortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }))
  return (
    <Panel title={t('kg.top.title')} icon={<Trophy />} aside={t('kg.top.aside', { n: g.days })}>
      {!g.topPosts.length ? <p className="text-sm text-muted-foreground">{t('kg.noPosts')}</p> : (
        <>
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="w-8 px-1 py-2 font-medium">#</th>
                  <th className="px-1 py-2 font-medium">{t('kg.col.post')}</th>
                  {POST_COLS.map((k) => (
                    <th key={k} className="px-2 py-2 text-right font-medium" aria-sort={sort.key === k ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none'}>
                      <button type="button" onClick={() => toggle(k)} className={cn('inline-flex items-center gap-0.5 uppercase hover:text-foreground', sort.key === k && 'text-foreground')}>
                        {t(COL_LABEL[k])}{sort.key === k && (sort.dir === 'desc' ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
                      </button>
                    </th>
                  ))}
                  <th className="px-1 py-2" />
                </tr>
              </thead>
              <tbody>
                {list.map((p, i) => (
                  <tr key={p.id} className="border-b last:border-b-0">
                    <td className="px-1 py-2"><span className={cn('grid size-6 place-items-center rounded-full text-xs tabular-nums', i < 3 ? 'bg-primary/15 font-semibold text-primary' : 'text-muted-foreground')}>{i + 1}</span></td>
                    <td className="px-1 py-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="h-12 w-10 shrink-0 overflow-hidden rounded-md bg-muted ring-1 ring-border">{p.thumbUrl && <img src={p.thumbUrl} alt="" loading="lazy" className="size-full object-cover" />}</span>
                        <span className="flex min-w-0 flex-col gap-0.5">
                          <span className="flex min-w-0 items-center gap-1.5"><PlatformChip platform={p.platform} /><span className="max-w-[320px] truncate">{p.title || t('kg.top.untitled')}</span></span>
                          <span className="text-[11px] text-muted-foreground">{t(`kg.format.${p.format}` as Parameters<T>[0])} · {p.channelName} · {new Date(p.publishedAt).toLocaleDateString(intlLocale(locale))}</span>
                        </span>
                      </div>
                    </td>
                    {POST_COLS.map((k) => (
                      <td key={k} className="px-2 py-2 text-right tabular-nums">
                        {k === barKey
                          ? <div className="flex items-center justify-end gap-2"><span className="w-16"><Bar ratio={(p[k] ?? 0) / max} color={COLOR.views} /></span><span className="w-12 font-medium">{fmtCompact(p[k])}</span></div>
                          : k === 'engagementRate' ? pct(p[k], 2) : fmtCompact(p[k])}
                      </td>
                    ))}
                    <td className="px-1 py-2 text-right">{p.permalink && <a href={p.permalink} target="_blank" rel="noopener noreferrer" aria-label={t('kg.top.open')} className="inline-flex text-primary"><ExternalLink className="size-3.5" /></a>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {g.topPosts.length > 10 && <Button variant="outline" size="sm" className="self-center" onClick={() => setAll((v) => !v)}>{all ? t('kg.top.less') : t('kg.top.all', { n: g.topPosts.length })}</Button>}
        </>
      )}
    </Panel>
  )
}

function HoursPanel({ g, t }: { g: KolGrowthDto; t: T }) {
  const max = Math.max(0, ...g.hours.map((h) => h.avgInteractions ?? 0))
  const best = g.hours.reduce<KolGrowthDto['hours'][number] | null>((b, h) => (h.avgInteractions !== null && (!b || h.avgInteractions > (b.avgInteractions ?? 0)) ? h : b), null)
  return (
    <Panel title={t('kg.hours.title')} icon={<Clock />} aside={<>{best && <b className="text-foreground">{t('kg.hours.best', { h: best.hour })}</b>}<span>{t('kg.hours.aside')}</span></>}>
      <div className="grid grid-cols-12 gap-1 sm:grid-cols-24">
        {g.hours.map((h) => {
          const r = max > 0 && h.avgInteractions !== null ? h.avgInteractions / max : 0
          return (
            <div key={h.hour} className="flex flex-col items-center gap-1" title={t('kg.hours.tip', { h: h.hour, n: h.posts, v: h.avgInteractions === null ? '—' : fmtCompact(Math.round(h.avgInteractions)) })}>
              <div className={cn('h-10 w-full rounded-md border', !h.posts && 'bg-muted/40')} style={h.posts ? { background: `color-mix(in oklab, var(--chart-1) ${Math.round(12 + r * 88)}%, transparent)` } : undefined} />
              <span className="text-[10px] tabular-nums text-muted-foreground">{h.hour}</span>
            </div>
          )
        })}
      </div>
    </Panel>
  )
}

