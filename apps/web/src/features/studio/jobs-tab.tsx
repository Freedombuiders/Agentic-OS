import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Check, Film, MessageSquare, Play, RotateCw, Trash2, Wand2, X } from 'lucide-react'
import { type StudioJob } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { studioI18n } from '@/i18n/studio'
import { intlLocale, useLocale, type Locale } from '@/lib/i18n'
import { DeleteDialog, ReviseDialog, VideoDialog } from './job-dialogs'
import { chatLink, studioApi, thumbUrl, useJobs } from './studio-api'
import { Thumb } from './thumb'

/** Trạng thái thô của LumReels → chữ dễ hiểu. */
const JOB_STATUS_KEYS = {
  queued: 'job.status.queued',
  sent: 'job.status.sent',
  working: 'job.status.working',
  review: 'job.status.review',
  done: 'job.status.done',
  error: 'job.status.error',
  cancelled: 'job.status.cancelled',
} as const

const ENGINE_STATUS_KEYS = {
  scheduled: 'job.engine.scheduled',
  queued: 'job.engine.queued',
  generating: 'job.engine.generating',
  waiting_agent: 'job.engine.waiting_agent',
  previewing: 'job.engine.previewing',
  rendering: 'job.engine.rendering',
  revising: 'job.engine.revising',
  done: 'job.engine.done',
  error: 'job.engine.error',
} as const

const when = (s: string, locale: Locale) =>
  new Date(s).toLocaleString(intlLocale(locale), { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })

function JobRow({ j, onVideo, onApprove, onRevise, onDelete, run }: {
  j: StudioJob; onVideo: () => void; onApprove: () => void; onRevise: () => void; onDelete: () => void; run: (k: 'dispatch' | 'cancel') => void
}) {
  const t = studioI18n.useT()
  const locale = useLocale()
  const [more, setMore] = useState(false)
  const chat = chatLink(j)
  const finished = j.status === 'done' || j.status === 'cancelled'
  const statusKey = JOB_STATUS_KEYS[j.status as keyof typeof JOB_STATUS_KEYS]
  const engineKey = j.engineStatus ? ENGINE_STATUS_KEYS[j.engineStatus as keyof typeof ENGINE_STATUS_KEYS] : undefined
  return (
    <div className="flex gap-3 rounded-[14px] border bg-card p-3 shadow-xs">
      <Thumb src={j.previewUrl ?? thumbUrl(j.kind, j.templateRef)} name={j.templateName} compact className="h-24 w-14 shrink-0 rounded-md border bg-muted" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-medium">{j.title}</p>
          <Badge variant={j.status === 'error' ? 'destructive' : j.status === 'done' ? 'default' : 'secondary'}>{statusKey ? t(statusKey) : j.status}</Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          {j.templateName}{j.engineStatus ? ` · ${engineKey ? t(engineKey) : j.engineStatus}` : ''}{j.botName ? ` · ${j.botName}` : ''} · {when(j.createdAt, locale)}
        </p>
        {j.botNote ? (
          <p className={`text-xs ${more ? 'whitespace-pre-wrap' : 'line-clamp-2'}`}>
            {j.botNote}{' '}
            {j.botNote.length > 120 ? <button type="button" className="text-primary underline" onClick={() => setMore(!more)}>{more ? t('job.showLess') : t('job.showMore')}</button> : null}
          </p>
        ) : null}
        {j.error ? <p className="text-xs text-destructive">{j.error}</p> : null}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {j.videoUrl ? <Button size="sm" onClick={onVideo}><Play /> {t(j.status === 'review' ? 'job.watchPreview' : 'job.watchVideo')}</Button> : null}
          {j.kind === 'ghost' && j.status === 'review' ? <Button size="sm" onClick={onApprove}><Check /> {t('job.approve')}</Button> : null}
          {chat ? <Button size="sm" variant="outline" asChild><Link to={chat}><MessageSquare /> {t('job.openChat')}</Link></Button> : null}
          {j.status !== 'queued' && j.status !== 'cancelled' ? <Button size="sm" variant="outline" onClick={onRevise}><Wand2 /> {t('job.requestChanges')}</Button> : null}
          {j.status === 'queued' || j.status === 'error' ? <Button size="sm" variant="outline" onClick={() => run('dispatch')}><RotateCw /> {t('job.reassign')}</Button> : null}
          {!finished ? <Button size="sm" variant="ghost" onClick={() => run('cancel')}><X /> {t('common.cancel')}</Button> : null}
          <Button size="sm" variant="ghost" onClick={onDelete}><Trash2 /> {t('common.delete')}</Button>
          {j.contentId ? <Button size="sm" variant="link" asChild><Link to="/content">{t('job.inContentHub')}</Link></Button> : null}
        </div>
      </div>
    </div>
  )
}

