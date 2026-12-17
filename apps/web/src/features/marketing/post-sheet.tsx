import { Check, ExternalLink, Loader2, RefreshCw, X } from 'lucide-react'
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import type { MktPost } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { intlLocale, useLocale } from '@/lib/i18n'
import { marketingI18n } from '@/i18n/marketing'
import { GradeBadge, StatusPill, VerdictBadge, fbEmbedSrc, fbHref, isVerticalPost, isVideoPost, postTypeLabel, useChMap } from './post-ui'
import { PlatformAvatar } from './mkt-common'
import { platformName, fmtCompact, fmtDateTime, fmtNum, useReanalyze } from './marketing-api'
import { usePostCurve } from './channel-api'

const MS_ORDER = ['1h', '6h', '24h', '3d', '7d', '28d']

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[10px] border bg-card px-2.5 py-1.5 shadow-xs">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="font-semibold tabular-nums">{children}</div>
    </div>
  )
}

function Curve({ postId }: { postId: string }) {
  const t = marketingI18n.useT()
  const c = usePostCurve(postId)
  if (!c.data) return null
  const curveConfig = {
    me: { label: t('postSheet.thisPost'), color: 'var(--primary)' },
    med: { label: t('postSheet.pageMedian'), color: 'var(--muted-foreground)' },
  } satisfies ChartConfig
  const useReach = c.data.curve.some((p) => p.reach !== null)
  const key = useReach ? 'reach' : 'views'
  const pts = MS_ORDER.map((m) => ({
    m, me: c.data.curve.find((p) => p.milestone === m)?.[key] ?? null, med: c.data.medianCurve.find((p) => p.milestone === m)?.[key] ?? null,
  })).filter((p) => p.me !== null || p.med !== null)
  if (pts.filter((p) => p.me !== null).length < 1) return <p className="text-xs text-muted-foreground">{t('postSheet.noCurve')}</p>
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="font-medium">{t('postSheet.byMilestone', { metric: useReach ? t('postSheet.stat.reach') : t('postSheet.stat.views') })}</span>
        <span className="flex items-center gap-3 text-muted-foreground"><span className="flex items-center gap-1"><span className="h-0.5 w-4 bg-primary" />{t('postSheet.thisPost')}</span><span className="flex items-center gap-1"><span className="w-4 border-t-2 border-dashed border-muted-foreground" />{t('postSheet.pageMedian')}</span></span></div>
      <ChartContainer config={curveConfig} className="h-36 w-full">
        <LineChart data={pts} margin={{ left: 0, right: 8, top: 4 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="m" tickLine={false} axisLine={false} />
          <YAxis width={44} tickLine={false} axisLine={false} tickFormatter={(v: number) => fmtCompact(v)} />
          <ChartTooltip content={<ChartTooltipContent labelFormatter={(l) => t('postSheet.milestoneLabel', { m: String(l) })} />} />
          <Line isAnimationActive={false} dataKey="med" type="monotone" stroke="var(--color-med)" strokeWidth={2} strokeDasharray="5 4" dot={false} connectNulls />
          <Line isAnimationActive={false} dataKey="me" type="monotone" stroke="var(--color-me)" strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
        </LineChart>
      </ChartContainer>
    </div>
  )
}

function Metrics({ post }: { post: MktPost }) {
  const t = marketingI18n.useT()
  const locale = useLocale()
  const m = post.metrics
  const c = usePostCurve(m ? post.id : undefined)
  if (!m) return null
  const st = c.data?.stats
  const pctWatch = st && st.avgWatchS !== null && st.lengthS ? (st.avgWatchS / st.lengthS) * 100 : null
  const d1 = (n: number | null | undefined) => (n === null || n === undefined ? '—' : new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 1 }).format(n))
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2 text-sm">
        <Stat label={t('postSheet.stat.views')}>{fmtNum(m.views)}</Stat>
        <Stat label={t('postSheet.stat.reach')}>{fmtNum(m.reach)}</Stat>
        <Stat label={t('postSheet.stat.reactions')}>{fmtNum(m.reactions)}</Stat>
        <Stat label={t('postSheet.stat.comments')}>{fmtNum(m.comments)}</Stat>
        <Stat label={t('postSheet.stat.shares')}>{fmtNum(m.shares)}</Stat>
        <Stat label={t('postSheet.stat.vsBaseline')}>
          <span className="flex items-center gap-1.5">{m.outlier !== null ? `×${d1(m.outlier)}` : '—'}<GradeBadge grade={m.grade} /></span>
        </Stat>
        {st ? (
          <>
            <Stat label={t('postSheet.stat.avgWatch')}>{st.avgWatchS !== null ? `${d1(st.avgWatchS)}s` : '—'}</Stat>
            <Stat label={t('postSheet.stat.length')}>{st.lengthS ? `${d1(st.lengthS)}s` : '—'}</Stat>
            <Stat label={t('postSheet.stat.pctWatched')}>{pctWatch !== null ? `${d1(pctWatch)}%` : '—'}</Stat>
            <Stat label={t('postSheet.stat.clicks')}>{fmtNum(st.clicks)}</Stat>
            <Stat label={t('postSheet.stat.follows')}>{fmtNum(st.follows)}</Stat>
          </>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        {t('postSheet.measuredAt', { time: fmtDateTime(m.capturedAt) })}{m.ageHours !== null ? t('postSheet.postAge', { h: Math.round(m.ageHours) }) : ''}
      </p>
      <Curve postId={post.id} />
    </div>
  )
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return <><dt>{k}</dt><dd className="min-w-0 break-words text-foreground">{children}</dd></>
}

