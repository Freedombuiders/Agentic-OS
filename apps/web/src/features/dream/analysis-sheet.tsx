import { isVertical } from './video-format'
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Clapperboard, Copy, ExternalLink, FileText, Loader2, PenLine, Play, RefreshCw, Sparkles, Star, Trash2, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import type { DreamAnalysis } from '@aios/shared'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { analysisStepKey, dreamI18n } from '@/i18n/dream'
import { useLocale } from '@/lib/i18n'
import { CloneVideoDialog } from './clone-video'
import { channelLine, errMsg, MetricBadges } from './analysis-common'
import { studioApi } from './dream-api'
import { useDreamNav } from './dream-nav'

const SOURCE_KEY = {
  subtitles: 'analysis.source.subtitles',
  whisper: 'analysis.source.whisper',
  none: 'analysis.source.none',
} as const

function youtubeId(url: string): string | null {
  return /(?:v=|youtu\.be\/|\/shorts\/)([\w-]{6,})/.exec(url)?.[1] ?? null
}

function copy(text: string, ok: string, err: string) {
  navigator.clipboard.writeText(text).then(() => toast.success(ok), () => toast.error(err))
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h4>
      <div className="text-sm leading-relaxed">{children}</div>
    </div>
  )
}

function ResultTabs({ a, post }: { a: DreamAnalysis; post: boolean }) {
  const t = dreamI18n.useT()
  const r = a.result
  if (!r) return null
  const words = a.transcript ? a.transcript.trim().split(/\s+/).filter(Boolean).length : 0
  const cuts = a.cuts
  return (
    <div className="space-y-4">
      <Section title={t('analysis.summary')}>{r.summary}</Section>
      <Tabs defaultValue="transcript">
        <TabsList className="flex flex-wrap justify-start group-data-horizontal/tabs:h-auto">
          <TabsTrigger value="transcript">{t(post ? 'analysis.tab.postText' : 'analysis.tab.transcript')}</TabsTrigger>
          <TabsTrigger value="why">{t('analysis.tab.why')}</TabsTrigger>
          <TabsTrigger value="hook">{t('analysis.tab.hook')}</TabsTrigger>
          <TabsTrigger value="story">{t(post ? 'analysis.tab.storyPost' : 'analysis.tab.story')}</TabsTrigger>
          <TabsTrigger value="visual">{t(post ? 'analysis.tab.visualPost' : 'analysis.tab.visual')}</TabsTrigger>
          <TabsTrigger value="angles">{t('analysis.tab.angles')}</TabsTrigger>
        </TabsList>
        <TabsContent value="transcript" className="mt-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              {post ? t('analysis.postWords', { words }) : t('analysis.wordsMeta', { words, source: t(a.transcriptSource ? SOURCE_KEY[a.transcriptSource] : SOURCE_KEY.none) })}
            </span>
            {a.transcript && (
              <Button size="sm" variant="outline" onClick={() => copy(a.transcript ?? '', t(post ? 'analysis.postCopied' : 'analysis.transcriptCopied'), t('common.clipboardError'))}>
                <Copy /> {t('common.copy')}
              </Button>
            )}
          </div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{a.transcript || t(post ? 'analysis.noPostText' : 'analysis.noSpeech')}</p>
        </TabsContent>
        <TabsContent value="why" className="mt-3 space-y-4">
          <Section title={t('analysis.whyWon')}>{r.ideaAnalysis || '—'}</Section>
          <Section title={t('analysis.uniqueAngle')}>{r.positioning.uniqueAngle || '—'}</Section>
          <Section title={t('analysis.audience')}>{r.positioning.audience || '—'}</Section>
        </TabsContent>
        <TabsContent value="hook" className="mt-3 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{r.hook.category || t('analysis.typeUnknown')}</Badge>
          </div>
          <Section title={t('analysis.formula')}><span className="font-medium">{r.hook.formula || '—'}</span></Section>
          <Section title={t(post ? 'analysis.openingLine' : 'analysis.spokenHook')}><span className="italic">{r.hook.spoken || '—'}</span></Section>
          <Section title={t(post ? 'analysis.imageText' : 'analysis.textHook')}>
            {r.hook.text || '—'}
            {a.ocrText && (
              <details className="mt-1 text-xs text-muted-foreground">
                <summary className="cursor-pointer">{t('analysis.ocrRaw')}</summary>
                <p className="mt-1 whitespace-pre-wrap">{a.ocrText}</p>
              </details>
            )}
          </Section>
          <Section title={t(post ? 'analysis.imageHook' : 'analysis.visualHook')}>{r.hook.visual || '—'}</Section>
        </TabsContent>
        <TabsContent value="story" className="mt-3 space-y-3">
          <Badge variant="secondary">{r.storyFormat.name || t('analysis.unnamed')}</Badge>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm">
            {r.storyFormat.beats.map((b, i) => <li key={i}>{b}</li>)}
          </ol>
          {r.storyFormat.notes && <Section title={t('analysis.notes')}>{r.storyFormat.notes}</Section>}
        </TabsContent>
        <TabsContent value="visual" className="mt-3 space-y-4">
          <Section title={t('analysis.style')}>{r.visualLayout.style || '—'}</Section>
          <Section title={t('analysis.notes')}>{r.visualLayout.notes || '—'}</Section>
          {!post && <Section title={t('analysis.cutPace')}>
            {cuts ? (
              <span>
                {t('analysis.cutStats', {
                  shots: cuts.cuts.length,
                  avg: cuts.avgShotS !== null ? t('analysis.seconds', { n: cuts.avgShotS.toFixed(1) }) : '—',
                  dur: cuts.durationS !== null ? t('analysis.seconds', { n: Math.round(cuts.durationS) }) : '—',
                })}
              </span>
            ) : t('analysis.notMeasured')}
          </Section>}
        </TabsContent>
        <TabsContent value="angles" className="mt-3">
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            {r.angles.map((g, i) => <li key={i}>{g}</li>)}
          </ul>
          {r.angles.length === 0 && <p className="text-sm text-muted-foreground">{t('analysis.noAngles')}</p>}
        </TabsContent>
      </Tabs>
    </div>
  )
}

