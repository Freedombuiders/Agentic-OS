import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, BookOpen, Megaphone, Repeat2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { KANE_PLATFORM_LABELS, type KaneWinner } from '@aios/shared'
import { useScope } from '@/components/scope-bar'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { AuditSection } from '@/features/audit/audit-section'
import { ContentListTab } from '@/features/marketing/content/content-list'
import { growthI18n } from '@/i18n/growth'
import { kaneI18n } from '@/i18n/kane'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useKaneLabels } from './labels-en'
import { errMsg, fmtDate, fmtNum, useBoard } from './kane-api'
import { useGrowth, useRemix } from './growth-api'
import { Chip, EmptyState, TierChip } from './kane-ui'

type Inner = 'winners' | 'formulas' | 'lessons' | 'posts'

function WinnerCard({ w }: { w: KaneWinner }) {
  const g = growthI18n.useT()
  const locale = useLocale()
  const remix = useRemix((n) => toast.success(g('growth.remixDone', { n }), { action: { label: g('growth.seeIdeas'), onClick: () => { location.assign('/content/ideas') } } }))
  const n = w.remixChannelIds.length
  return (
    <article className="flex flex-col gap-2 rounded-[14px] border bg-card p-4 shadow-xs">
      <div className="flex items-start gap-2">
        <h3 className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold">{w.jobId ? <Link to={`/content/posts/${w.jobId}`} className="hover:text-primary hover:underline">{w.title}</Link> : w.title}</h3>
        <Chip tone="ok">{g('growth.vsBaseline', { x: w.ratio.toFixed(1) })}</Chip>
      </div>
      <p className="text-xs text-muted-foreground">{w.channelName} · {w.platform in KANE_PLATFORM_LABELS ? KANE_PLATFORM_LABELS[w.platform as keyof typeof KANE_PLATFORM_LABELS] : w.platform} · {g('growth.views', { n: fmtNum(w.views, locale) })}</p>
      {w.hook && <p className="line-clamp-2 text-[13px]">{w.hook}</p>}
      <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
        <Button size="sm" disabled={n === 0 || !w.jobId || remix.isPending} onClick={() => w.jobId && remix.mutate({ id: w.jobId, channelIds: w.remixChannelIds })}>
          <Repeat2 />{n === 1 ? g('growth.remixOne') : g('growth.remix', { n })}
        </Button>
        <Button size="sm" variant="outline" asChild><Link to="/content/format"><Save />{g('growth.saveFormula')}</Link></Button>
        <Button size="sm" variant="outline" asChild><Link to="/marketing/ads"><Megaphone />{g('growth.sendAds')}</Link></Button>
      </div>
    </article>
  )
}