function Analysis({ post }: { post: MktPost }) {
  const t = marketingI18n.useT()
  const re = useReanalyze()
  const a = post.analysis
  const done = a && a.status === 'done'
  return (
    <div className="space-y-3 rounded-[14px] border bg-card p-3 shadow-xs">
      <div className="flex items-center gap-2">
        <h4 className="font-semibold">{t('postSheet.analysisTitle')}</h4>
        {a ? <VerdictBadge verdict={a.verdict} /> : null}
        <Button variant="outline" size="sm" className="ml-auto h-8" disabled={re.isPending} onClick={() => re.mutate(post.id)}>
          {re.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />}{t('postSheet.reanalyze')}
        </Button>
      </div>
      {re.isError ? <p className="text-xs text-destructive">{re.error instanceof Error ? re.error.message : t('postSheet.analyzeError')}</p> : null}
      {!done ? (
        <p className="text-sm text-muted-foreground">{a?.status === 'pending' ? t('postSheet.analysisPending') : a?.status === 'error' ? t('postSheet.analysisError') : t('postSheet.analysisNone')}</p>
      ) : (
        <>
          {a.hook ? <blockquote className="border-l-2 border-primary pl-3 italic">“{a.hook}”</blockquote> : null}
          <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-y-1.5 text-muted-foreground">
            <Row k={t('postSheet.row.hookType')}>{a.hookTypeLabel ?? '—'}</Row>
            <Row k={t('postSheet.row.formula')}>{a.formulaLabel ?? '—'}</Row>
            <Row k={t('postSheet.row.pillar')}>{a.pillar ? `${t('common.pillarN', { n: a.pillar })}${a.pillarLabel ? ` · ${a.pillarLabel}` : ''}` : '—'}</Row>
            <Row k={t('postSheet.row.format4a')}>{a.format4a ?? '—'}</Row>
            <Row k={t('postSheet.row.cta')}>{a.cta ?? '—'}</Row>
            <Row k={t('postSheet.row.hookScore')}>{a.hookScore !== null ? `★ ${a.hookScore}/5` : '—'}{a.reason ? <span className="block text-xs text-muted-foreground">{a.reason}</span> : null}</Row>
          </dl>
          {a.checks.length > 0 ? (
            <ul className="space-y-1">
              {a.checks.map((c) => (
                <li key={c.key} className="flex items-start gap-1.5">
                  {c.ok ? <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" /> : <X className="mt-0.5 size-4 shrink-0 text-destructive" />}
                  <span className="min-w-0"><span className={c.ok ? '' : 'font-medium'}>{c.label}</span>{c.note ? <span className="text-muted-foreground"> — {c.note}</span> : null}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </div>
  )
}

export function PostSheet({ post, onClose }: { post: MktPost | null; onClose: () => void }) {
  const t = marketingI18n.useT()
  const { meta } = useChMap()
  const m = post ? meta(post) : null
  const video = post ? isVideoPost(post) || isVerticalPost(post) : false
  const vertical = post && isVerticalPost(post)
  const src = post ? fbEmbedSrc(post, vertical ? 320 : 500) : null
  return (
    <Sheet open={!!post} onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent className="overflow-y-auto sm:max-w-xl">
        {post && m ? (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2"><PlatformAvatar url={m.avatarUrl} name={m.name} />{m.name}</SheetTitle>
              <SheetDescription>{platformName(post.platform)}</SheetDescription>
            </SheetHeader>
            <div className="space-y-4 px-4 pb-4 text-sm">
              {src ? (
                <div className="space-y-1">
                  <div className={`mx-auto w-full overflow-hidden rounded-[10px] border bg-muted ${vertical ? 'aspect-[9/16] max-w-[320px]' : video ? 'aspect-video max-w-[500px]' : 'h-[500px] max-w-[500px]'}`}>
                    <iframe key={src} src={src} title={t('postSheet.previewTitle')} loading="lazy" className="size-full border-0"
                      allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share" allowFullScreen />
                  </div>
                  <p className="text-center text-xs text-muted-foreground">
                    {t('postSheet.cantPreview')} <a href={fbHref(post) ?? '#'} target="_blank" rel="noreferrer" className="text-primary underline">{t('postSheet.openOnFacebook')}</a>
                  </p>
                </div>
              ) : post.thumbnailUrl ? (
                <img src={post.thumbnailUrl} alt="" className={`mx-auto rounded-[10px] border object-cover ${isVerticalPost(post) ? 'aspect-[9/16] max-w-[260px]' : 'max-h-96 object-contain'}`} />
              ) : null}
              <div className="flex items-center gap-2"><StatusPill status={post.status} /></div>
              {post.errorMessage ? <p className="rounded-[10px] bg-destructive/10 p-3 text-destructive">{post.errorMessage}</p> : null}
              <Metrics post={post} />
              <Analysis post={post} />
              {post.title ? <h3 className="text-base font-semibold leading-snug">{post.title}</h3> : null}
              <p className="whitespace-pre-wrap break-words">{post.text || t('common.noContentCap')}</p>
              <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-y-2 text-muted-foreground">
                <dt>{t('postSheet.meta.page')}</dt><dd className="text-foreground">{m.name}</dd>
                <dt>{t('postSheet.meta.platform')}</dt><dd className="text-foreground">{platformName(post.platform)}</dd>
                <dt>{t('postSheet.meta.type')}</dt><dd className="text-foreground">{post.postType ? postTypeLabel(post.postType) : '—'}</dd>
                <dt>{t('postSheet.meta.source')}</dt><dd className="text-foreground">{post.source === 'scheduler' ? t('postSheet.meta.sourceScheduler') : t('postSheet.meta.sourcePage')}</dd>
                <dt>{t('postSheet.meta.scheduled')}</dt><dd className="text-foreground">{fmtDateTime(post.scheduledAt)}</dd>
                <dt>{t('postSheet.meta.published')}</dt><dd className="text-foreground">{fmtDateTime(post.publishedAt)}</dd>
                <dt>{t('postSheet.meta.mediaCount')}</dt><dd className="text-foreground">{post.mediaCount ?? '—'}</dd>
              </dl>
              {post.permalink ? (
                <Button asChild variant="outline" className="h-9">
                  <a href={post.permalink} target="_blank" rel="noreferrer"><ExternalLink />{t('social.openPost')}</a>
                </Button>
              ) : null}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
