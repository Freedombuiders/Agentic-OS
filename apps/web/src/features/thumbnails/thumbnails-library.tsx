import { useState } from 'react'
import { Link } from 'react-router'
import { useMutation, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Download, ImageIcon, Loader2, MessageSquare, Trash2 } from 'lucide-react'
import type { ThumbnailAspect, ThumbnailImage, ThumbnailJob, ThumbnailJobStatus } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { thumbnailsI18n } from '@/i18n/learn'
import { intlLocale, useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { jobChatUrl, thumbnailsApi } from './thumbnails-api'
import { useTemplates } from './thumbnails-templates'

const ASPECT_CLS: Record<ThumbnailAspect, string> = { '16:9': 'aspect-video', '9:16': 'aspect-[9/16]', '1:1': 'aspect-square' }
const STATUS_KEY = {
  sent: 'lib.status.sent', working: 'lib.status.working', done: 'lib.status.done', error: 'lib.status.error',
} as const satisfies Record<ThumbnailJobStatus, string>

/** Có việc đang chạy thì hỏi lại nhanh hơn. */
export function jobsRefetchInterval(jobs: ThumbnailJob[] | undefined): number {
  const busy = jobs?.some((j) => j.status === 'sent' || j.status === 'working' || j.images.some((i) => i.status === 'running'))
  return busy ? 5000 : 20000
}

function useTplLabel() {
  const t = thumbnailsI18n.useT()
  const tpls = useTemplates().data ?? []
  return (id: string | null): string | null => {
    if (!id) return null
    if (id === 'source') return t('lib.sourceBadge')
    const tp = tpls.find((x) => x.id === id)
    return t('lib.tplName', { n: id.slice(1), name: tp?.name ?? id })
  }
}

function ImageTile({ img, onOpen }: { img: ThumbnailImage; onOpen: () => void }) {
  const t = thumbnailsI18n.useT()
  const tplLabel = useTplLabel()(img.template)
  const box = cn('overflow-hidden rounded-[10px] border bg-muted', ASPECT_CLS[img.aspect])
  if (img.status === 'running' || (img.status === 'done' && !img.url)) {
    return (
      <div className={cn(box, 'flex animate-pulse flex-col items-center justify-center gap-2 text-xs text-muted-foreground')}>
        <Loader2 className="size-5 animate-spin" /> {t('lib.generating')}
      </div>
    )
  }
  if (img.status === 'error') {
    return <div className={cn(box, 'flex items-center justify-center p-3 text-center text-xs text-destructive')}>{img.error ?? t('lib.status.error')}</div>
  }
  return (
    <button onClick={onOpen} className={cn(box, 'relative block w-full')}>
      <img src={img.url as string} alt="" loading="lazy" className="size-full object-cover" />
      {tplLabel ? <span className="absolute bottom-1.5 left-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[10.5px] text-white">{tplLabel}</span> : null}
    </button>
  )
}

function JobCard({ job, onOpen }: { job: ThumbnailJob; onOpen: (i: ThumbnailImage) => void }) {
  const t = thumbnailsI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const [msg, setMsg] = useState('')
  const chat = jobChatUrl(job)
  const follow = useMutation({
    mutationFn: () => thumbnailsApi.followUp(job.id, msg.trim()),
    onSuccess: () => { setMsg(''); toast.success(t('lib.followSent')); void qc.invalidateQueries({ queryKey: ['thumbnails', 'jobs'] }) },
    onError: (e) => toast.error(e instanceof Error ? e.message : t('lib.followError')),
  })
  return (
    <div className="rounded-[14px] border bg-card p-4 shadow-xs">
      <div className="flex items-start gap-3">
        {job.sourceThumb ? <img src={job.sourceThumb} alt="" referrerPolicy="no-referrer" className="h-12 w-20 shrink-0 rounded-[8px] bg-muted object-cover" /> : null}
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[13px] font-medium">{job.brief?.title || job.prompt}</p>
          {([job.brief?.pain, job.brief?.solution, job.brief?.falseBelief] as (string | undefined)[]).filter(Boolean).map((x, i) => (
            <p key={i} className="line-clamp-1 text-xs text-muted-foreground">{x}</p>
          ))}
          {job.references?.length ? (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {job.references.map((r, i) => <img key={i} src={r.url} alt={r.name} title={r.note || r.name} className="h-8 w-14 rounded border object-cover" />)}
            </div>
          ) : null}
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <Badge variant={job.status === 'error' ? 'destructive' : job.status === 'done' ? 'default' : 'secondary'}>{t(STATUS_KEY[job.status])}</Badge>
            {job.botName ? <span>{job.botName}</span> : null}
            {chat ? <Link to={chat} className="inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline"><MessageSquare className="size-3" /> {t('lib.openChat')}</Link> : null}
            <span>{new Date(job.createdAt).toLocaleString(intlLocale(locale))}</span>
          </div>
          {job.error ? <p className="mt-1 text-xs text-destructive">{job.error}</p> : null}
        </div>
      </div>
      {job.images.length > 0 ? (
        <div className={cn('mt-3 grid gap-3', job.aspect === '9:16' ? 'grid-cols-2 sm:grid-cols-4' : 'sm:grid-cols-2')}>
          {job.images.map((img) => <ImageTile key={img.id} img={img} onOpen={() => onOpen(img)} />)}
        </div>
      ) : job.status !== 'error' ? (
        <p className="mt-3 text-xs text-muted-foreground">{t('lib.waiting')}</p>
      ) : null}
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (msg.trim()) follow.mutate() }}>
        <Input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={t('lib.followPlaceholder')} />
        <Button type="submit" variant="outline" disabled={!msg.trim() || follow.isPending}>
          {follow.isPending ? <Loader2 className="animate-spin" /> : null} {t('lib.followSend')}
        </Button>
      </form>
    </div>
  )
}

