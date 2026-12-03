// Bảng bài theo mốc (24h/7d/28d/mới nhất), sắp xếp theo cột, KPI tóm tắt, xuất CSV.
import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Download, Play } from 'lucide-react'
import type { ChannelPostRow, MktPost } from '@aios/shared'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { marketingI18n } from '@/i18n/marketing'
import { useChannelPosts, useChannelStrip, postsCsvUrl, MILESTONES, milestoneLabel, dayLabel, type Milestone } from './channel-api'
import { ChannelStrip } from './channel-strip'
import { KpiCard, Empty, mult, pct1, dec1 } from './overview-parts'
import { ErrorCard } from './mkt-common'
import { GradeBadge, postTypeLabel } from './post-ui'
import { fmtCompact, fmtDateTime, fmtInt, usePosts } from './marketing-api'

/** Mốc cố định theo ngày để khoá truy vấn không đổi mỗi lần vẽ lại. */
const LOOKBACK_FROM = new Date(new Date().setHours(0, 0, 0, 0) - 100 * 86400000).toISOString()
type Key = 'title' | 'format' | 'pillar' | 'hookType' | 'publishedAt' | 'views' | 'reach' | 'er' | 'index' | 'reactions' | 'comments' | 'shares' | 'clicks' | 'avgWatchS' | 'grade'
const COLS: Array<[Key, `postsTable.col.${Exclude<Key, 'title'>}`, boolean]> = [
  ['format', 'postsTable.col.format', false], ['pillar', 'postsTable.col.pillar', false], ['hookType', 'postsTable.col.hookType', false], ['publishedAt', 'postsTable.col.publishedAt', false], ['views', 'postsTable.col.views', true], ['reach', 'postsTable.col.reach', true], ['er', 'postsTable.col.er', true],
  ['index', 'postsTable.col.index', true], ['reactions', 'postsTable.col.reactions', true], ['comments', 'postsTable.col.comments', true], ['shares', 'postsTable.col.shares', true], ['clicks', 'postsTable.col.clicks', true], ['avgWatchS', 'postsTable.col.avgWatchS', true], ['grade', 'postsTable.col.grade', false],
]

