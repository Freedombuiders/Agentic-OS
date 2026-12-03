import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Film, MessageSquare, Play, RotateCw, Trash2, Wand2, X } from 'lucide-react'
import { STUDIO_JOB_STATUS_LABELS, type StudioJob } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { DeleteDialog, ReviseDialog, VideoDialog } from './job-dialogs'
import { chatLink, studioApi, thumbUrl, useJobs } from './studio-api'

/** Trạng thái thô của LumReels → chữ dễ hiểu. */
const ENGINE_STATUS: Record<string, string> = {
  scheduled: 'hẹn giờ', queued: 'đang xếp hàng', generating: 'đang viết cảnh', waiting_agent: 'bot đang viết cảnh',
  previewing: 'đang xem thử', rendering: 'đang xuất video', revising: 'đang sửa', done: 'đã xuất', error: 'lỗi',
}

const when = (s: string) => new Date(s).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })

function JobRow({ j, onVideo, onRevise, onDelete, run }: {
  j: StudioJob; onVideo: () => void; onRevise: () => void; onDelete: () => void; run: (k: 'dispatch' | 'cancel') => void
}) {
  const [more, setMore] = useState(false)
  const chat = chatLink(j)
  const finished = j.status === 'done' || j.status === 'cancelled'
  return (
    <div className="flex gap-3 rounded-lg border bg-card p-3">
      <img src={j.previewUrl ?? thumbUrl(j.kind, j.templateRef)} alt="" loading="lazy" className="h-24 w-14 shrink-0 rounded-md border bg-muted object-cover" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-medium">{j.title}</p>
          <Badge variant={j.status === 'error' ? 'destructive' : j.status === 'done' ? 'default' : 'secondary'}>{STUDIO_JOB_STATUS_LABELS[j.status]}</Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          {j.templateName}{j.engineStatus ? ` · ${ENGINE_STATUS[j.engineStatus] ?? j.engineStatus}` : ''}{j.botName ? ` · ${j.botName}` : ''} · {when(j.createdAt)}
        </p>
        {j.botNote ? (
          <p className={`text-xs ${more ? 'whitespace-pre-wrap' : 'line-clamp-2'}`}>
            {j.botNote}{' '}
            {j.botNote.length > 120 ? <button type="button" className="text-primary underline" onClick={() => setMore(!more)}>{more ? 'Thu gọn' : 'Xem thêm'}</button> : null}
          </p>
        ) : null}
        {j.error ? <p className="text-xs text-destructive">{j.error}</p> : null}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {j.videoUrl ? <Button size="sm" onClick={onVideo}><Play /> Xem video</Button> : null}
          {chat ? <Button size="sm" variant="outline" asChild><Link to={chat}><MessageSquare /> Mở chat</Link></Button> : null}
          {j.status !== 'queued' && j.status !== 'cancelled' ? <Button size="sm" variant="outline" onClick={onRevise}><Wand2 /> Yêu cầu sửa</Button> : null}
          {j.status === 'queued' || j.status === 'error' ? <Button size="sm" variant="outline" onClick={() => run('dispatch')}><RotateCw /> Giao lại</Button> : null}
          {!finished ? <Button size="sm" variant="ghost" onClick={() => run('cancel')}><X /> Huỷ</Button> : null}
          <Button size="sm" variant="ghost" onClick={onDelete}><Trash2 /> Xoá</Button>
          {j.contentId ? <Button size="sm" variant="link" asChild><Link to="/content">Trong Kho nội dung</Link></Button> : null}
        </div>
      </div>
    </div>
  )
}

export function JobsTab({ onGallery }: { onGallery: () => void }) {
  const qc = useQueryClient()
  const jobs = useJobs()
  const [video, setVideo] = useState<StudioJob | null>(null)
  const [revise, setRevise] = useState<StudioJob | null>(null)
  const [del, setDel] = useState<StudioJob | null>(null)
  const refresh = () => void qc.invalidateQueries({ queryKey: ['studio', 'jobs'] })
  const onError = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Có lỗi xảy ra.')
  const act = useMutation({
    mutationFn: ({ id, k }: { id: string; k: 'dispatch' | 'cancel' }) => (k === 'dispatch' ? studioApi.dispatch(id) : studioApi.cancel(id)).then(() => null),
    onSuccess: refresh, onError,
  })
  const rev = useMutation({
    mutationFn: ({ id, m }: { id: string; m: string }) => studioApi.revise(id, m),
    onSuccess: () => { toast.success('Đã gửi yêu cầu sửa cho bot.'); setRevise(null); refresh() }, onError,
  })
  const rm = useMutation({ mutationFn: studioApi.remove, onSuccess: () => { setDel(null); refresh() }, onError })

  if (jobs.isLoading) return <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}</div>
  if (jobs.isError) return <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">Chưa lấy được danh sách việc: {jobs.error instanceof Error ? jobs.error.message : 'lỗi không rõ'}</p>
  const list = [...(jobs.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  if (!list.length) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
        <Film className="size-8 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Chưa có video nào đang làm.</p>
        <Button onClick={onGallery}>Chọn mẫu video</Button>
      </div>
    )
  }
  const batches = new Map<string, StudioJob[]>()
  for (const j of list) batches.set(j.batchId, [...(batches.get(j.batchId) ?? []), j])
  return (
    <div className="space-y-5">
      {[...batches.entries()].map(([id, items]) => (
        <section key={id} className="space-y-2">
          {items.length > 1 ? <p className="text-sm font-medium text-muted-foreground">{items[0].title} · {items.length} video · {when(items[0].createdAt)}</p> : null}
          {items.map((j) => (
            <JobRow key={j.id} j={j} onVideo={() => setVideo(j)} onRevise={() => setRevise(j)} onDelete={() => setDel(j)} run={(k) => act.mutate({ id: j.id, k })} />
          ))}
        </section>
      ))}
      <VideoDialog job={video} onClose={() => setVideo(null)} />
      <ReviseDialog job={revise} busy={rev.isPending} onSend={(m) => revise && rev.mutate({ id: revise.id, m })} onClose={() => setRevise(null)} />
      <DeleteDialog job={del} onClose={() => setDel(null)} onConfirm={() => del && rm.mutate(del.id)} />
    </div>
  )
}