function WinnersPane() {
  const g = growthI18n.useT()
  const locale = useLocale()
  const scope = useScope()
  const q = useGrowth({ brandId: scope.brandId, channelId: scope.channelId, days: 30 })
  if (q.isPending) return <Skeleton className="h-60" />
  if (q.isError) return <p className="text-sm text-destructive">{g('growth.loadError', { msg: errMsg(q.error, locale) })}</p>
  const { winners, leaderboard } = q.data
  const ranked = [...leaderboard].sort((a, b) => (b.lift ?? -1) - (a.lift ?? -1))
  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">{g('growth.winners')}</h2>
        {winners.length === 0 ? <EmptyState title={g('growth.winnersEmpty')} /> : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{winners.map((w, i) => <WinnerCard key={`${w.channelId}-${w.jobId ?? i}`} w={w} />)}</div>
        )}
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">{g('growth.leaderboard')}</h2>
        {ranked.length === 0 ? <EmptyState title={g('growth.leaderEmpty')} /> : (
          <div className="overflow-x-auto rounded-[14px] border bg-card shadow-xs">
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr className="border-b bg-inner text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">{g('growth.col.rank')}</th><th className="font-medium">{g('growth.col.channel')}</th><th className="font-medium">{g('growth.col.brand')}</th>
                <th className="text-right font-medium">{g('growth.col.views7d')}</th><th className="px-3 text-right font-medium">{g('growth.col.lift')}</th><th className="text-right font-medium">{g('growth.col.winRate')}</th><th className="px-3 text-right font-medium">{g('growth.col.plan')}</th>
              </tr></thead>
              <tbody>
                {ranked.map((r, i) => (
                  <tr key={r.channelId} className="border-b last:border-0">
                    <td className="px-3 py-2 tabular-nums text-muted-foreground">{i + 1}</td>
                    <td><Link to={`/channels/${r.channelId}`} className="font-medium hover:text-primary hover:underline">{r.name}</Link> <span className="text-xs text-muted-foreground">{r.platform}</span></td>
                    <td className="text-muted-foreground">{r.brandName ?? '—'}</td>
                    <td className="text-right tabular-nums">{fmtNum(r.views7d, locale)}</td>
                    <td className="px-3 text-right">{r.lift == null ? '—' : <span className={cn('inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums', r.lift >= 1 ? 'bg-ok text-ok-foreground' : 'bg-warn text-warn-foreground')}>{r.lift.toFixed(1)}×</span>}</td>
                    <td className="text-right tabular-nums">{r.winRate == null ? '—' : `${Math.round(r.winRate * (r.winRate <= 1 ? 100 : 1))}%`}</td>
                    <td className="px-3 text-right tabular-nums">{r.postsDone}/{r.postsPlanned}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function PostsPane() {
  const t = kaneI18n.useT()
  const labels = useKaneLabels()
  const locale = useLocale()
  const board = useBoard()
  const jobs = (board.data?.jobs ?? []).filter((j) => j.stage === 'ranked' || j.stage === 'published').sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">{t('results.publishedHeading')}</h2>
        {board.isLoading ? <Skeleton className="h-40" /> : board.isError ? <p className="text-sm text-destructive">{t('results.loadError', { msg: errMsg(board.error, locale) })}</p> : jobs.length === 0 ? (
          <EmptyState title={t('results.emptyTitle')}><p>{t('results.emptyDesc')}</p></EmptyState>
        ) : (
          <div className="overflow-x-auto rounded-[14px] border bg-card shadow-xs">
            <table className="w-full min-w-[680px] text-sm">
              <thead><tr className="border-b bg-inner text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">{t('results.colPost')}</th><th className="font-medium">{t('results.colRank')}</th><th className="text-right font-medium">{t('results.colRatio')}</th><th className="px-3 font-medium">{t('results.colFormat')}</th><th className="font-medium">{t('results.colPlatform')}</th><th className="text-right font-medium">{t('results.colD7Views')}</th><th className="px-3 text-right font-medium">{t('results.colPublished')}</th>
              </tr></thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id} className="border-b last:border-0">
                    <td className="max-w-72 px-3 py-2"><Link to={`/content/posts/${j.id}`} className="line-clamp-2 font-medium hover:text-primary hover:underline">{j.title}</Link><span className="text-xs text-muted-foreground">{labels.media[j.media]}</span></td>
                    <td>{j.tier ? <TierChip tier={j.tier} /> : <span className="text-xs text-muted-foreground">{t('results.measuring')}</span>}</td>
                    <td className="text-right tabular-nums">{j.ratio != null ? `x${j.ratio.toFixed(1)}` : '—'}</td>
                    <td className="px-3">{j.formatId ? <Link to={`/content/format?f=${j.formatId}`} className="hover:text-primary hover:underline" title={t('results.openFormat')}>{j.formatName}</Link> : '—'}</td>
                    <td className="text-xs">{j.platforms.map((p) => KANE_PLATFORM_LABELS[p]).join(', ')}</td>
                    <td className="text-right tabular-nums">{fmtNum(j.publications.reduce((s, x) => s + (x.metrics.d7 ?? 0), 0) || null, locale)}</td>
                    <td className="px-3 text-right">{fmtDate(j.publishedAt, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">{t('results.allGenbotHeading')}</h2>
        <ContentListTab />
      </section>
    </div>
  )
}

export function ResultsTab() {
  const g = growthI18n.useT()
  const [tab, setTab] = useState<Inner>('winners')
  const tabs: Array<[Inner, string]> = [['winners', g('growth.tab.winners')], ['formulas', g('growth.tab.formulas')], ['lessons', g('growth.tab.lessons')], ['posts', g('growth.tab.posts')]]
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 flex-wrap gap-1.5" role="tablist">
        {tabs.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={cn('rounded-full border px-3 py-1 text-[13px] font-medium', tab === k ? 'border-tint-border bg-tint text-tint-foreground' : 'text-muted-foreground hover:bg-muted')}>{label}</button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
        {tab === 'winners' && <WinnersPane />}
        {tab === 'formulas' && <AuditSection />}
        {tab === 'lessons' && (
          <Link to="/marketing/learn" className="group inline-flex max-w-xl items-center gap-3 rounded-[14px] border bg-card p-4 shadow-xs hover:border-primary">
            <BookOpen className="size-5 text-primary" aria-hidden />
            <span className="min-w-0 flex-1"><b className="block text-sm">{g('growth.openLessons')}</b><span className="text-sm text-muted-foreground">{g('growth.lessonsDesc')}</span></span>
            <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
          </Link>
        )}
        {tab === 'posts' && <PostsPane />}
      </div>
    </div>
  )
}
