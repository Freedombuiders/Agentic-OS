// Chi tiết một video: kịch bản (cảnh), kiểm luật, clip thô, file final + báo cáo QC, và các nút giao việc theo bước.
import { useState, type ReactNode } from 'react'
import { CheckCircle2, Clapperboard, Film, Loader2, PenLine, RefreshCw, ShieldCheck, Trash2, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { BW_CONCEPTS, type BwClip, type BwProduct, type BwRole, type BwVideo } from '@aios/shared'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { bluewindI18n, type BluewindKey } from '@/i18n/bluewind'
import { intlLocale, useLocale } from '@/lib/i18n'
import { Block } from '../studio/flow/ui'
import { bwIsVideoFile, bwVideoFileUrl, errText, useDeleteVideo, useLint } from './bluewind-api'
import { AskDialog, Chip, StepBar, useBwLabels } from './bluewind-parts'

const fmtSec = (s: number) => `${s.toFixed(1).replace(/\.0$/, '')}s`

export function VideoStatusChip({ status }: { status: BwVideo['status'] }) {
  const labels = useBwLabels()
  return <Chip tone={status === 'done' ? 'ok' : status === 'failed' ? 'bad' : 'tint'}>{labels.status(status)}</Chip>
}

/** `video`: null khi chưa tải xong hoặc không còn. `open` điều khiển sheet. */
export function VideoDetail({ open, video, loading, product, onClose }: {
  open: boolean; video: BwVideo | null; loading: boolean; product: BwProduct | null; onClose: () => void
}) {
  const t = bluewindI18n.useT()
  const labels = useBwLabels()
  const locale = useLocale()
  const lint = useLint()
  const del = useDeleteVideo()
  const [askRole, setAskRole] = useState<BwRole | null>(null)
  const [confirmDel, setConfirmDel] = useState(false)

  const concept = video ? BW_CONCEPTS.find((c) => c.id === video.conceptId) : undefined
  const color = product?.colors.find((c) => c.id === video?.colorId)

  const runLint = () => {
    if (!video) return
    lint.mutate({ videoId: video.id }, {
      onSuccess: (r) => (r.ok ? toast.success(t('detail.lintOk')) : toast.warning(t('detail.lintIssues', { count: r.issues.length }))),
      onError: (e) => toast.error(errText(e)),
    })
  }

  const actions: { role: BwRole; icon: ReactNode; label: BluewindKey; note: BluewindKey; primary: boolean }[] = video ? [
    { role: 'kich-ban', icon: <PenLine />, label: 'detail.askScript', note: 'detail.noteScript', primary: video.status === 'brief' || video.status === 'script' },
    { role: 'video-flow', icon: <Clapperboard />, label: 'detail.askClips', note: 'detail.noteClips', primary: video.status === 'clips' },
    { role: 'dung-qc', icon: <Film />, label: 'detail.askEdit', note: 'detail.noteEdit', primary: video.status === 'edit' || video.status === 'qc' },
  ] : []
  const askNote = actions.find((a) => a.role === askRole)

  return (
    <>
      <Sheet open={open} onOpenChange={(o) => { if (!o) onClose() }}>
        <SheetContent className="w-full gap-0 sm:max-w-4xl">
          <SheetHeader className="border-b">
            <SheetTitle className="flex flex-wrap items-center gap-2">
              {video?.title ?? t('detail.loadingTitle')}
              {video ? <VideoStatusChip status={video.status} /> : null}
            </SheetTitle>
            <SheetDescription>
              {video ? [product?.name, color?.name, concept ? `${concept.id} · ${concept.name}` : video.conceptId, t(`voice.${video.voiceMode}`)].filter(Boolean).join(' · ') : ''}
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {!video ? (
              loading ? <Skeleton className="h-64 w-full rounded-[14px]" /> : <p className="text-sm text-destructive">{t('detail.notFound')}</p>
            ) : (
              <>
                <Block>
                  <StepBar status={video.status} />
                  {video.status === 'failed' ? <p className="text-sm text-destructive">{t('detail.failed')}</p> : null}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {actions.map((a) => (
                      <Button key={a.role} size="sm" variant={a.primary ? 'default' : 'outline'} onClick={() => setAskRole(a.role)}>
                        {a.icon}{t(a.label)}
                      </Button>
                    ))}
                    <Button size="sm" variant="outline" onClick={runLint} disabled={lint.isPending || video.scenes.length === 0}>
                      {lint.isPending ? <Loader2 className="animate-spin" /> : <ShieldCheck />}{t('detail.relint')}
                    </Button>
                  </div>
                  {video.brief ? <p className="rounded-[10px] bg-muted/50 px-3 py-2 text-sm whitespace-pre-wrap">{video.brief}</p> : null}
                  {video.note ? <p className="text-xs text-muted-foreground whitespace-pre-wrap">{video.note}</p> : null}
                </Block>

                <Block title={t('detail.scenes', { count: video.scenes.length })}>
                  {video.scenes.length === 0 ? <p className="text-sm text-muted-foreground">{t('detail.noScenes')}</p> : (
                    <ol className="space-y-2">
                      {video.scenes.map((s) => (
                        <li key={s.n} className="flex gap-3 rounded-[10px] border bg-background p-3">
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-tint text-xs font-semibold text-tint-foreground">{s.n}</span>
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-sm">{s.line || <span className="text-muted-foreground">{t('detail.noLine')}</span>}</p>
                            {s.action ? <p className="text-xs text-muted-foreground">{s.action}</p> : null}
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              <Chip>{fmtSec(s.durationSec)}</Chip>
                              {s.photoRole ? <Chip tone="tint">{labels.photoRole(s.photoRole)}</Chip> : null}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </Block>

                <Block title={t('detail.lint')}
                  aside={video.lint ? <span className="text-xs text-muted-foreground">{new Date(video.lint.checkedAt).toLocaleString(intlLocale(locale))}</span> : undefined}>
                  {!video.lint ? <p className="text-sm text-muted-foreground">{t('detail.lintNone')}</p> : video.lint.issues.length === 0 ? (
                    <p className="flex items-center gap-1.5 text-sm text-ok-foreground"><CheckCircle2 className="size-4" />{t('detail.lintOk')}</p>
                  ) : (
                    <ul className="space-y-2">
                      {video.lint.issues.map((i, k) => (
                        <li key={k} className={`rounded-[10px] border p-3 text-sm ${i.severity === 'error' ? 'border-destructive/30 bg-destructive/5' : 'border-warn-border bg-warn'}`}>
                          <div className="flex flex-wrap items-center gap-2">
                            <Chip tone={i.severity === 'error' ? 'bad' : 'warn'}>{i.severity === 'error' ? t('detail.sevError') : t('detail.sevWarn')}</Chip>
                            {i.match ? <code className="rounded bg-background/70 px-1.5 py-0.5 text-xs">{i.match}</code> : null}
                          </div>
                          <p className="mt-1.5">{i.message}</p>
                          {i.fix ? <p className="mt-1 text-xs text-muted-foreground">{t('detail.fix')}: {i.fix}</p> : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </Block>

                <Block title={t('detail.clips')}>
                  {video.clips.length === 0 ? <p className="text-sm text-muted-foreground">{t('detail.noClips')}</p> : (
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
                      {video.clips.map((c) => <ClipCard key={c.n} videoId={video.id} clip={c} />)}
                    </div>
                  )}
                </Block>

                <Block title={t('detail.final')}>
                  {!video.finalFile ? <p className="text-sm text-muted-foreground">{t('detail.noFinal')}</p> : (
                    <div className="grid gap-4 md:grid-cols-[minmax(0,240px)_1fr]">
                      <div className="space-y-2">
                        <video controls preload="metadata" src={bwVideoFileUrl(video.id, video.finalFile)} className="aspect-[9/16] w-full rounded-[12px] bg-black" />
                        {video.captionedFile ? (
                          <>
                            <p className="text-xs font-medium text-muted-foreground">{t('detail.captioned')}</p>
                            <video controls preload="metadata" src={bwVideoFileUrl(video.id, video.captionedFile)} className="aspect-[9/16] w-full rounded-[12px] bg-black" />
                          </>
                        ) : null}
                      </div>
                      <div className="min-w-0 space-y-3">
                        {!video.qc ? <p className="text-sm text-muted-foreground">{t('detail.noQc')}</p> : <QcReport video={video} />}
                      </div>
                    </div>
                  )}
                </Block>
              </>
            )}
          </div>

          {video ? (
            <div className="flex justify-start border-t p-3">
              <Button variant="outline" onClick={() => setConfirmDel(true)}><Trash2 />{t('common.delete')}</Button>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      <AskDialog role={askRole} videoId={video?.id} productId={video?.productId}
        defaultNote={askNote ? t(askNote.note) : ''} onClose={() => setAskRole(null)} />

      <AlertDialog open={confirmDel} onOpenChange={setConfirmDel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('detail.deleteTitle', { name: video?.title ?? '' })}</AlertDialogTitle>
            <AlertDialogDescription>{t('detail.deleteDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => {
              if (!video) return
              del.mutate(video.id, {
                onSuccess: () => { toast.success(t('detail.deletedToast')); setConfirmDel(false); onClose() },
                onError: (e) => toast.error(errText(e)),
              })
            }}>{t('common.delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function ClipCard({ videoId, clip }: { videoId: string; clip: BwClip }) {
  const t = bluewindI18n.useT()
  const tone = clip.status === 'done' ? 'ok' : clip.status === 'failed' ? 'bad' : clip.status === 'running' ? 'tint' : 'muted'
  return (
    <figure className="space-y-1.5">
      <div className="relative aspect-[9/16] overflow-hidden rounded-[10px] border bg-muted">
        {clip.file && bwIsVideoFile(clip.file)
          ? <video controls preload="metadata" src={bwVideoFileUrl(videoId, clip.file)} className="size-full bg-black object-cover" />
          : clip.keyframe
            ? <img src={bwVideoFileUrl(videoId, clip.keyframe)} alt="" loading="lazy" className="size-full object-cover" />
            : <div className="flex size-full items-center justify-center text-muted-foreground">{clip.status === 'running' ? <Loader2 className="size-5 animate-spin" /> : <Film className="size-6" />}</div>}
      </div>
      <figcaption className="space-y-1">
        <div className="flex items-center justify-between gap-1">
          <span className="text-xs font-medium">{t('detail.clipN', { n: clip.n })}</span>
          <Chip tone={tone}>{t(`clip.${clip.status}`)}</Chip>
        </div>
        {clip.note ? <p className="line-clamp-2 text-[11px] text-muted-foreground">{clip.note}</p> : null}
      </figcaption>
    </figure>
  )
}

function QcReport({ video }: { video: BwVideo }) {
  const t = bluewindI18n.useT()
  const qc = video.qc!
  const facts: [string, string][] = [
    [t('qc.duration'), fmtSec(qc.durationSec)],
    [t('qc.size'), `${qc.width}x${qc.height}`],
    [t('qc.codec'), [qc.videoCodec, qc.audioCodec].filter(Boolean).join(' / ')],
    [t('qc.audio'), qc.hasAudio ? `${qc.meanDb ?? '—'} dB (max ${qc.maxDb ?? '—'})` : t('qc.noAudio')],
  ]
  return (
    <>
      <div className="flex items-center gap-2">
        <Chip tone={qc.ok ? 'ok' : 'bad'}>{qc.ok ? t('qc.pass') : t('qc.fail')}</Chip>
        <span className="text-xs text-muted-foreground">{t('qc.title')}</span>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        {facts.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-2 border-b py-1"><dt className="text-muted-foreground">{k}</dt><dd className="truncate font-medium">{v}</dd></div>
        ))}
      </dl>
      <ul className="space-y-1">
        {qc.checks.map((c) => (
          <li key={c.id} className="flex items-start gap-2 text-sm">
            {c.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok-foreground" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" />}
            <span className="min-w-0"><span className={c.ok ? '' : 'font-medium'}>{c.label}</span>{c.detail ? <span className="text-xs text-muted-foreground"> · {c.detail}</span> : null}</span>
          </li>
        ))}
      </ul>
      {qc.freezes.length > 0 ? (
        <p className="text-xs text-warn-foreground">{t('qc.freezes', { list: qc.freezes.map((f) => `${f.start.toFixed(1)}-${f.end.toFixed(1)}s`).join(', ') })}</p>
      ) : null}
      {qc.frames.length > 0 ? (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">{t('qc.frames', { count: qc.frames.length })}</p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1.5">
            {qc.frames.map((f) => (
              <a key={f.file} href={bwVideoFileUrl(video.id, f.file)} target="_blank" rel="noreferrer" className="relative block overflow-hidden rounded-[8px] border bg-muted">
                <img src={bwVideoFileUrl(video.id, f.file)} alt={`${f.atSec}s`} loading="lazy" className="aspect-[9/16] w-full object-cover" />
                <span className="absolute inset-x-0 bottom-0 bg-black/60 text-center text-[10px] text-white">{fmtSec(f.atSec)}</span>
              </a>
            ))}
          </div>
        </div>
      ) : null}
      <RefreshHint />
    </>
  )
}

/** Gợi ý nhỏ: sau khi bot dựng xong, danh sách tự làm mới. */
function RefreshHint() {
  const t = bluewindI18n.useT()
  return <p className="flex items-center gap-1 text-[11px] text-muted-foreground"><RefreshCw className="size-3" />{t('detail.autoRefresh')}</p>
}
