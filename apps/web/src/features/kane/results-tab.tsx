import { Link } from 'react-router'
import { ArrowRight, BookOpen, Sparkles, TrendingUp } from 'lucide-react'
import { KANE_PLATFORM_LABELS } from '@aios/shared'
import { useKaneLabels } from './labels-en'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ContentListTab } from '@/features/marketing/content/content-list'
import { kaneI18n } from '@/i18n/kane'
import { useLocale } from '@/lib/i18n'
import { errMsg, fmtDate, fmtNum, useBoard } from './kane-api'
import { EmptyState, TierChip } from './kane-ui'

export function ResultsTab() {
  const t = kaneI18n.useT()
  const labels = useKaneLabels()
  const locale = useLocale()
  const board = useBoard()
  const jobs = (board.data?.jobs ?? []).filter((j) => j.stage === 'ranked' || j.stage === 'published').sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain pb-6">
      <div className="grid gap-3 md:grid-cols-3">
        {[
          { to: '/content/audit', icon: Sparkles, title: t('results.card.auditTitle'), desc: t('results.card.auditDesc') },
          { to: '/social', icon: TrendingUp, title: t('results.card.socialTitle'), desc: t('results.card.socialDesc') },
          { to: '/marketing/learn', icon: BookOpen, title: t('results.card.lessonsTitle'), desc: t('results.card.lessonsDesc') },
        ].map((c) => (
          <Link key={c.to} to={c.to} className="group rounded-[14px] outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Card className="rounded-[14px] shadow-xs transition-colors group-hover:border-primary"><CardContent className="flex items-center gap-3 p-4">
              <c.icon className="size-5 text-primary" aria-hidden />
              <div className="min-w-0 flex-1"><p className="font-semibold">{c.title}</p><p className="text-sm text-muted-foreground">{c.desc}</p></div>
              <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
            </CardContent></Card>
          </Link>
        ))}
      </div>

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
