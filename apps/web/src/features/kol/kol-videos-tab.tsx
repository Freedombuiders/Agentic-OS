import { DateFilter, useDateFilter } from '@/components/date-filter'
// /kol/:id?tab=videos: mọi video có KOL này (Kho video) và bài đã đăng của từng video, cộng các video Xưởng UGC đang làm.
// Dữ liệu: /api/videos/graph (video × KOL × kênh × bài đăng) và /api/ugc/jobs (việc chưa xong có @ KOL này).
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Clapperboard, ExternalLink, Eye, Film, Heart, Loader2, MessageCircle, PenLine, RefreshCw, Send, Share2, Upload } from 'lucide-react'
import type { UgcJob, VlGraph, VlPost, VlVideo } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { kolI18n } from '@/i18n/kol'
import { intlLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { PlatformChip } from '@/features/channels/channel-ui'
import { fmtAgo, fmtCompact } from '@/features/marketing/marketing-api'
import { useVideoGraph, videoFileUrl } from '@/features/studio/videos/videos-api'
import { useUgcJobs } from '@/features/studio/ugc/ugc-api'
import { KolPostCalendar } from './kol-post-calendar'

type T = ReturnType<typeof kolI18n.useT>
type KvKey = Parameters<T>[0]
type Filter = 'all' | 'posted' | 'unposted'
const ACTIVE_UGC: UgcJob['status'][] = ['queued', 'sent', 'working', 'review', 'rendering']

const sum = (xs: (number | null)[]) => xs.reduce<number>((a, b) => a + (b ?? 0), 0)

export function KolVideosTab({ kolId, overview = false }: { kolId: string; overview?: boolean }) {
  const t = kolI18n.useT()
  const graph = useVideoGraph()
  const ugc = useUgcJobs()
  const dates = useDateFilter()
  const [selectedFilter, setFilter] = useState<Filter>()

  const data = useMemo(() => {
    const g = graph.data
    if (!g) return null
    const videos = g.videos.filter((v) => v.kols.some((k) => k.id === kolId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    const ids = new Set(videos.map((v) => v.id))
    const posts = g.posts.filter((p) => ids.has(p.videoId))
    const postsOf = new Map<string, VlPost[]>()
    for (const p of posts) postsOf.set(p.videoId, [...(postsOf.get(p.videoId) ?? []), p])
    for (const list of postsOf.values()) list.sort((a, b) => (b.postedAt ?? b.createdAt).localeCompare(a.postedAt ?? a.createdAt))
    return { g, videos, posts, postsOf }
  }, [graph.data, kolId])

  const pending = (ugc.data ?? []).filter((j) => ACTIVE_UGC.includes(j.status) && j.refs.some((r) => r.kind === 'nhan-vat' && r.id === kolId))

  if (graph.isPending) return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
  if (graph.isError || !data) return <p className="text-sm text-destructive">{t('kv.loadFailed')}</p>

  const { g, videos, posts, postsOf } = data
  const postedCount = videos.filter((v) => postsOf.has(v.id)).length
  const filter = selectedFilter ?? (overview && postedCount ? 'posted' : 'all')
  const shown = videos.filter((v) => dates.matches(v.createdAt) && (filter === 'all' || (filter === 'posted') === postsOf.has(v.id)))
  const channels = new Set(posts.map((p) => p.channelId)).size

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Film />} label={t('kv.s.videos')} value={String(videos.length)} foot={pending.length ? t('kv.s.inProgress', { n: pending.length }) : t('kv.s.made')} />
        <Stat icon={<Send />} label={t('kv.s.posted')} value={`${postedCount}/${videos.length}`} foot={t('kv.s.postsOn', { n: posts.length, c: channels })} />
        <Stat icon={<Eye />} label={t('kv.s.views')} value={fmtCompact(sum(posts.map((p) => p.views)))} foot={t('kv.s.fromPosts', { n: posts.filter((p) => p.syncedAt).length, total: posts.length })} />
        <Stat icon={<Heart />} label={t('kv.s.likes')} value={fmtCompact(sum(posts.map((p) => p.likes)))} foot={t('kv.s.comments', { n: fmtCompact(sum(posts.map((p) => p.comments))) })} />
      </div>

      {!overview && <KolPostCalendar key={kolId} graph={g} videos={videos} />}

      {pending.length ? (
        <Card className="gap-2 p-4">
          <h2 className="inline-flex items-center gap-2 text-sm font-semibold"><Loader2 className="size-4 animate-spin text-muted-foreground" />{t('kv.pending.title')}</h2>
          <ul className="divide-y">
            {pending.map((j) => (
              <li key={j.id} className="flex items-center gap-2 py-1.5 text-sm">
                <span className="min-w-0 flex-1 truncate">{j.title || t('kv.untitled')}</span>
                <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">{t(`kv.ugc.${j.status}` as KvKey)}</span>
                <span className="w-24 shrink-0 text-right text-xs text-muted-foreground">{fmtAgo(j.updatedAt)}</span>
              </li>
            ))}
          </ul>
          <Button variant="link" size="sm" className="h-auto w-fit p-0" asChild><Link to="/studio?tab=ugc">{t('kv.pending.open')}</Link></Button>
        </Card>
      ) : null}

      {overview && <div className="space-y-1">
        <h2 className="text-lg font-semibold">{filter === 'posted' ? t('kv.s.posted') : t('kol.tab.videos')}</h2>
        {!postedCount && <p className="text-sm text-muted-foreground">{t('kv.noPosts')}</p>}
      </div>}
      <DateFilter range={dates.range} onChange={dates.setRange} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex max-w-full flex-wrap gap-0.5 rounded-[10px] border bg-muted p-[3px]">
          {([['all', t('kv.f.all', { n: videos.length })], ['posted', t('kv.f.posted', { n: postedCount })], ['unposted', t('kv.f.unposted', { n: videos.length - postedCount })]] as [Filter, string][]).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={filter === v} onClick={() => setFilter(v)}
              className={cn('h-8 rounded-[7px] px-2.5 text-[12px] font-medium text-muted-foreground', filter === v && 'bg-card text-foreground shadow-xs')}>{l}</button>
          ))}
        </div>
        <Button variant="outline" size="sm" asChild><Link to={`/studio?tab=videos&kol=${encodeURIComponent(kolId)}`}><Clapperboard />{t('kv.manage')}</Link></Button>
      </div>

      {!videos.length ? (
        <div className="flex flex-col items-center gap-2 rounded-[14px] border border-dashed bg-card px-6 py-12 text-center">
          <Film className="size-6 text-muted-foreground" />
          <h3 className="text-base font-semibold">{t('kv.empty.title')}</h3>
          <p className="max-w-lg text-sm text-muted-foreground">{t('kv.empty.body')}</p>
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            <Button size="sm" asChild><Link to="/studio?tab=ugc">{t('kv.empty.ugc')}</Link></Button>
            <Button size="sm" variant="outline" asChild><Link to={`/studio?tab=videos&kol=${encodeURIComponent(kolId)}`}>{t('kv.empty.add')}</Link></Button>
          </div>
        </div>
      ) : !shown.length ? (
        <p className="text-sm text-muted-foreground">{t('kv.noneInFilter')}</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
          {shown.map((v) => <VideoCard key={v.id} t={t} g={g} v={v} kolId={kolId} posts={postsOf.get(v.id) ?? []} />)}
        </div>
      )}
      {overview && <KolPostCalendar key={kolId} graph={g} videos={videos} />}
    </div>
  )
}

