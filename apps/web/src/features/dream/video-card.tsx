import type { ReactNode } from 'react'
import { Clapperboard, Eye, Loader2, PenLine, Sparkles } from 'lucide-react'
import type { AgentTask, DreamVideoFull } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { PlatformIcon } from '@/components/social-icons'
import { dreamI18n } from '@/i18n/dream'
import { useLocale } from '@/lib/i18n'
import { CloneStatusBadge } from './clone-video'
import { fmtFullDate, fmtPostedDate, isRecent, isVertical, timeAgo } from './video-format'
import { fmtPct, fmtRatio, fmtViews, PLATFORM_LABEL } from './dream-api'

export function VideoCard({
  v, busy, onOpen, onAnalyze, cloneTask, onClone, extra, selected, onToggle,
}: { v: DreamVideoFull; busy: boolean; onOpen: () => void; onAnalyze: () => void; cloneTask?: AgentTask; onClone: () => void; extra?: ReactNode; selected?: boolean; onToggle?: () => void }) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const vertical = isVertical(v)
  const status = v.analysisStatus
  const running = status === 'queued' || status === 'running'
  const recent = isRecent(v.postedAt)
  const postedDate = fmtPostedDate(v.postedAt, locale)
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={t('videoCard.openAria', { title: v.title })}
      onClick={onOpen}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen() } }}
      className="group cursor-pointer overflow-hidden rounded-[14px] border bg-card shadow-xs text-left outline-none transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className={`relative w-full overflow-hidden bg-muted ${vertical ? 'aspect-[9/16]' : 'aspect-video'}`}>
        {v.thumbnail ? <img src={v.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" /> : null}
        <Badge variant="secondary" className="absolute left-2 top-2"><PlatformIcon platform={v.platform} colored />{PLATFORM_LABEL[v.platform] ?? v.platform} · {t(v.kind === 'post' ? 'kind.post' : 'kind.video')}</Badge>
        {onToggle ? (
          <span className="absolute left-2 top-10 rounded bg-background/90 p-1" onClick={(e) => e.stopPropagation()}>
            <Checkbox checked={!!selected} onCheckedChange={onToggle} aria-label={t('videoCard.selectAria', { title: v.title })} />
          </span>
        ) : null}
        <div className="absolute right-2 top-2 flex flex-wrap justify-end gap-1">
          {recent ? <Badge className="bg-emerald-600 text-white shadow-xs">{t('videoCard.new')}</Badge> : null}
          {status === 'done' ? <Badge>{t('videoCard.analyzed')}</Badge> : null}
          {running ? <Badge variant="outline" className="bg-background"><Loader2 className="animate-spin" /> {t('videoCard.analyzing')}</Badge> : null}
          {status === 'error' ? <Badge variant="destructive">{t('videoCard.failed')}</Badge> : null}
        </div>
        <div className="absolute inset-x-0 bottom-0 flex justify-center gap-2 bg-gradient-to-t from-black/60 to-transparent p-3 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
          {status === 'done' ? (
            <Button size="sm" onClick={(e) => { e.stopPropagation(); onOpen() }}><Eye /> {t('videoCard.viewAnalysis')}</Button>
          ) : (
            <Button size="sm" disabled={busy || running} onClick={(e) => { e.stopPropagation(); onAnalyze() }}>
              {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} {t('videoCard.analyze')}
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); onClone() }}>{v.kind === 'post' ? <PenLine /> : <Clapperboard />} {t('videoCard.clone')}</Button>
        </div>
      </div>
      <div className="space-y-2 p-3">
        <p className="line-clamp-2 text-sm font-medium leading-snug">{v.title}</p>
        <p className="truncate text-xs text-muted-foreground" title={fmtFullDate(v.postedAt, locale)}>
          {v.channelHandle || v.channelName} · {timeAgo(v.postedAt, locale)}{postedDate ? ` (${postedDate})` : ''}
        </p>
        <div className="flex flex-wrap gap-1.5 text-xs">
          <span className="rounded bg-ok px-1.5 py-0.5 font-semibold text-ok-foreground">{v.ratio === null ? '—' : fmtRatio(v.ratio, locale)}</span>
          {v.views === null && (v.likes !== null || v.comments !== null) ? (
            // Instagram, LinkedIn: không có lượt xem, hiện like và comment
            <>
              {v.likes !== null ? <span className="rounded bg-muted px-1.5 py-0.5">{t('picks.likes', { n: fmtViews(v.likes, locale) })}</span> : null}
              {v.comments !== null ? <span className="rounded bg-muted px-1.5 py-0.5">{t('picks.comments', { n: fmtViews(v.comments, locale) })}</span> : null}
            </>
          ) : (
            <>
              <span className="rounded bg-muted px-1.5 py-0.5">{t('common.views', { views: fmtViews(v.views, locale) })}</span>
              <span className="rounded bg-muted px-1.5 py-0.5">{t('common.engagement', { pct: fmtPct(v.engagement, locale) })}</span>
            </>
          )}
        </div>
        {cloneTask ? <CloneStatusBadge task={cloneTask} /> : null}
        {extra}
      </div>
    </div>
  )
}
