// Tổng quan Social Analytics cho một kênh (bố cục học từ Freedom OS /social).
import { Link } from 'react-router'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { Loader2, Sparkles } from 'lucide-react'
import type { ChannelDashboard, MktPost } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Skeleton } from '@/components/ui/skeleton'
import { ApiError } from '@/lib/api'
import { marketingI18n } from '@/i18n/marketing'
import { useChannelDashboard, useChannelStrip, useRunAnalyst, dashDays, dayLabel } from './channel-api'
import { ChannelStrip } from './channel-strip'
import { BarRow, Empty, Funnel, HeatGrid, KpiCard, Mix, PostMini, SectionCard, VerdictTag, mult, pct1 } from './overview-parts'
import { ErrorCard, PlatformAvatar } from './mkt-common'
import { PlatformBadge, postTitle, postTypeLabel } from './post-ui'
import { fmtAgo, fmtCompact, fmtDateTime, fmtInt, useInsightsStatus, usePosts } from './marketing-api'

const LOOKBACK_FROM = new Date(new Date().setHours(0, 0, 0, 0) - 100 * 86400000).toISOString()
const reachCfg = (label: string): ChartConfig => ({ reach: { label, color: 'var(--primary)' } })
const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`

function DailyChart({ data, kind, label }: { data: Array<{ day: string; v: number | null }>; kind: 'reach' | 'follows'; label?: string }) {
  const t = marketingI18n.useT()
  const resolvedLabel = label ?? t('overview.kpi.reach')
  const folCfg = { newFollows: { label: t('overview.daily.newFollowers'), color: 'var(--primary)' } } satisfies ChartConfig
  if (!data.some((d) => d.v !== null)) return <Empty>{t('overview.daily.empty')}</Empty>
  const rows = data.map((d) => ({ day: d.day, [kind === 'reach' ? 'reach' : 'newFollows']: d.v }))
  const common = (
    <>
      <CartesianGrid vertical={false} />
      <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={24} tickFormatter={dm} />
      <YAxis width={40} tickLine={false} axisLine={false} tickFormatter={(v: number) => fmtCompact(v)} />
      <ChartTooltip cursor={{ strokeOpacity: 0.3 }} content={<ChartTooltipContent labelFormatter={(l) => t('overview.daily.dayLabel', { dm: dm(String(l)) })} />} />
    </>
  )
  return (
    <div role="img" aria-label={kind === 'reach' ? t('overview.daily.ariaReach', { label: resolvedLabel.toLowerCase() }) : t('overview.daily.ariaFollows')}>
      <ChartContainer config={kind === 'reach' ? reachCfg(resolvedLabel) : folCfg} className="h-52 w-full">
        {kind === 'reach' ? (
          <AreaChart data={rows} margin={{ left: 0, right: 8, top: 4 }}>{common}
            <Area isAnimationActive={false} dataKey="reach" type="monotone" stroke="var(--color-reach)" fill="var(--color-reach)" fillOpacity={0.18} strokeWidth={2} dot={false} connectNulls={false} />
          </AreaChart>
        ) : (
          <BarChart data={rows} margin={{ left: 0, right: 8, top: 4 }}>{common}
            <Bar isAnimationActive={false} dataKey="newFollows" fill="var(--color-newFollows)" radius={[3, 3, 0, 0]} />
          </BarChart>
        )}
      </ChartContainer>
    </div>
  )
}

function Hero({ d, days }: { d: ChannelDashboard; days: number }) {
  const t = marketingI18n.useT()
  const yt = d.page.channelId.startsWith('youtube:')
  return (
    <div className="flex min-w-0 items-center gap-3">
      <PlatformAvatar url={d.page.avatarUrl} name={d.page.name} size="size-14" />
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2"><h2 className="truncate text-lg font-semibold">{d.page.name}</h2><PlatformBadge platform={d.page.channelId.split(':')[0]} /></div>
        <p className="text-sm text-muted-foreground">
          <b className="font-semibold tabular-nums text-foreground">{fmtCompact(d.page.followers)}</b> {yt ? t('strip.subscribers') : t('strip.followers')} · <span className="tabular-nums">{d.posts}</span> {t('overview.hero.postsIn', { days: dayLabel(days) })}
        </p>
      </div>
    </div>
  )
}

function Pillars({ d }: { d: ChannelDashboard }) {
  const t = marketingI18n.useT()
  return (
    <SectionCard title={t('overview.pillars.title')} description={t('overview.pillars.desc')}>
      {d.pillars.length === 0 ? <Empty>{t('overview.pillars.empty')}</Empty> : (
        <div className="-mx-2 overflow-x-auto px-2">
          <table className="w-full min-w-[34rem] text-sm">
            <thead className="text-left text-xs text-muted-foreground"><tr>
              <th className="pb-1.5 font-normal">{t('overview.pillars.col.pillar')}</th><th className="pb-1.5 text-right font-normal">{t('overview.pillars.col.posts')}</th><th className="pb-1.5 text-right font-normal">{t('overview.pillars.col.interactions')}</th>
              <th className="pb-1.5 text-right font-normal">{t('overview.pillars.col.index')}</th><th className="pb-1.5 text-right font-normal">{t('overview.pillars.col.medianEr')}</th><th className="pb-1.5 pl-3 font-normal">{t('overview.pillars.col.verdict')}</th></tr></thead>
            <tbody>
              {d.pillars.map((p) => {
                const win = d.winner?.pillar === p.pillar
                return (
                  <tr key={p.pillar} className={`border-t ${win ? 'bg-emerald-500/10' : ''}`}>
                    <td className="py-2 pr-2"><span className="font-medium">{p.label}</span>{win ? <span className="ml-2 text-xs text-emerald-700 dark:text-emerald-400">{t('overview.pillars.leading')}</span> : null}</td>
                    <td className="py-2 text-right tabular-nums">{pct1(p.postShare * 100)} <span className="text-xs text-muted-foreground">({p.posts})</span></td>
                    <td className="py-2 text-right tabular-nums">{pct1(p.interactionShare * 100)}</td>
                    <td className="py-2 text-right tabular-nums">{mult(p.index)}</td>
                    <td className="py-2 text-right tabular-nums">{pct1(p.erMedian)}</td>
                    <td className="py-2 pl-3"><VerdictTag v={p.verdict} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  )
}

function Buckets({ title, rows, empty }: { title: string; rows: ChannelDashboard['hooks']; empty: string }) {
  const t = marketingI18n.useT()
  const max = Math.max(0, ...rows.map((r) => r.erMedian ?? 0))
  return (
    <SectionCard title={title} description={t('overview.buckets.desc')}>
      {rows.length === 0 ? <Empty>{empty}</Empty> : (
        <ul className="space-y-2.5">
          {rows.slice(0, 8).map((r) => <BarRow key={r.hookType} label={r.label} ratio={max ? (r.erMedian ?? 0) / max : 0} valueText={t('overview.buckets.value', { er: pct1(r.erMedian), posts: r.posts })} faded={r.posts < 3} note={r.posts < 3 ? t('overview.buckets.lowSample') : undefined} />)}
        </ul>
      )}
    </SectionCard>
  )
}

function Analyst({ d, channelId, days }: { d: ChannelDashboard; channelId: string; days: number }) {
  const t = marketingI18n.useT()
  const run = useRunAnalyst(channelId, days)
  const i = d.insight
  const msg = run.error instanceof ApiError || run.error instanceof Error ? run.error.message : null
  return (
    <SectionCard title={t('overview.analyst.title')} description={i ? t('overview.analyst.descWith', { ago: fmtAgo(i.createdAt), days: i.days }) : t('overview.analyst.descEmpty')}
      action={<Button variant="outline" className="h-9 shrink-0" disabled={run.isPending} onClick={() => run.mutate()}>{run.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}{i ? t('overview.analyst.reanalyze') : t('overview.analyst.analyze')}</Button>}>
      {msg ? <p className="mb-2 rounded-[10px] bg-warn border border-warn-border text-warn-foreground p-2.5 text-sm">{msg}</p> : null}
      {!i ? <Empty>{t('overview.analyst.empty')}</Empty> : (
        <div className="grid gap-4 md:grid-cols-2">
          <div><h4 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('overview.analyst.summary')}</h4>
            <ul className="list-disc space-y-1 pl-4 text-sm">{i.summary.map((s, k) => <li key={k}>{s}</li>)}</ul></div>
          <div><h4 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('overview.analyst.actions')}</h4>
            <ol className="space-y-1.5 text-sm">{i.actions.slice(0, 3).map((s, k) => <li key={k} className="flex gap-2"><span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">{k + 1}</span><span className="min-w-0">{s}</span></li>)}</ol></div>
        </div>
      )}
    </SectionCard>
  )
}

export function OverviewTab({ days, channel, platform, setChannel, onOpen }: {
  days: number; channel: string; platform: string; setChannel: (id: string) => void; onOpen: (p: MktPost) => void
}) {
  const t = marketingI18n.useT()
  const strip = useChannelStrip()
  const items = strip.items.filter((x) => !platform || x.channel.platform === platform)
  const cur = channel || (items.find((x) => x.channel.id === strip.best)?.channel.id ?? [...items].sort((a, b) => b.measured - a.measured)[0]?.channel.id ?? '')
  const dq = useChannelDashboard(cur || undefined, days)
  const ins = useInsightsStatus()
  const yt = cur.startsWith('youtube:')
  const from = LOOKBACK_FROM
  const pq = usePosts({ channelId: cur || undefined, status: 'published', from, limit: 500 })
  const open = (id: string) => { const p = (pq.data ?? []).find((x) => x.id === id); if (p) onOpen(p) }

  if (strip.loading && !channel) return <div className="space-y-3"><Skeleton className="h-20" /><Skeleton className="h-96" /></div>
  if (items.length === 0) return <Card className="rounded-[14px] border bg-card shadow-xs"><CardContent className="text-sm text-muted-foreground">{t('overview.noTrackedPrefix')}<Link to="/marketing/channels" className="text-primary underline">{t('overview.noTrackedLink')}</Link>.</CardContent></Card>
  return (
    <div className="space-y-4">
      <ChannelStrip items={items} value={cur} onChange={setChannel} />
      {dq.isPending ? <div className="space-y-3"><Skeleton className="h-16" /><div className="grid grid-cols-2 gap-3 xl:grid-cols-6">{[0, 1, 2, 3, 4, 5].map((k) => <Skeleton key={k} className="h-36" />)}</div><Skeleton className="h-64" /></div>
        : dq.isError ? <ErrorCard error={dq.error} onRetry={() => void dq.refetch()} /> : <Body d={dq.data} cur={cur} days={days} yt={yt} open={open} posts={pq.data ?? []} notConnected={!yt && ins.data?.pages.some((p) => p.channelId === cur && !p.connected) === true} />}
    </div>
  )
}

function Body({ d, cur, days, yt, open, posts, notConnected }: { d: ChannelDashboard; cur: string; days: number; yt: boolean; open: (id: string) => void; posts: MktPost[]; notConnected: boolean }) {
  const t = marketingI18n.useT()
  const cov = d.coverage
  const views = d.dailyMetric === 'views'
  const startMs = Date.now() - dashDays(days) * 86400000
  const topYt = yt ? posts.filter((p) => p.metrics?.views != null && new Date(p.publishedAt ?? 0).getTime() >= startMs).sort((a, b) => (b.metrics!.views ?? 0) - (a.metrics!.views ?? 0)).slice(0, 5) : []
  const maxFmt = Math.max(0, ...d.formats.map((f) => f.erMedian ?? 0))
  const dl = dayLabel(days)
  return (
    <>
      <Hero d={d} days={days} />
      {yt ? <p className="rounded-[10px] border bg-muted/40 p-2.5 text-sm text-muted-foreground">{t('overview.ytBanner', { note: cov.note })}</p> : null}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{d.kpis.map((k) => <KpiCard key={k.key} k={k} yt={yt} hint={k.key === 'followers' && k.extra !== null ? t('common.inDays', { days: dl }) : undefined} />)}</div>
      <div className="grid gap-3 lg:grid-cols-2">
        <SectionCard title={views ? t('overview.viewsPerDay') : t('overview.reachPerDay')} description={t('common.lastPeriod', { days: dl })}><DailyChart kind="reach" label={views ? t('overview.kpi.views') : t('overview.kpi.reach')} data={d.reachDaily.map((x) => ({ day: x.day, v: x.reach }))} /></SectionCard>
        <SectionCard title={t('overview.newFollowsPerDay')} description={d.followsDaily.some((x) => x.newFollows !== null) ? undefined : t('overview.noDailyForChannel')}><DailyChart kind="follows" data={d.followsDaily.map((x) => ({ day: x.day, v: x.newFollows }))} /></SectionCard>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <SectionCard title={t('overview.funnelTitle')} description={t('overview.funnelDesc')}><Funnel steps={d.funnel} /></SectionCard>
        <SectionCard title={t('overview.mixTitle')} description={t('overview.mixDesc')}><Mix mix={d.mix} /></SectionCard>
      </div>
      {!yt && (cur.startsWith('facebook:') || d.pillars.length > 0) ? <Pillars d={d} /> : null}
      {!yt ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <SectionCard title={t('overview.formatTitle')} description={t('overview.formatDesc')}>
            {d.formats.length === 0 ? <Empty>{t('overview.noPostsPeriod')}</Empty> : (
              <ul className="space-y-2.5">{d.formats.map((f) => <BarRow key={f.format} label={postTypeLabel(f.format)} ratio={maxFmt ? (f.erMedian ?? 0) / maxFmt : 0} valueText={t('overview.buckets.value', { er: pct1(f.erMedian), posts: f.posts })} faded={f.lowSample} note={f.lowSample ? t('overview.buckets.lowSample') : undefined} />)}</ul>
            )}
          </SectionCard>
          <SectionCard title={t('overview.bestTimesTitle')} description={t('overview.bestTimesDesc')}><HeatGrid heat={d.heat} /></SectionCard>
        </div>
      ) : null}
      {!yt ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <Buckets title={t('overview.topHooksTitle')} rows={d.hooks} empty={t('overview.topHooksEmpty')} />
          <Buckets title={t('overview.topFormulasTitle')} rows={d.formulas} empty={t('overview.topFormulasEmpty')} />
        </div>
      ) : null}
      {yt ? (
        <SectionCard title={t('overview.ytTopTitle')} description={t('overview.ytTopDesc', { days: dl })}>
          {topYt.length === 0 ? <Empty>{t('overview.ytTopEmpty')}</Empty> : (
            <ul className="grid gap-1 md:grid-cols-2">
              {topYt.map((p) => <PostMini key={p.id} onOpen={open} c={{ postId: p.id, title: p.title?.trim() || postTitle(p.text), thumbnailUrl: p.thumbnailUrl, publishedAt: p.publishedAt, er: null, views: p.metrics!.views, reach: p.metrics!.reach, reactions: p.metrics!.reactions, comments: p.metrics!.comments, shares: p.metrics!.shares, grade: p.metrics!.grade }} />)}
            </ul>
          )}
        </SectionCard>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          <SectionCard title={t('overview.top3Title')} description={t('overview.top3Desc')}><ul className="space-y-1">{d.top.length ? d.top.map((c) => <PostMini key={c.postId} c={c} onOpen={open} />) : <Empty>{t('overview.top3Empty')}</Empty>}</ul></SectionCard>
          <SectionCard title={t('overview.weakestTitle')} description={t('overview.weakestDesc')}><ul className="space-y-1">{d.bottom.length ? d.bottom.map((c) => <PostMini key={c.postId} c={c} onOpen={open} />) : <Empty>{t('overview.weakestEmpty')}</Empty>}</ul></SectionCard>
        </div>
      )}
      <Analyst d={d} channelId={cur} days={days} />
      <SectionCard title={t('overview.upcomingTitle')} action={<Link to="/social?tab=review" className="text-xs text-primary underline">{t('overview.upcomingReview')}</Link>}>
        {d.upcoming.length === 0 ? <Empty>{t('overview.upcomingEmpty')}</Empty> : (
          <ul className="divide-y text-sm">
            {d.upcoming.map((u) => (
              <li key={u.postId} className="flex min-w-0 items-center gap-2 py-1.5">
                <span className="w-28 shrink-0 tabular-nums text-xs text-muted-foreground">{fmtDateTime(u.scheduledAt)}</span>
                <span className="min-w-0 flex-1 truncate">{u.title || t('common.noContent')}</span>
                <span className="shrink-0 rounded bg-muted px-1.5 text-[11px] text-muted-foreground">{postTypeLabel(u.format)}</span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
      <p className="text-xs text-muted-foreground">
        {yt ? t('overview.covYt', { n: fmtInt(cov.totalPosts) }) : cov.totalPosts > 0 ? t('overview.covMeasured', { measured: cov.measuredPosts, total: cov.totalPosts }) : `${t('overview.noPostsPeriod')} `}
        {!yt ? cov.note.replace('Đủ số đo cho các bài trong kỳ.', '').replace('Page chưa nối Facebook qua Composio nên chưa có số đo.', '') : ''}
        {notConnected ? <>{t('overview.covNotConnected')}<Link to="/settings?tab=integrations" className="text-primary underline">{t('overview.covLinkSettings')}</Link>.</> : null}
        {d.lastSnapshotAt ? t('overview.covLatest', { ago: fmtAgo(d.lastSnapshotAt) }) : ''}
      </p>
    </>
  )
}