function Stat({ icon, label, value, foot }: { icon: React.ReactNode; label: string; value: string; foot: string }) {
  return (
    <Card className="gap-1 p-3.5">
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground [&_svg]:size-3.5">{icon}{label}</span>
      <span className="text-2xl font-semibold tabular-nums">{value}</span>
      <span className="text-xs text-muted-foreground">{foot}</span>
    </Card>
  )
}

function VideoCard({ t, g, v, kolId, posts }: { t: T; g: VlGraph; v: VlVideo; kolId: string; posts: VlPost[] }) {
  const brand = g.brands.find((b) => b.id === v.brandId)
  const role = v.kols.find((k) => k.id === kolId)?.role ?? 'main'
  const others = v.kols.filter((k) => k.id !== kolId).map((k) => g.kols.find((x) => x.id === k.id)?.name ?? k.id)
  const views = sum(posts.map((p) => p.views))
  const date = new Date(v.createdAt).toLocaleDateString(intlLocale(), { day: '2-digit', month: '2-digit', year: 'numeric' })

  return (
    <Card className="gap-0 overflow-hidden p-0">
      <div className="relative aspect-[9/16] max-h-[340px] w-full bg-black">
        {v.hasFile
          ? <video src={`${videoFileUrl(v.id)}#t=0.5`} controls preload="metadata" playsInline className="size-full object-contain" />
          : <div className="flex size-full flex-col items-center justify-center gap-1 text-white/60"><Film className="size-8" /><span className="text-xs">{t('kv.noFile')}</span></div>}
        <span className={cn('pointer-events-none absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-medium shadow-xs',
          posts.length ? 'bg-ok/90 text-ok-foreground' : 'bg-card/85 text-foreground')}>
          {posts.length ? t('kv.badge.posted', { n: posts.length }) : t('kv.badge.unposted')}
        </span>
      </div>
      <div className="flex flex-col gap-2 p-3">
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug" title={v.title}>{v.title}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{date} · {t(`kv.src.${v.source}` as KvKey)} · {t(`kv.role.${role}` as KvKey)}</p>
        </div>
        {brand || others.length ? (
          <div className="flex flex-wrap gap-1 text-[11px]">
            {brand ? <span className="rounded-md bg-[#EEEDFE] px-1.5 py-0.5 text-[#3C3489] dark:bg-[#3C3489] dark:text-[#EEEDFE]">{brand.name}</span> : null}
            {others.map((n) => <span key={n} className="rounded-md bg-muted px-1.5 py-0.5 text-muted-foreground">+ {n}</span>)}
          </div>
        ) : null}
        {posts.length ? (
          <ul className="flex flex-col gap-1 border-t pt-2">
            {posts.map((p) => {
              const ch = g.channels.find((c) => c.id === p.channelId)
              return (
                <li key={p.id} className="flex items-center gap-1.5 text-xs">
                  <PlatformChip platform={ch?.platform ?? 'other'} />
                  <a href={p.url} target="_blank" rel="noreferrer" className="inline-flex min-w-0 flex-1 items-center gap-1 text-primary hover:underline" title={p.url}>
                    <span className="truncate">{ch?.name ?? p.url.replace(/^https?:\/\/(www\.)?/, '')}</span><ExternalLink className="size-3 shrink-0" />
                  </a>
                  <span className="inline-flex shrink-0 items-center gap-2 tabular-nums text-muted-foreground">
                    <span className="inline-flex items-center gap-0.5" title={t('kv.s.views')}><Eye className="size-3" />{fmtCompact(p.views)}</span>
                    <span className="inline-flex items-center gap-0.5" title={t('kv.s.likes')}><Heart className="size-3" />{fmtCompact(p.likes)}</span>
                    {p.comments !== null ? <span className="inline-flex items-center gap-0.5"><MessageCircle className="size-3" />{fmtCompact(p.comments)}</span> : null}
                    {p.shares ? <span className="inline-flex items-center gap-0.5" title={t('kv.shares')}><Share2 className="size-3" />{fmtCompact(p.shares)}</span> : null}
                    {p.syncedAt
                      ? <span title={t('kv.synced', { ago: fmtAgo(p.syncedAt) })}><RefreshCw className="size-3 text-ok-foreground" /></span>
                      : <span title={p.mktPostId ? t('kv.syncPending') : t('kv.manual')}><PenLine className="size-3" /></span>}
                  </span>
                </li>
              )
            })}
            {posts.length > 1 ? <li className="text-right text-[11px] text-muted-foreground">{t('kv.totalViews', { v: fmtCompact(views) })}</li> : null}
          </ul>
        ) : (
          <Button variant="outline" size="sm" asChild className="w-full">
            <Link to={`/studio?tab=videos&kol=${encodeURIComponent(kolId)}`}><Upload />{t('kv.addPost')}</Link>
          </Button>
        )}
      </div>
    </Card>
  )
}