export function PostsTable({ channel, days, platform, setChannel, onOpen, params }: {
  channel: string; days: number; platform: string; setChannel: (id: string) => void; onOpen: (p: MktPost) => void
  params: { milestone: Milestone; setMilestone: (m: Milestone) => void }
}) {
  const t = marketingI18n.useT()
  const strip = useChannelStrip()
  const q = useChannelPosts(channel || undefined, days, params.milestone)
  const pq = usePosts({ channelId: channel || undefined, status: 'published', from: LOOKBACK_FROM, limit: 500 })
  const [sort, setSort] = useState<{ k: Key; dir: 1 | -1 }>({ k: 'publishedAt', dir: -1 })
  const thumbs = useMemo(() => new Map((pq.data ?? []).map((p) => [p.id, p])), [pq.data])
  const rows = useMemo(() => {
    const v = (r: ChannelPostRow): number | string | null => (sort.k === 'title' ? r.title : (r[sort.k] as number | string | null))
    return [...(q.data?.rows ?? [])].sort((a, b) => {
      const x = v(a), y = v(b)
      if (x === null && y === null) return 0
      if (x === null) return 1
      if (y === null) return -1
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * sort.dir
    })
  }, [q.data, sort])
  const items = strip.items.filter((x) => !platform || x.channel.platform === platform)
  const dl = dayLabel(days)
  if (!channel) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">{t('postsTable.chooseChannel')}</p>
        <ChannelStrip items={items} value="" onChange={setChannel} />
      </div>
    )
  }
  const th = (k: Key, label: string, num: boolean) => (
    <th key={k} scope="col" aria-sort={sort.k === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'} className={`whitespace-nowrap px-2 py-2 font-medium ${num ? 'text-right' : 'text-left'}`}>
      <button type="button" onClick={() => setSort((s) => (s.k === k ? { k, dir: (-s.dir) as 1 | -1 } : { k, dir: num ? -1 : 1 }))} className={`inline-flex items-center gap-0.5 hover:text-foreground ${sort.k === k ? 'text-foreground' : ''}`}>
        {label}{sort.k === k ? (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : null}
      </button>
    </th>
  )
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="shrink-0"><ChannelStrip items={items} value={channel} onChange={setChannel} /></div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Select value={params.milestone} onValueChange={(v) => params.setMilestone(v as Milestone)}>
          <SelectTrigger className="h-9 w-44" aria-label={t('postsTable.milestoneAria')}><SelectValue /></SelectTrigger>
          <SelectContent>{MILESTONES.map(([k]) => <SelectItem key={k} value={k}>{t('postsTable.milestoneItem', { label: milestoneLabel(k) })}</SelectItem>)}</SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground">{t('postsTable.postsIn', { days: dl })}</span>
        <Button asChild variant="outline" className="ml-auto h-9"><a href={postsCsvUrl(channel, days, params.milestone)} download><Download />{t('postsTable.exportCsv')}</a></Button>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pb-6">
        {q.isPending ? <Skeleton className="h-64" /> : q.isError ? <ErrorCard error={q.error} onRetry={() => void q.refetch()} /> : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Card size="sm" className="rounded-[14px] border bg-card shadow-xs"><CardContent className="space-y-1.5"><div className="text-xs text-muted-foreground">{t('postsTable.postsCard')}</div><div className="text-2xl font-semibold tabular-nums">{rows.length}</div><div className="text-xs text-muted-foreground">{t('common.inDays', { days: dl })}</div></CardContent></Card>
              {q.data.kpis.filter((k) => k.key === 'reach' || k.key === 'er' || k.key === 'interactions').map((k) => <KpiCard key={k.key} k={k} yt={channel.startsWith('youtube:')} />)}
            </div>
            {rows.length === 0 ? <Empty>{t('overview.noPostsPeriod')}</Empty> : (
              <div className="rounded-[14px] border bg-card shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[68rem] text-sm">
                    <thead className="border-b text-xs text-muted-foreground"><tr>{th('title', t('postsTable.col.title'), false)}{COLS.map(([k, lk, n]) => th(k, t(lk), n))}</tr></thead>
                    <tbody>
                      {rows.map((r) => {
                        const mp = thumbs.get(r.postId)
                        return (
                          <tr key={r.postId} className={`border-b last:border-0 ${mp ? 'cursor-pointer hover:bg-muted/50' : ''}`} onClick={() => mp && onOpen(mp)}>
                            <td className="max-w-[20rem] px-2 py-1.5">
                              <button type="button" disabled={!mp} onClick={(e) => { e.stopPropagation(); if (mp) onOpen(mp) }} className="flex w-full min-w-0 items-center gap-2 text-left">
                                <span className="relative block aspect-[9/16] w-8 shrink-0 overflow-hidden rounded bg-muted">
                                  {mp?.thumbnailUrl ? <img src={mp.thumbnailUrl} alt="" loading="lazy" className="size-full object-cover" /> : <Play className="absolute inset-0 m-auto size-3 text-muted-foreground" />}
                                </span>
                                <span className="line-clamp-2 min-w-0 font-medium">{r.title || t('common.noContent')}</span>
                              </button>
                            </td>
                            <td className="px-2">{postTypeLabel(r.format)}</td>
                            <td className="px-2">{r.pillar ? t('common.pillarN', { n: r.pillar }) : '—'}</td>
                            <td className="max-w-[8rem] truncate px-2">{r.hookType ?? '—'}</td>
                            <td className="whitespace-nowrap px-2 text-xs text-muted-foreground">{fmtDateTime(r.publishedAt)}</td>
                            <td className="px-2 text-right tabular-nums">{fmtCompact(r.views)}</td>
                            <td className="px-2 text-right tabular-nums">{fmtCompact(r.reach)}</td>
                            <td className="px-2 text-right tabular-nums">{pct1(r.er)}</td>
                            <td className={`px-2 text-right tabular-nums ${r.index !== null && r.index >= 1.5 ? 'font-medium text-emerald-600 dark:text-emerald-400' : r.index !== null && r.index < 0.67 ? 'text-red-600 dark:text-red-400' : ''}`}>{mult(r.index)}</td>
                            <td className="px-2 text-right tabular-nums">{fmtInt(r.reactions)}</td>
                            <td className="px-2 text-right tabular-nums">{fmtInt(r.comments)}</td>
                            <td className="px-2 text-right tabular-nums">{fmtInt(r.shares)}</td>
                            <td className="px-2 text-right tabular-nums">{fmtInt(r.clicks)}</td>
                            <td className="px-2 text-right tabular-nums">{dec1(r.avgWatchS)}</td>
                            <td className="px-2"><GradeBadge grade={r.grade} /></td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
