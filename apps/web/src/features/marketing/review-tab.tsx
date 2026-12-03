import { useMemo } from 'react'
import { Loader2, RefreshCw, X } from 'lucide-react'
import type { MktPost } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { marketingI18n } from '@/i18n/marketing'
import { MiniThumb, PlatformBadge, StatusPill, VerdictBadge, displayTitle, postTime, useChMap, verdictOf } from './post-ui'
import { ErrorCard, PlatformAvatar } from './mkt-common'
import { fmtDateTime, useAnalysisStatus, usePosts, useReanalyze, useRunAnalysis } from './marketing-api'

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: string }) {
  return (
    <div className="rounded-[14px] border bg-card px-3.5 py-3 shadow-xs">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`text-xl font-semibold tabular-nums ${tone ?? ''}`}>{value}</div>
    </div>
  )
}

export function ReviewTab({ channel, platform, onOpen }: { channel: string; platform: string; onOpen: (p: MktPost) => void }) {
  const t = marketingI18n.useT()
  const { meta } = useChMap()
  const from = useMemo(() => new Date(Date.now() - 3600_000).toISOString(), [])
  const q = usePosts({ channelId: channel || undefined, platform: platform || undefined, from, limit: 200 })
  const st = useAnalysisStatus()
  const run = useRunAnalysis()
  const re = useReanalyze()
  const list = useMemo(
    () => (q.data ?? []).filter((p) => p.status === 'scheduled' || p.status === 'draft').sort((a, b) => (postTime(a) ?? '9').localeCompare(postTime(b) ?? '9')),
    [q.data],
  )
  const u = st.data?.upcoming
  const busy = run.isPending || !!st.data?.running
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="shrink-0 space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label={t('review.total')} value={u?.total ?? list.length} />
          <Stat label={t('review.passed')} value={u?.dat ?? list.filter((p) => verdictOf(p) === 'dat').length} tone="text-emerald-600 dark:text-emerald-400" />
          <Stat label={t('review.needsFixes')} value={u?.canSua ?? list.filter((p) => verdictOf(p) === 'can-sua').length} tone="text-warn-foreground" />
          <Stat label={t('review.notChecked')} value={u?.chuaKiem ?? list.filter((p) => verdictOf(p) === 'chua-kiem').length} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button className="h-9" disabled={busy} onClick={() => run.mutate('upcoming')}>
            {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />}{t('review.checkUpcoming')}
          </Button>
          <Button variant="outline" className="h-9" disabled={busy} onClick={() => run.mutate('recent')}>{t('review.analyze90d')}</Button>
          {st.data?.running ? <span className="text-xs text-muted-foreground">{t('review.analyzing')}</span> : null}
          {run.isError ? <span className="text-xs text-destructive">{run.error instanceof Error ? run.error.message : t('review.runError')}</span> : null}
          {st.data?.lastError ? <span className="text-xs text-destructive">{st.data.lastError}</span> : null}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
        {q.isPending ? <Skeleton className="h-64" /> : q.isError ? <ErrorCard error={q.error} onRetry={() => void q.refetch()} /> : list.length === 0 ? (
          <Card className="rounded-[14px] border bg-card shadow-xs"><CardContent className="text-sm text-muted-foreground">{t('review.empty')}</CardContent></Card>
        ) : (
          <ul className="space-y-2">
            {list.map((p) => {
              const m = meta(p)
              const v = verdictOf(p)
              const a = p.analysis?.status === 'done' ? p.analysis : null
              const failed = a ? a.checks.filter((c) => !c.ok) : []
              return (
                <li key={p.id} className={`flex min-w-0 gap-3 rounded-[14px] border border-l-4 bg-card p-2.5 shadow-xs ${m.color.bar}`}>
                  <button type="button" onClick={() => onOpen(p)} aria-label={t('posts.viewPostAria')}><MiniThumb p={p} tint={m.color.tint} className="w-14" /></button>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                      <PlatformAvatar url={m.avatarUrl} name={m.name} size="size-4" />
                      <span className="min-w-0 truncate">{m.name}</span>
                      <PlatformBadge platform={p.platform} />
                      <span className="tabular-nums">{fmtDateTime(postTime(p))}</span>
                      {p.status === 'draft' ? <StatusPill status="draft" /> : null}
                    </div>
                    <button type="button" onClick={() => onOpen(p)} className="block w-full text-left font-medium leading-snug hover:underline"><span className="line-clamp-2 break-words">{displayTitle(p)}</span></button>
                    {a?.hook ? <p className="line-clamp-2 break-words text-sm italic text-muted-foreground">“{a.hook}”</p> : null}
                    {failed.length > 0 ? (
                      <ul className="space-y-0.5 text-xs">
                        {failed.map((c) => (
                          <li key={c.key} className="flex items-start gap-1 text-amber-700 dark:text-amber-400">
                            <X className="mt-0.5 size-3.5 shrink-0" /><span className="min-w-0 break-words">{c.label}{c.note ? ` — ${c.note}` : ''}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <VerdictBadge verdict={v} />
                      <Button variant="outline" size="sm" className="h-7" disabled={re.isPending && re.variables === p.id} onClick={() => re.mutate(p.id)}>
                        {re.isPending && re.variables === p.id ? <Loader2 className="animate-spin" /> : <RefreshCw />}{t('postSheet.reanalyze')}
                      </Button>
                      <Button variant="ghost" size="sm" className="h-7" onClick={() => onOpen(p)}>{t('common.view')}</Button>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
