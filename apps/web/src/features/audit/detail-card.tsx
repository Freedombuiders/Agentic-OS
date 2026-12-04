import { type AuditBucket, type AuditDimension, type ContentAudit } from '@aios/shared'
import { useLocale } from '@/lib/i18n'
import { auditI18n } from '@/i18n/audit'
import { fmtCompact, fmtX } from './audit-api'

export function VideoCard({ v, locale }: { v: ContentAudit['videos'][number]; locale: ReturnType<typeof useLocale> }) {
  const t = auditI18n.useT()
  const inner = (
    <>
      <div className="relative aspect-[9/12] w-full overflow-hidden rounded-lg bg-muted">
        {v.thumb ? <img src={v.thumb} alt="" loading="lazy" className="size-full object-cover" /> : <div className="grid size-full place-items-center text-2xl text-muted-foreground/50" aria-hidden>▶</div>}
        <span className="absolute top-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white capitalize">{v.platform}</span>
      </div>
      <p className="mt-2 line-clamp-1 text-xs font-medium">{v.title}</p>
      <p className="truncate text-[11px] text-muted-foreground">{v.channelName} · {new Date(v.publishedAt).toLocaleDateString(locale === 'vi' ? 'vi-VN' : 'en-US', { month: 'short', day: 'numeric' })}</p>
      <div className="mt-1.5 flex flex-wrap gap-1 text-[11px] font-semibold tabular-nums">
        {v.ratio != null && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" title={t('vsBaseline')}>{fmtX(v.ratio)}</span>}
        {v.value != null && <span className="rounded-full bg-accent px-2 py-0.5 text-accent-foreground" title={v.estimated ? t('estimated') : undefined}>{v.estimated ? '~' : ''}{fmtCompact(v.value, locale)}</span>}
        {v.shareRate != null && <span className="rounded-full bg-orange-100 px-2 py-0.5 text-orange-700 dark:bg-orange-950 dark:text-orange-300">{v.shareRate >= 10 ? Math.round(v.shareRate) : v.shareRate.toFixed(1)}%</span>}
      </div>
    </>
  )
  const cls = 'block w-36 shrink-0 rounded-xl p-1.5 text-left outline-none transition-colors hover:bg-inner focus-visible:ring-2 focus-visible:ring-ring'
  return v.permalink ? <a href={v.permalink} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a> : <div className={cls}>{inner}</div>
}

export function DetailCard({ audit, dimension, bucket }: { audit: ContentAudit; dimension: AuditDimension; bucket: AuditBucket | undefined }) {
  const t = auditI18n.useT()
  const locale = useLocale()
  if (!bucket) return <div className="rounded-[14px] border bg-card p-4 text-sm text-muted-foreground shadow-xs">{t('noBuckets')}</div>
  const bullets = audit.insights.find((i) => i.dimension === dimension && i.key === bucket.key)?.bullets ?? []
  const byId = new Map(audit.videos.map((v) => [v.postId, v]))
  const videos = bucket.evidence.map((id) => byId.get(id)).filter((v): v is NonNullable<typeof v> => !!v)
  return (
    <div className="min-w-0 rounded-[14px] border bg-card p-4 shadow-xs">
      <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{t(`sel.${dimension}`)}</p>
      <h3 className="mt-1 text-2xl font-bold">{bucket.label}</h3>
      {bullets.length > 0 ? (
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm marker:text-primary">{bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>
      ) : <p className="mt-3 text-sm text-muted-foreground">{t('noInsight')}</p>}
      <p className="mt-5 mb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{t('supporting')}</p>
      {videos.length === 0 ? <p className="text-sm text-muted-foreground">{t('noVideos')}</p> : (
        <div className="-mx-1 flex gap-2 overflow-x-auto pb-2">{videos.map((v) => <VideoCard key={v.postId} v={v} locale={locale} />)}</div>
      )}
    </div>
  )
}