export function ThumbnailsLibrary({ jobs }: { jobs: UseQueryResult<ThumbnailJob[]> }) {
  const t = thumbnailsI18n.useT()
  const qc = useQueryClient()
  const [openId, setOpenId] = useState<string | null>(null)
  const list = jobs.data ?? []
  const open = list.flatMap((j) => j.images).find((i) => i.id === openId)
  const del = useMutation({
    mutationFn: (id: string) => thumbnailsApi.deleteImage(id),
    onSuccess: () => { setOpenId(null); toast.success(t('lib.deleted')); void qc.invalidateQueries({ queryKey: ['thumbnails', 'jobs'] }) },
    onError: (e) => toast.error(e instanceof Error ? e.message : t('lib.followError')),
  })

  if (jobs.isLoading) return <p className="text-sm text-muted-foreground">{t('lib.loading')}</p>
  if (list.length === 0) {
    return (
      <div className="rounded-[14px] border bg-card p-10 text-center shadow-xs">
        <ImageIcon className="mx-auto mb-2 size-8 text-muted-foreground" />
        <p className="text-sm font-medium">{t('library.emptyTitle')}</p>
        <p className="mt-1 text-sm text-muted-foreground">{t('library.emptyDesc')}</p>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      {list.map((j) => <JobCard key={j.id} job={j} onOpen={(i) => setOpenId(i.id)} />)}
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader><DialogTitle>{t('lib.preview')}</DialogTitle></DialogHeader>
          {open?.url ? <img src={open.url} alt="" className="max-h-[70vh] w-full rounded-[10px] object-contain" /> : null}
          <DialogFooter>
            <Button variant="outline" asChild><a href={open?.url ?? '#'} download><Download /> {t('lib.downloadPng')}</a></Button>
            {open?.jpgUrl ? <Button variant="outline" asChild><a href={open.jpgUrl} download><Download /> {t('lib.downloadJpg')}</a></Button> : null}
            <Button variant="destructive" onClick={() => open && del.mutate(open.id)} disabled={del.isPending}>
              {del.isPending ? <Loader2 className="animate-spin" /> : <Trash2 />} {t('lib.delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