function Action({ icon, label, k, onClick, disabled, danger }: { icon: React.ReactNode; label: string; k?: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <Button variant="ghost" className={`w-full justify-between ${danger ? 'text-destructive hover:text-destructive' : ''}`} onClick={onClick} disabled={disabled}>
      <span className="flex items-center gap-2">{icon}{label}</span>
      {k && <Kbd>{k}</Kbd>}
    </Button>
  )
}

export function AnalysisSheet() {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const nav = useDreamNav()
  const id = nav.analysisId
  const qc = useQueryClient()
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [cloneOpen, setCloneOpen] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const hookSaved = saved === id

  const video = useQuery({ queryKey: ['dream', 'video', id], queryFn: () => studioApi.video(id as string), enabled: !!id })
  const analysis = useQuery({
    queryKey: ['dream', 'analysis', id],
    queryFn: () => studioApi.analysis(id as string),
    enabled: !!id,
    refetchInterval: (q) => (q.state.data?.status === 'queued' || q.state.data?.status === 'running' ? 2000 : false),
  })
  const a = analysis.data ?? null
  const v = video.data
  const preview = v && v.kind !== 'post' && isVertical(v) ? 'mx-auto block aspect-[9/16] w-full max-w-[min(34dvh,320px)]' : 'aspect-video w-full'

  const lastStatus = useRef<string | undefined>(undefined)
  useEffect(() => {
    const s = a?.status
    if ((lastStatus.current === 'queued' || lastStatus.current === 'running') && s && s !== lastStatus.current) {
      void qc.invalidateQueries({ queryKey: ['dream', 'videos'] })
      void qc.invalidateQueries({ queryKey: ['dream', 'ideas'] })
      void qc.invalidateQueries({ queryKey: ['dream', 'analysisQueue'] })
    }
    lastStatus.current = s
  }, [a?.status, qc])

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['dream', 'analysis', id] })
    void qc.invalidateQueries({ queryKey: ['dream', 'videos'] })
    void qc.invalidateQueries({ queryKey: ['dream', 'video', id] })
  }
  const onError = (e: unknown) => toast.error(errMsg(e, locale))

  const analyze = useMutation({ mutationFn: (force: boolean) => studioApi.analyze(id as string, force), onSuccess: refresh, onError })
  const remove = useMutation({
    mutationFn: () => studioApi.removeAnalysis(id as string),
    onSuccess: () => { refresh(); toast.success(t('analysis.deletedToast')) },
    onError,
  })
  const makeIdea = async () => studioApi.createIdea({ videoId: id as string })
  const script = useMutation({
    mutationFn: async () => studioApi.createScript({ ideaId: (await makeIdea()).id }),
    onSuccess: (s) => { void qc.invalidateQueries({ queryKey: ['dream', 'ideas'] }); void qc.invalidateQueries({ queryKey: ['dream', 'scripts'] }); nav.openScript(s.id) },
    onError,
  })
  const shortlist = useMutation({
    mutationFn: async () => studioApi.patchIdea((await makeIdea()).id, { status: 'shortlist' }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['dream', 'ideas'] }); toast.success(t('analysis.shortlistedToast')) },
    onError,
  })
  const saveHook = useMutation({
    mutationFn: () => studioApi.saveHookFromVideo(id as string),
    onSuccess: () => { setSaved(id); void qc.invalidateQueries({ queryKey: ['dream', 'hooks'] }); toast.success(t('analysis.hookSavedToast')) },
    onError,
  })
  const exportLlm = useMutation({
    mutationFn: () => studioApi.exportForLlm(id as string),
    onSuccess: (md) => copy(md, t('analysis.exportedToast'), t('common.clipboardError')),
    onError,
  })

  const done = a?.status === 'done' && !!a.result
  const busy = a?.status === 'queued' || a?.status === 'running'
  const open = !!id

  // Phím tắt chỉ chạy khi ngăn mở và không gõ trong ô nhập.
  const keyRef = useRef<(k: string) => void>(() => {})
  const handleKey = (k: string) => {
    if (!v) return
    if (k === 'o') window.open(v.url, '_blank', 'noopener')
    else if (!done) return
    else if (k === 'c') script.mutate()
    else if (k === 's') shortlist.mutate()
    else if (k === 'h') { if (!hookSaved) saveHook.mutate() }
    else if (k === 'e') exportLlm.mutate()
    else if (k === 'r') setConfirmRemove(true)
  }
  useEffect(() => { keyRef.current = handleKey })
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return
      if (document.querySelector('[role="alertdialog"]')) return
      keyRef.current(e.key.toLowerCase())
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const yt = v?.platform === 'youtube' && v ? youtubeId(v.url) : null
  // bài viết (chữ/ảnh) và video phân tích, clone theo hai cách khác nhau
  const post = v?.kind === 'post'

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) nav.closeAnalysis() }}>
      <SheetContent side="right" className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-5xl">
        <SheetHeader className="border-b">
          <SheetTitle className="line-clamp-2 pr-8">{v?.title ?? t(post ? 'analysis.sheetTitlePost' : 'analysis.sheetTitle')}</SheetTitle>
          <SheetDescription>{t(post ? 'analysis.sheetDescPost' : 'analysis.sheetDesc')}</SheetDescription>
        </SheetHeader>
        <div className="grid min-h-0 flex-1 md:grid-cols-[320px_minmax(0,1fr)]">
          <ScrollArea className="min-h-0 border-b md:border-r md:border-b-0">
            <div className="space-y-4 p-4">
              {video.isLoading || !v ? (
                <Skeleton className="aspect-video w-full" />
              ) : (
                <>
                  {yt ? (
                    <iframe
                      title={t('analysis.videoTitle')}
                      src={`https://www.youtube-nocookie.com/embed/${yt}`}
                      className={preview + ' rounded-[10px] border'}
                      allow="encrypted-media; picture-in-picture"
                      allowFullScreen
                    />
                  ) : v.thumbnail ? (
                    <a href={v.url} target="_blank" rel="noreferrer" className={(!post && isVertical(v) ? preview : 'block') + ' overflow-hidden rounded-[10px] border bg-muted'}>
                      <img src={v.thumbnail} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />
                    </a>
                  ) : (
                    <div className="flex aspect-video items-center justify-center rounded-[10px] bg-muted text-xs text-muted-foreground">{t('analysis.noThumbnail')}</div>
                  )}
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">{channelLine(v.channelHandle || v.channelName, v.postedAt, locale)}</p>
                    <MetricBadges ratio={v.ratio} views={v.views} engagement={v.engagement} />
                  </div>
                </>
              )}
              <div className="space-y-0.5 border-t pt-3">
                <Action icon={post ? <PenLine /> : <Clapperboard />} label={t(post ? 'analysis.act.clonePost' : 'analysis.act.cloneVideo')} onClick={() => setCloneOpen(true)} disabled={!v} />
                <Action icon={<FileText />} label={t('analysis.act.script')} k="C" onClick={() => script.mutate()} disabled={!done || script.isPending} />
                <Action icon={<Star />} label={t('analysis.act.shortlist')} k="S" onClick={() => shortlist.mutate()} disabled={!done || shortlist.isPending} />
                <Action
                  icon={hookSaved ? <Check /> : <Sparkles />}
                  label={hookSaved ? t('analysis.act.hookSaved') : t('analysis.act.saveHook')}
                  k="H"
                  onClick={() => saveHook.mutate()}
                  disabled={!done || hookSaved || saveHook.isPending}
                />
                <Action icon={<Wand2 />} label={t('analysis.act.exportLlm')} k="E" onClick={() => exportLlm.mutate()} disabled={!done || exportLlm.isPending} />
                <Action icon={<ExternalLink />} label={t('analysis.act.openTab')} k="O" onClick={() => v && window.open(v.url, '_blank', 'noopener')} disabled={!v} />
                <Action icon={<RefreshCw />} label={t('analysis.act.reanalyze')} onClick={() => analyze.mutate(true)} disabled={!a || busy || analyze.isPending} />
                <Action icon={<Trash2 />} label={t('analysis.act.delete')} k="R" onClick={() => setConfirmRemove(true)} disabled={!a || busy} danger />
              </div>
            </div>
          </ScrollArea>
          <ScrollArea className="min-h-0">
            <div className="space-y-4 p-5">
              {analysis.isLoading ? (
                <div className="space-y-3"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-32 w-full" /></div>
              ) : busy ? (
                <div className="space-y-3 py-10 text-center">
                  <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
                  <p className="text-sm font-medium">{a?.status === 'queued' ? t('analysis.queued') : t('analysis.running')}</p>
                  <p className="text-xs text-muted-foreground">{a?.step ? (analysisStepKey(a.step) ? t(analysisStepKey(a.step)!) : a.step) : t('analysis.preparing')}</p>
                  <div className="mx-auto h-1.5 w-64 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={t('analysis.progressAria')}>
                    <div className="h-full w-1/3 animate-pulse rounded-full bg-primary" />
                  </div>
                </div>
              ) : a?.status === 'error' ? (
                <div className="space-y-3 rounded-[10px] border border-destructive/40 p-4">
                  <p className="text-sm font-medium text-destructive">{t('analysis.failedTitle')}</p>
                  <p className="text-sm text-muted-foreground">{a.error?.includes('Chưa chọn bot AI cho Dream 100') ? t('analysis.noBot') : (a.error ?? t('common.error'))}</p>
                  <Button onClick={() => analyze.mutate(true)} disabled={analyze.isPending}><RefreshCw /> {t('analysis.tryAgain')}</Button>
                </div>
              ) : done && a ? (
                <ResultTabs a={a} post={post} />
              ) : (
                <div className="space-y-3 py-16 text-center">
                  <p className="text-sm text-muted-foreground">{t(post ? 'analysis.notAnalyzedPost' : 'analysis.notAnalyzed')}</p>
                  <Button size="lg" onClick={() => analyze.mutate(false)} disabled={analyze.isPending || !v}>
                    {analyze.isPending ? <Loader2 className="animate-spin" /> : <Play />} {t(post ? 'analysis.analyzeBtnPost' : 'analysis.analyzeBtn')}
                  </Button>
                  {v ? <p className="mx-auto max-w-sm text-xs text-muted-foreground">{t(post ? 'analysis.analyzeHintPost' : 'analysis.analyzeHintVideo')}</p> : null}
                  {v ? (
                    <div>
                      <Button variant="outline" onClick={() => setCloneOpen(true)}>
                        {post ? <PenLine /> : <Clapperboard />} {t(post ? 'analysis.act.clonePost' : 'analysis.act.cloneVideo')}
                      </Button>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </ScrollArea>
        </div>
      </SheetContent>
      <CloneVideoDialog video={v ?? null} open={cloneOpen && !!v} onOpenChange={setCloneOpen} />
      <AlertDialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('analysis.confirmDeleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('analysis.confirmDeleteDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.keep')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => remove.mutate()}>{t('common.delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sheet>
  )
}
