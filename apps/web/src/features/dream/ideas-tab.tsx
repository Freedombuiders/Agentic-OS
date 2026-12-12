import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, ArrowDown, ArrowUp, Eye, FileText, Loader2, Plus, RefreshCw, Star, Trash2, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import type { DreamIdea, DreamIdeaStatus } from '@aios/shared'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Kbd } from '@/components/ui/kbd'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { dreamI18n } from '@/i18n/dream'
import { useLocale } from '@/lib/i18n'
import { channelLine, errMsg, MetricBadges } from './analysis-common'
import { studioApi, thumbSrc } from './dream-api'
import { useDreamNav } from './dream-nav'

type Sort = 'ratio' | 'views' | 'newest'

function IdeaDetail({ idea, onPatch, onRegen, regenBusy }: { idea: DreamIdea; onPatch: (p: { title?: string; notes?: string }) => void; onRegen: () => void; regenBusy: boolean }) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const [title, setTitle] = useState(idea.title)
  const [notes, setNotes] = useState(idea.notes)
  const v = idea.video
  return (
    <div className="space-y-5 p-5">
      <Input
        aria-label={t('ideas.titleAria')}
        className="h-auto border-transparent px-1 text-lg font-semibold shadow-none focus-visible:border-input"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => { const s = title.trim(); if (s && s !== idea.title) onPatch({ title: s }); else setTitle(idea.title) }}
      />
      {v && <MetricBadges ratio={v.ratio} views={v.views} engagement={v.engagement} />}
      <p className="text-sm leading-relaxed">{idea.summary || t('ideas.noSummary')}</p>
      <div className="space-y-1.5">
        <Label htmlFor={`notes-${idea.id}`}>{t('ideas.yourNotes')}</Label>
        <Textarea
          id={`notes-${idea.id}`}
          rows={4}
          placeholder={t('ideas.notesPlaceholder')}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => { if (notes !== idea.notes) onPatch({ notes }) }}
        />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-medium">{t('ideas.angles')}</h4>
          <Button size="sm" variant="outline" onClick={onRegen} disabled={regenBusy}>
            {regenBusy ? <Loader2 className="animate-spin" /> : <RefreshCw />} {t('ideas.suggestAngles')}
          </Button>
        </div>
        {idea.angles.length ? (
          <ul className="list-disc space-y-1.5 pl-5 text-sm">{idea.angles.map((g, i) => <li key={i}>{g}</li>)}</ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t('ideas.noAngles')}</p>
        )}
      </div>
      {v && (
        <div className="space-y-1.5">
          <h4 className="text-sm font-medium">{t('ideas.sourceVideo')}</h4>
          <a href={v.url} target="_blank" rel="noreferrer" className="flex gap-3 rounded-[10px] border bg-inner p-2 hover:bg-muted/50">
            {v.thumbnail && <img src={thumbSrc(v.thumbnail)} alt="" referrerPolicy="no-referrer" className="h-16 w-28 rounded object-cover" />}
            <div className="min-w-0 text-sm">
              <p className="line-clamp-2 font-medium">{v.title}</p>
              <p className="text-xs text-muted-foreground">{channelLine(v.channelName, v.postedAt, locale)}</p>
            </div>
          </a>
        </div>
      )}
    </div>
  )
}

function AddIdeaDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const add = useMutation({
    mutationFn: () => studioApi.createIdea({ title: title.trim(), summary }),
    onSuccess: () => { setTitle(''); setSummary(''); onOpenChange(false); onDone(); toast.success(t('ideas.addedToast')) },
    onError: (e) => toast.error(errMsg(e, locale)),
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('ideas.addTitle')}</DialogTitle>
          <DialogDescription>{t('ideas.addDesc')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="idea-title">{t('ideas.fieldTitle')}</Label><Input id="idea-title" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="idea-summary">{t('ideas.fieldSummary')}</Label><Textarea id="idea-summary" rows={4} value={summary} onChange={(e) => setSummary(e.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button onClick={() => add.mutate()} disabled={!title.trim() || add.isPending}>{t('common.add')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function IdeasTab() {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const nav = useDreamNav()
  const qc = useQueryClient()
  const [status, setStatus] = useState<DreamIdeaStatus>('inbox')
  const [sort, setSort] = useState<Sort>('ratio')
  const [selId, setSelId] = useState<number | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)

  const q = useQuery({ queryKey: ['dream', 'ideas', status, sort], queryFn: () => studioApi.ideas(status, sort) })
  const ideas = q.data?.ideas ?? []
  const counts = q.data?.counts
  const sel = ideas.find((i) => i.id === selId) ?? null

  useEffect(() => {
    if (!q.data) return
    if (selId === null || !ideas.some((i) => i.id === selId)) setSelId(ideas[0]?.id ?? null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data])

  const refresh = () => void qc.invalidateQueries({ queryKey: ['dream', 'ideas'] })
  const onError = (e: unknown) => toast.error(errMsg(e, locale))
  const patch = useMutation({
    mutationFn: (a: { id: number; p: { status?: DreamIdeaStatus; notes?: string; title?: string } }) => studioApi.patchIdea(a.id, a.p),
    onSuccess: refresh,
    onError,
  })
  const regen = useMutation({ mutationFn: (id: number) => studioApi.regenerateAngles(id), onSuccess: refresh, onError })
  const script = useMutation({
    mutationFn: (ideaId: number) => studioApi.createScript({ ideaId }),
    onSuccess: (s) => { void qc.invalidateQueries({ queryKey: ['dream', 'scripts'] }); nav.openScript(s.id) },
    onError,
  })
  const discardAll = useMutation({
    mutationFn: studioApi.discardInbox,
    onSuccess: (r) => { refresh(); toast.success(t('ideas.discardedAllToast', { count: r.discarded })) },
    onError,
  })

  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {})
  const handleKey = (e: KeyboardEvent) => {
    const idx = ideas.findIndex((i) => i.id === selId)
    const k = e.key.toLowerCase()
    if (k === 'escape') setSelId(null)
    else if (k === 'arrowdown') { e.preventDefault(); setSelId(ideas[Math.min(idx + 1, ideas.length - 1)]?.id ?? null) }
    else if (k === 'arrowup') { e.preventDefault(); setSelId(ideas[Math.max(idx - 1, 0)]?.id ?? null) }
    else if (!sel) return
    else if (k === 's') patch.mutate({ id: sel.id, p: { status: sel.status === 'shortlist' ? 'inbox' : 'shortlist' } })
    else if (k === 'd') patch.mutate({ id: sel.id, p: { status: sel.status === 'discarded' ? 'inbox' : 'discarded' } })
    else if (k === 'a') { if (sel.videoId) nav.openAnalysis(sel.videoId) }
    else if (k === 'c') script.mutate(sel.id)
  }
  useEffect(() => { keyRef.current = handleKey })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (nav.analysisId) return
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return
      if (document.querySelector('[role="dialog"],[role="alertdialog"]')) return
      keyRef.current(e)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [nav.analysisId])

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 pb-4">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Tabs value={status === 'discarded' ? '' : status} onValueChange={(v) => setStatus(v as DreamIdeaStatus)}>
          <TabsList>
            <TabsTrigger value="inbox">{t('ideas.tab.inbox')}{counts ? ` (${counts.inbox})` : ''}</TabsTrigger>
            <TabsTrigger value="shortlist">{t('ideas.tab.shortlist')}{counts ? ` (${counts.shortlist})` : ''}</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button size="sm" variant={status === 'discarded' ? 'secondary' : 'ghost'} onClick={() => setStatus(status === 'discarded' ? 'inbox' : 'discarded')}>
          <Archive /> {t('ideas.tab.discarded')}{counts ? ` (${counts.discarded})` : ''}
        </Button>
        <div className="ml-auto flex items-center gap-2">
          <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
            <SelectTrigger size="sm" aria-label={t('ideas.sortAria')} className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ratio">{t('ideas.sort.ratio')}</SelectItem>
              <SelectItem value="views">{t('ideas.sort.views')}</SelectItem>
              <SelectItem value="newest">{t('ideas.sort.newest')}</SelectItem>
            </SelectContent>
          </Select>
          {status === 'inbox' && (
            <Button size="sm" variant="outline" disabled={!counts?.inbox} onClick={() => setConfirmDiscard(true)}><Trash2 /> {t('ideas.discardInboxBtn')}</Button>
          )}
          <Button size="sm" onClick={() => setAddOpen(true)}><Plus /> {t('ideas.addTitle')}</Button>
        </div>
      </div>

      {q.isLoading ? (
        <div className="grid gap-2"><Skeleton className="h-20" /><Skeleton className="h-20" /></div>
      ) : ideas.length === 0 ? (
        <div className="rounded-[14px] border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">
          {status === 'inbox' ? t('ideas.emptyInbox') : status === 'shortlist' ? t('ideas.emptyShortlist') : t('ideas.emptyDiscarded')}
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 gap-3 md:grid-cols-[360px_minmax(0,1fr)]">
          <div className="min-h-0 overflow-y-auto overscroll-contain rounded-[14px] border bg-card shadow-xs">
            <ul className="space-y-1 p-2">
              {ideas.map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    onClick={() => setSelId(i.id)}
                    className={`flex w-full gap-2 rounded-[10px] border p-2 text-left ${i.id === selId ? 'border-primary bg-tint text-tint-foreground' : 'border-transparent hover:bg-muted/50'}`}
                  >
                    {i.video?.thumbnail ? (
                      <img src={thumbSrc(i.video.thumbnail)} alt="" referrerPolicy="no-referrer" className="h-14 w-10 shrink-0 rounded object-cover" />
                    ) : <div className="h-14 w-10 shrink-0 rounded bg-muted" />}
                    <div className="min-w-0 space-y-1">
                      <p className="line-clamp-2 text-sm font-medium">{i.title}</p>
                      {i.video && <MetricBadges ratio={i.video.ratio} views={i.video.views} engagement={i.video.engagement} />}
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        {i.video ? channelLine(i.video.channelName, i.video.postedAt, locale) : t('ideas.ownIdea')}
                        {i.source === 'auto' && <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">{t('ideas.autoBadge')}</Badge>}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex min-h-0 flex-col overflow-hidden rounded-[14px] border bg-card shadow-xs">
            {sel ? (
              <>
                <div className="flex shrink-0 flex-wrap items-center gap-1 border-b p-2">
                  <Button size="sm" variant="ghost" onClick={() => setSelId(null)}>{t('ideas.deselect')} <Kbd>Esc</Kbd></Button>
                  <Button size="sm" variant="ghost" aria-label={t('ideas.prevAria')} onClick={() => { const i = ideas.findIndex((x) => x.id === sel.id); setSelId(ideas[Math.max(i - 1, 0)].id) }}><ArrowUp /></Button>
                  <Button size="sm" variant="ghost" aria-label={t('ideas.nextAria')} onClick={() => { const i = ideas.findIndex((x) => x.id === sel.id); setSelId(ideas[Math.min(i + 1, ideas.length - 1)].id) }}><ArrowDown /></Button>
                  <div className="ml-auto flex flex-wrap gap-1">
                    <Button size="sm" variant="outline" onClick={() => patch.mutate({ id: sel.id, p: { status: sel.status === 'shortlist' ? 'inbox' : 'shortlist' } })}>
                      <Star /> {sel.status === 'shortlist' ? t('ideas.unshortlist') : t('ideas.shortlist')} <Kbd>S</Kbd>
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => patch.mutate({ id: sel.id, p: { status: sel.status === 'discarded' ? 'inbox' : 'discarded' } })}>
                      {sel.status === 'discarded' ? <Undo2 /> : <Trash2 />} {sel.status === 'discarded' ? t('ideas.restore') : t('ideas.discard')} <Kbd>D</Kbd>
                    </Button>
                    <Button size="sm" variant="outline" disabled={!sel.videoId} onClick={() => sel.videoId && nav.openAnalysis(sel.videoId)}><Eye /> {t('ideas.viewAnalysis')} <Kbd>A</Kbd></Button>
                    <Button size="sm" onClick={() => script.mutate(sel.id)} disabled={script.isPending}><FileText /> {t('ideas.createScript')} <Kbd>C</Kbd></Button>
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                  <IdeaDetail key={`${sel.id}-${sel.updatedAt}`} idea={sel} onPatch={(p) => patch.mutate({ id: sel.id, p })} onRegen={() => regen.mutate(sel.id)} regenBusy={regen.isPending} />
                </div>
              </>
            ) : (
              <div className="p-10 text-center text-sm text-muted-foreground">{t('ideas.selectHint')}</div>
            )}
          </div>
        </div>
      )}

      <AddIdeaDialog open={addOpen} onOpenChange={setAddOpen} onDone={refresh} />
      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('ideas.confirmDiscardTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('ideas.confirmDiscardDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.keep')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => discardAll.mutate()}>{t('ideas.discardAllBtn')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