export function JobsTab({ onGallery }: { onGallery: () => void }) {
  const t = studioI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const jobs = useJobs()
  const [video, setVideo] = useState<StudioJob | null>(null)
  const [revise, setRevise] = useState<StudioJob | null>(null)
  const [del, setDel] = useState<StudioJob | null>(null)
  const refresh = () => void qc.invalidateQueries({ queryKey: ['studio', 'jobs'] })
  const onError = (e: unknown) => toast.error(e instanceof Error ? e.message : t('common.error'))
  const act = useMutation({
    mutationFn: ({ id, k }: { id: string; k: 'dispatch' | 'cancel' }) => (k === 'dispatch' ? studioApi.dispatch(id) : studioApi.cancel(id)).then(() => null),
    onSuccess: refresh, onError,
  })
  const rev = useMutation({
    mutationFn: ({ id, m }: { id: string; m: string; approve?: boolean }) => studioApi.revise(id, m),
    onSuccess: (_, { approve }) => { toast.success(t(approve ? 'job.approved' : 'job.reviseSent')); setRevise(null); refresh() }, onError,
  })
  const rm = useMutation({ mutationFn: studioApi.remove, onSuccess: () => { setDel(null); refresh() }, onError })

  if (jobs.isLoading) return <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}</div>
  if (jobs.isError) return <p className="rounded-[14px] border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">{t('job.loadError', { msg: jobs.error instanceof Error ? jobs.error.message : t('common.unknownError') })}</p>
  const list = [...(jobs.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  if (!list.length) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-[14px] border border-dashed bg-card p-10 text-center">
        <Film className="size-8 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">{t('job.empty')}</p>
        <Button onClick={onGallery}>{t('job.pickTemplate')}</Button>
      </div>
    )
  }
  const batches = new Map<string, StudioJob[]>()
  for (const j of list) batches.set(j.batchId, [...(batches.get(j.batchId) ?? []), j])
  return (
    <div className="space-y-5">
      {[...batches.entries()].map(([id, items]) => (
        <section key={id} className="space-y-2">
          {items.length > 1 ? <p className="text-sm font-medium text-muted-foreground">{t('job.batchHeader', { title: items[0].title, count: items.length, when: when(items[0].createdAt, locale) })}</p> : null}
          {items.map((j) => (
            <JobRow key={j.id} j={j} onVideo={() => setVideo(j)} onApprove={() => rev.mutate({ id: j.id, m: t('job.approveMsg'), approve: true })} onRevise={() => setRevise(j)} onDelete={() => setDel(j)} run={(k) => act.mutate({ id: j.id, k })} />
          ))}
        </section>
      ))}
      <VideoDialog job={video} onClose={() => setVideo(null)} />
      <ReviseDialog job={revise} busy={rev.isPending} onSend={(m) => revise && rev.mutate({ id: revise.id, m })} onClose={() => setRevise(null)} />
      <DeleteDialog job={del} onClose={() => setDel(null)} onConfirm={() => del && rm.mutate(del.id)} />
    </div>
  )
}
