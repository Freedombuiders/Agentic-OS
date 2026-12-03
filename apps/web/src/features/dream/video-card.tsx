import type { ReactNode } from 'react'
import { Clapperboard, Eye, Loader2, Sparkles } from 'lucide-react'
import type { AgentTask, DreamVideoFull } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { PlatformIcon } from '@/components/social-icons'
import { CloneStatusBadge } from './clone-video'
import { isVertical, timeAgo } from './video-format'
import { fmtPct, fmtRatio, fmtViews, PLATFORM_LABEL } from './dream-api'

export function VideoCard({
  v, busy, onOpen, onAnalyze, cloneTask, onClone, extra,
}: { v: DreamVideoFull; busy: boolean; onOpen: () => void; onAnalyze: () => void; cloneTask?: AgentTask; onClone: () => void; extra?: ReactNode }) {
  const vertical = isVertical(v)
  const status = v.analysisStatus
  const running = status === 'queued' || status === 'running'
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Mở phân tích video ${v.title}`}
      onClick={onOpen}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen() } }}
      className="group cursor-pointer overflow-hidden rounded-lg border bg-card text-left outline-none transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className={`relative w-full overflow-hidden bg-muted ${vertical ? 'aspect-[9/16]' : 'aspect-video'}`}>
        {v.thumbnail ? <img src={v.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" /> : null}
        <Badge variant="secondary" className="absolute left-2 top-2"><PlatformIcon platform={v.platform} colored />{PLATFORM_LABEL[v.platform] ?? v.platform}</Badge>
        {status === 'done' ? <Badge className="absolute right-2 top-2">Đã phân tích</Badge> : null}
        {running ? <Badge variant="outline" className="absolute right-2 top-2 bg-background"><Loader2 className="animate-spin" /> Đang phân tích</Badge> : null}
        {status === 'error' ? <Badge variant="destructive" className="absolute right-2 top-2">Phân tích lỗi</Badge> : null}
        <div className="absolute inset-x-0 bottom-0 flex justify-center gap-2 bg-gradient-to-t from-black/60 to-transparent p-3 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
          {status === 'done' ? (
            <Button size="sm" onClick={(e) => { e.stopPropagation(); onOpen() }}><Eye /> Xem phân tích</Button>
          ) : (
            <Button size="sm" disabled={busy || running} onClick={(e) => { e.stopPropagation(); onAnalyze() }}>
              {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} Phân tích
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); onClone() }}><Clapperboard /> Clone</Button>
        </div>
      </div>
      <div className="space-y-2 p-3">
        <p className="line-clamp-2 text-sm font-medium leading-snug">{v.title}</p>
        <p className="truncate text-xs text-muted-foreground">{v.channelHandle || v.channelName} · {timeAgo(v.postedAt)}</p>
        <div className="flex flex-wrap gap-1.5 text-xs">
          <span className="rounded bg-green-100 px-1.5 py-0.5 font-semibold text-green-700 dark:bg-green-900/40 dark:text-green-300">{v.ratio === null ? '—' : fmtRatio(v.ratio)}</span>
          <span className="rounded bg-muted px-1.5 py-0.5">{fmtViews(v.views)} lượt xem</span>
          <span className="rounded bg-muted px-1.5 py-0.5">{fmtPct(v.engagement)} tương tác</span>
        </div>
        {cloneTask ? <CloneStatusBadge task={cloneTask} /> : null}
        {extra}
      </div>
    </div>
  )
}
