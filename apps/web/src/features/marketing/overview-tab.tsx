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
import { useChannelDashboard, useChannelStrip, useRunAnalyst, dashDays, dayLabel } from './channel-api'
import { ChannelStrip } from './channel-strip'
import { BarRow, Empty, Funnel, HeatGrid, KpiCard, Mix, PostMini, SectionCard, VerdictTag, mult, pct1 } from './overview-parts'
import { ErrorCard, PlatformAvatar } from './mkt-common'
import { PlatformBadge, postTitle } from './post-ui'
import { fmtAgo, fmtCompact, fmtDateTime, fmtInt, useInsightsStatus, usePosts } from './marketing-api'

const LOOKBACK_FROM = new Date(new Date().setHours(0, 0, 0, 0) - 100 * 86400000).toISOString()
const FORMAT_LABEL: Record<string, string> = { reel: 'Reel', video: 'Video', photo: 'Ảnh', text: 'Văn bản', link: 'Liên kết', album: 'Album' }
const reachCfg = (label: string): ChartConfig => ({ reach: { label, color: 'var(--primary)' } })
const folCfg = { newFollows: { label: 'Theo dõi mới', color: 'var(--primary)' } } satisfies ChartConfig
const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`

function DailyChart({ data, kind, label = 'Tiếp cận' }: { data: Array<{ day: string; v: number | null }>; kind: 'reach' | 'follows'; label?: string }) {
  if (!data.some((d) => d.v !== null)) return <Empty>Chưa có số theo ngày của kênh.</Empty>
  const rows = data.map((d) => ({ day: d.day, [kind === 'reach' ? 'reach' : 'newFollows']: d.v }))
  const common = (
    <>
      <CartesianGrid vertical={false} />
      <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={24} tickFormatter={dm} />
      <YAxis width={40} tickLine={false} axisLine={false} tickFormatter={(v: number) => fmtCompact(v)} />
      <ChartTooltip cursor={{ strokeOpacity: 0.3 }} content={<ChartTooltipContent labelFormatter={(l) => `Ngày ${dm(String(l))}`} />} />
    </>
  )
  return (
    <div role="img" aria-label={kind === 'reach' ? `Biểu đồ ${label.toLowerCase()} mỗi ngày` : 'Biểu đồ người theo dõi mới mỗi ngày'}>
      <ChartContainer config={kind === 'reach' ? reachCfg(label) : folCfg} className="h-52 w-full">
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
  const yt = d.page.channelId.startsWith('youtube:')
  return (
    <div className="flex min-w-0 items-center gap-3">
      <PlatformAvatar url={d.page.avatarUrl} name={d.page.name} size="size-14" />
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2"><h2 className="truncate text-lg font-semibold">{d.page.name}</h2><PlatformBadge platform={d.page.channelId.split(':')[0]} /></div>
        <p className="text-sm text-muted-foreground">
          <b className="font-semibold tabular-nums text-foreground">{fmtCompact(d.page.followers)}</b> {yt ? 'người đăng ký' : 'người theo dõi'} · <span className="tabular-nums">{d.posts}</span> bài trong {dayLabel(days)}
        </p>
      </div>
    </div>
  )
}

function Pillars({ d }: { d: ChannelDashboard }) {
  return (
    <SectionCard title="Hiệu quả theo trụ" description="Chỉ số = tỷ trọng tương tác ÷ tỷ trọng số bài (≥ 1,3 là thắng nếu có từ 3 bài).">
      {d.pillars.length === 0 ? <Empty>Chưa có bài nào được phân tích trụ nội dung.</Empty> : (
        <div className="-mx-2 overflow-x-auto px-2">
          <table className="w-full min-w-[34rem] text-sm">
            <thead className="text-left text-xs text-muted-foreground"><tr>
              <th className="pb-1.5 font-normal">Trụ</th><th className="pb-1.5 text-right font-normal">Bài</th><th className="pb-1.5 text-right font-normal">Tương tác</th>
              <th className="pb-1.5 text-right font-normal">Chỉ số</th><th className="pb-1.5 text-right font-normal">ER trung vị</th><th className="pb-1.5 pl-3 font-normal">Kết luận</th></tr></thead>
            <tbody>
              {d.pillars.map((p) => {
                const win = d.winner?.pillar === p.pillar
                return (
                  <tr key={p.pillar} className={`border-t ${win ? 'bg-emerald-500/10' : ''}`}>
                    <td className="py-2 pr-2"><span className="font-medium">{p.label}</span>{win ? <span className="ml-2 text-xs text-emerald-700 dark:text-emerald-400">đang dẫn</span> : null}</td>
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
  const max = Math.max(0, ...rows.map((r) => r.erMedian ?? 0))
  return (
    <SectionCard title={title} description="ER trung vị; mờ là dưới 3 bài.">
      {rows.length === 0 ? <Empty>{empty}</Empty> : (
        <ul className="space-y-2.5">
          {rows.slice(0, 8).map((r) => <BarRow key={r.hookType} label={r.label} ratio={max ? (r.erMedian ?? 0) / max : 0} valueText={`${pct1(r.erMedian)} · ${r.posts} bài`} faded={r.posts < 3} note={r.posts < 3 ? 'chưa đủ để kết luận' : undefined} />)}
        </ul>
      )}
    </SectionCard>
  )
}

function Analyst({ d, channelId, days }: { d: ChannelDashboard; channelId: string; days: number }) {
  const run = useRunAnalyst(channelId, days)
  const i = d.insight
  const msg = run.error instanceof ApiError || run.error instanceof Error ? run.error.message : null
  return (
    <SectionCard title="Kết luận của Analyst" description={i ? `Viết ${fmtAgo(i.createdAt)} · số liệu ${i.days} ngày` : 'Bot nội dung đọc số liệu kênh rồi nêu việc nên làm.'}
      action={<Button variant="outline" className="h-9 shrink-0" disabled={run.isPending} onClick={() => run.mutate()}>{run.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}{i ? 'Phân tích lại' : 'Phân tích'}</Button>}>
      {msg ? <p className="mb-2 rounded-lg bg-amber-500/10 p-2.5 text-sm text-amber-800 dark:text-amber-300">{msg}</p> : null}
      {!i ? <Empty>Chưa có kết luận. Bấm “Phân tích” để bot viết.</Empty> : (
        <div className="grid gap-4 md:grid-cols-2">
          <div><h4 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Tóm tắt</h4>
            <ul className="list-disc space-y-1 pl-4 text-sm">{i.summary.map((s, k) => <li key={k}>{s}</li>)}</ul></div>
          <div><h4 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Việc nên làm</h4>
            <ol className="space-y-1.5 text-sm">{i.actions.slice(0, 3).map((s, k) => <li key={k} className="flex gap-2"><span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">{k + 1}</span><span className="min-w-0">{s}</span></li>)}</ol></div>
        </div>
      )}
    </SectionCard>
  )
}

export function OverviewTab({ days, channel, platform, setChannel, onOpen }: {
  days: number; channel: string; platform: string; setChannel: (id: string) => void; onOpen: (p: MktPost) => void
}) {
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
  if (items.length === 0) return <Card><CardContent className="text-sm text-muted-foreground">Chưa theo dõi kênh nào. Bật “Theo dõi” ở <Link to="/marketing/channels" className="text-primary underline">Kênh & kết nối</Link>.</CardContent></Card>
  return (
    <div className="space-y-4">
      <ChannelStrip items={items} value={cur} onChange={setChannel} />
      {dq.isPending ? <div className="space-y-3"><Skeleton className="h-16" /><div className="grid grid-cols-2 gap-3 xl:grid-cols-6">{[0, 1, 2, 3, 4, 5].map((k) => <Skeleton key={k} className="h-36" />)}</div><Skeleton className="h-64" /></div>
        : dq.isError ? <ErrorCard error={dq.error} onRetry={() => void dq.refetch()} /> : <Body d={dq.data} cur={cur} days={days} yt={yt} open={open} posts={pq.data ?? []} notConnected={!yt && ins.data?.pages.some((p) => p.channelId === cur && !p.connected) === true} />}
    </div>
  )
}

function Body({ d, cur, days, yt, open, posts, notConnected }: { d: ChannelDashboard; cur: string; days: number; yt: boolean; open: (id: string) => void; posts: MktPost[]; notConnected: boolean }) {
  const cov = d.coverage
  const views = d.dailyMetric === 'views'
  const startMs = Date.now() - dashDays(days) * 86400000
  const topYt = yt ? posts.filter((p) => p.metrics?.views != null && new Date(p.publishedAt ?? 0).getTime() >= startMs).sort((a, b) => (b.metrics!.views ?? 0) - (a.metrics!.views ?? 0)).slice(0, 5) : []
  const maxFmt = Math.max(0, ...d.formats.map((f) => f.erMedian ?? 0))
  return (
    <>
      <Hero d={d} days={days} />
      {yt ? <p className="rounded-lg border bg-muted/40 p-2.5 text-sm text-muted-foreground">Kênh YouTube không có “tiếp cận”, chỉ có lượt xem, like và bình luận. {cov.note}</p> : null}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{d.kpis.map((k) => <KpiCard key={k.key} k={k} hint={k.key === 'followers' && k.extra !== null ? `trong ${dayLabel(days)}` : undefined} />)}</div>
      <div className="grid gap-3 lg:grid-cols-2">
        <SectionCard title={views ? 'Lượt xem mỗi ngày' : 'Tiếp cận mỗi ngày'} description={`${dayLabel(days)} gần nhất`}><DailyChart kind="reach" label={views ? 'Lượt xem' : 'Tiếp cận'} data={d.reachDaily.map((x) => ({ day: x.day, v: x.reach }))} /></SectionCard>
        <SectionCard title="Người theo dõi mới mỗi ngày" description={d.followsDaily.some((x) => x.newFollows !== null) ? undefined : 'Kênh chưa có số theo ngày'}><DailyChart kind="follows" data={d.followsDaily.map((x) => ({ day: x.day, v: x.newFollows }))} /></SectionCard>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <SectionCard title="Phễu tương tác" description="Từ lượt xem đến hành động; thanh so với bước 1."><Funnel steps={d.funnel} /></SectionCard>
        <SectionCard title="Cơ cấu tương tác" description="Cảm xúc, bình luận, chia sẻ, click."><Mix mix={d.mix} /></SectionCard>
      </div>
      {!yt && (cur.startsWith('facebook:') || d.pillars.length > 0) ? <Pillars d={d} /> : null}
      {!yt ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <SectionCard title="ER trung vị theo định dạng" description="Mờ là dưới 3 bài, chưa đủ để kết luận.">
            {d.formats.length === 0 ? <Empty>Chưa có bài trong kỳ.</Empty> : (
              <ul className="space-y-2.5">{d.formats.map((f) => <BarRow key={f.format} label={FORMAT_LABEL[f.format] ?? f.format} ratio={maxFmt ? (f.erMedian ?? 0) / maxFmt : 0} valueText={`${pct1(f.erMedian)} · ${f.posts} bài`} faded={f.lowSample} note={f.lowSample ? 'chưa đủ để kết luận' : undefined} />)}</ul>
            )}
          </SectionCard>
          <SectionCard title="Giờ vàng" description="ER trung vị theo thứ và khung giờ đăng."><HeatGrid heat={d.heat} /></SectionCard>
        </div>
      ) : null}
      {!yt ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <Buckets title="Kiểu hook hiệu quả" rows={d.hooks} empty="Chưa có bài nào được gắn kiểu hook." />
          <Buckets title="Công thức hiệu quả" rows={d.formulas} empty="Chưa có bài nào được gắn công thức." />
        </div>
      ) : null}
      {yt ? (
        <SectionCard title="Video nhiều lượt xem nhất" description={`${dayLabel(days)} gần nhất, tính từ số đo từng video`}>
          {topYt.length === 0 ? <Empty>Chưa có video có số đo trong kỳ.</Empty> : (
            <ul className="grid gap-1 md:grid-cols-2">
              {topYt.map((p) => <PostMini key={p.id} onOpen={open} c={{ postId: p.id, title: p.title?.trim() || postTitle(p.text), thumbnailUrl: p.thumbnailUrl, publishedAt: p.publishedAt, er: null, views: p.metrics!.views, reach: p.metrics!.reach, reactions: p.metrics!.reactions, comments: p.metrics!.comments, shares: p.metrics!.shares, grade: p.metrics!.grade }} />)}
            </ul>
          )}
        </SectionCard>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          <SectionCard title="Top 3 bài theo ER" description="Bài đủ 24 giờ có reach."><ul className="space-y-1">{d.top.length ? d.top.map((c) => <PostMini key={c.postId} c={c} onOpen={open} />) : <Empty>Chưa có bài đủ số đo.</Empty>}</ul></SectionCard>
          <SectionCard title="Bài kém nhất" description="ER thấp nhất trong kỳ, để rút kinh nghiệm."><ul className="space-y-1">{d.bottom.length ? d.bottom.map((c) => <PostMini key={c.postId} c={c} onOpen={open} />) : <Empty>Chưa đủ bài để xếp hạng.</Empty>}</ul></SectionCard>
        </div>
      )}
      <Analyst d={d} channelId={cur} days={days} />
      <SectionCard title="Sắp đăng" action={<Link to="/social?tab=review" className="text-xs text-primary underline">Kiểm duyệt</Link>}>
        {d.upcoming.length === 0 ? <Empty>Chưa có bài hẹn giờ hay nháp cho kênh này.</Empty> : (
          <ul className="divide-y text-sm">
            {d.upcoming.map((u) => (
              <li key={u.postId} className="flex min-w-0 items-center gap-2 py-1.5">
                <span className="w-28 shrink-0 tabular-nums text-xs text-muted-foreground">{fmtDateTime(u.scheduledAt)}</span>
                <span className="min-w-0 flex-1 truncate">{u.title || '(không có nội dung)'}</span>
                <span className="shrink-0 rounded bg-muted px-1.5 text-[11px] text-muted-foreground">{FORMAT_LABEL[u.format] ?? u.format}</span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
      <p className="text-xs text-muted-foreground">
        {yt ? `${fmtInt(cov.totalPosts)} video trong kỳ.` : cov.totalPosts > 0 ? `Chỉ tính ${cov.measuredPosts}/${cov.totalPosts} bài đã có số đo. ` : 'Chưa có bài nào trong kỳ. '}
        {!yt ? cov.note.replace('Đủ số đo cho các bài trong kỳ.', '').replace('Page chưa nối Facebook qua Composio nên chưa có số đo.', '') : ''}
        {notConnected ? <> Page chưa nối Composio — chưa có số đo. <Link to="/settings?tab=integrations" className="text-primary underline">Nối trong Cài đặt</Link>.</> : null}
        {d.lastSnapshotAt ? ` Số đo mới nhất: ${fmtAgo(d.lastSnapshotAt)}.` : ''}
      </p>
    </>
  )
}
