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
import { channelLine, errMsg, MetricBadges } from './analysis-common'
import { studioApi } from './dream-api'
import { useDreamNav } from './dream-nav'

type Sort = 'ratio' | 'views' | 'newest'

function IdeaDetail({ idea, onPatch, onRegen, regenBusy }: { idea: DreamIdea; onPatch: (p: { title?: string; notes?: string }) => void; onRegen: () => void; regenBusy: boolean }) {
  const [title, setTitle] = useState(idea.title)
  const [notes, setNotes] = useState(idea.notes)
  const v = idea.video
  return (
    <div className="space-y-5 p-5">
      <Input
        aria-label="Tiêu đề ý tưởng"
        className="h-auto border-transparent px-1 text-lg font-semibold shadow-none focus-visible:border-input"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => { const t = title.trim(); if (t && t !== idea.title) onPatch({ title: t }); else setTitle(idea.title) }}
      />
      {v && <MetricBadges ratio={v.ratio} views={v.views} engagement={v.engagement} />}
      <p className="text-sm leading-relaxed">{idea.summary || 'Chưa có tóm tắt.'}</p>
      <div className="space-y-1.5">
        <Label htmlFor={`notes-${idea.id}`}>Ghi chú của bạn</Label>
        <Textarea
          id={`notes-${idea.id}`}
          rows={4}
          placeholder="Ghi suy nghĩ, góc làm riêng của bạn… (tự lưu khi bạn bấm ra ngoài)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => { if (notes !== idea.notes) onPatch({ notes }) }}
        />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-medium">Góc khai thác</h4>
          <Button size="sm" variant="outline" onClick={onRegen} disabled={regenBusy}>
            {regenBusy ? <Loader2 className="animate-spin" /> : <RefreshCw />} Đề xuất góc khác
          </Button>
        </div>
        {idea.angles.length ? (
          <ul className="list-disc space-y-1.5 pl-5 text-sm">{idea.angles.map((g, i) => <li key={i}>{g}</li>)}</ul>
        ) : (
          <p className="text-sm text-muted-foreground">Chưa có góc nào. Bấm "Đề xuất góc khác" để AI gợi ý.</p>
        )}
      </div>
      {v && (
        <div className="space-y-1.5">
          <h4 className="text-sm font-medium">Video nguồn</h4>
          <a href={v.url} target="_blank" rel="noreferrer" className="flex gap-3 rounded-md border p-2 hover:bg-muted/50">
            {v.thumbnail && <img src={v.thumbnail} alt="" referrerPolicy="no-referrer" className="h-16 w-28 rounded object-cover" />}
            <div className="min-w-0 text-sm">
              <p className="line-clamp-2 font-medium">{v.title}</p>
              <p className="text-xs text-muted-foreground">{channelLine(v.channelName, v.postedAt)}</p>
            </div>
          </a>
        </div>
      )}
    </div>
  )
}

function AddIdeaDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const add = useMutation({
    mutationFn: () => studioApi.createIdea({ title: title.trim(), summary }),
    onSuccess: () => { setTitle(''); setSummary(''); onOpenChange(false); onDone(); toast.success('Đã thêm ý tưởng.') },
    onError: (e) => toast.error(errMsg(e)),
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Thêm ý tưởng</DialogTitle>
          <DialogDescription>Ghi một ý tưởng của riêng bạn vào hộp thư.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="idea-title">Tiêu đề</Label><Input id="idea-title" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="idea-summary">Tóm tắt</Label><Textarea id="idea-summary" rows={4} value={summary} onChange={(e) => setSummary(e.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button onClick={() => add.mutate()} disabled={!title.trim() || add.isPending}>Thêm</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function IdeasTab() {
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
  const onError = (e: unknown) => toast.error(errMsg(e))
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
    onSuccess: (r) => { refresh(); toast.success(`Đã bỏ ${r.discarded} ý tưởng trong hộp thư.`) },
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
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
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
            <TabsTrigger value="inbox">Hộp thư{counts ? ` (${counts.inbox})` : ''}</TabsTrigger>
            <TabsTrigger value="shortlist">Đã chọn{counts ? ` (${counts.shortlist})` : ''}</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button size="sm" variant={status === 'discarded' ? 'secondary' : 'ghost'} onClick={() => setStatus(status === 'discarded' ? 'inbox' : 'discarded')}>
          <Archive /> Đã bỏ{counts ? ` (${counts.discarded})` : ''}
        </Button>
        <div className="ml-auto flex items-center gap-2">
          <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
            <SelectTrigger size="sm" aria-label="Sắp xếp" className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ratio">Theo hệ số ×</SelectItem>
              <SelectItem value="views">Theo lượt xem</SelectItem>
              <SelectItem value="newest">Mới nhất</SelectItem>
            </SelectContent>
          </Select>
          {status === 'inbox' && (
            <Button size="sm" variant="outline" disabled={!counts?.inbox} onClick={() => setConfirmDiscard(true)}><Trash2 /> Bỏ hết hộp thư</Button>
          )}
          <Button size="sm" onClick={() => setAddOpen(true)}><Plus /> Thêm ý tưởng</Button>
        </div>
      </div>

      {q.isLoading ? (
        <div className="grid gap-2"><Skeleton className="h-20" /><Skeleton className="h-20" /></div>
      ) : ideas.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          {status === 'inbox'
            ? 'Hộp thư đang trống. Hãy phân tích một video ở tab Video, hoặc bật quy tắc ở tab Tự động để ý tưởng tự về đây.'
            : status === 'shortlist' ? 'Chưa chọn ý tưởng nào. Bấm S ở một ý tưởng trong hộp thư để chọn.' : 'Chưa bỏ ý tưởng nào.'}
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 gap-3 md:grid-cols-[360px_minmax(0,1fr)]">
          <div className="min-h-0 overflow-y-auto overscroll-contain rounded-lg border">
            <ul className="space-y-1 p-2">
              {ideas.map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    onClick={() => setSelId(i.id)}
                    className={`flex w-full gap-2 rounded-md border p-2 text-left ${i.id === selId ? 'border-primary bg-muted' : 'border-transparent hover:bg-muted/50'}`}
                  >
                    {i.video?.thumbnail ? (
                      <img src={i.video.thumbnail} alt="" referrerPolicy="no-referrer" className="h-14 w-10 shrink-0 rounded object-cover" />
                    ) : <div className="h-14 w-10 shrink-0 rounded bg-muted" />}
                    <div className="min-w-0 space-y-1">
                      <p className="line-clamp-2 text-sm font-medium">{i.title}</p>
                      {i.video && <MetricBadges ratio={i.video.ratio} views={i.video.views} engagement={i.video.engagement} />}
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        {i.video ? channelLine(i.video.channelName, i.video.postedAt) : 'Ý tưởng tự ghi'}
                        {i.source === 'auto' && <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">Tự động</Badge>}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border">
            {sel ? (
              <>
                <div className="flex shrink-0 flex-wrap items-center gap-1 border-b p-2">
                  <Button size="sm" variant="ghost" onClick={() => setSelId(null)}>Bỏ chọn <Kbd>Esc</Kbd></Button>
                  <Button size="sm" variant="ghost" aria-label="Ý tưởng trước" onClick={() => { const i = ideas.findIndex((x) => x.id === sel.id); setSelId(ideas[Math.max(i - 1, 0)].id) }}><ArrowUp /></Button>
                  <Button size="sm" variant="ghost" aria-label="Ý tưởng sau" onClick={() => { const i = ideas.findIndex((x) => x.id === sel.id); setSelId(ideas[Math.min(i + 1, ideas.length - 1)].id) }}><ArrowDown /></Button>
                  <div className="ml-auto flex flex-wrap gap-1">
                    <Button size="sm" variant="outline" onClick={() => patch.mutate({ id: sel.id, p: { status: sel.status === 'shortlist' ? 'inbox' : 'shortlist' } })}>
                      <Star /> {sel.status === 'shortlist' ? 'Bỏ chọn' : 'Chọn'} <Kbd>S</Kbd>
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => patch.mutate({ id: sel.id, p: { status: sel.status === 'discarded' ? 'inbox' : 'discarded' } })}>
                      {sel.status === 'discarded' ? <Undo2 /> : <Trash2 />} {sel.status === 'discarded' ? 'Khôi phục' : 'Bỏ'} <Kbd>D</Kbd>
                    </Button>
                    <Button size="sm" variant="outline" disabled={!sel.videoId} onClick={() => sel.videoId && nav.openAnalysis(sel.videoId)}><Eye /> Xem phân tích <Kbd>A</Kbd></Button>
                    <Button size="sm" onClick={() => script.mutate(sel.id)} disabled={script.isPending}><FileText /> Tạo kịch bản <Kbd>C</Kbd></Button>
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                  <IdeaDetail key={`${sel.id}-${sel.updatedAt}`} idea={sel} onPatch={(p) => patch.mutate({ id: sel.id, p })} onRegen={() => regen.mutate(sel.id)} regenBusy={regen.isPending} />
                </div>
              </>
            ) : (
              <div className="p-10 text-center text-sm text-muted-foreground">Chọn một ý tưởng ở bên trái để xem chi tiết.</div>
            )}
          </div>
        </div>
      )}

      <AddIdeaDialog open={addOpen} onOpenChange={setAddOpen} onDone={refresh} />
      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Bỏ hết ý tưởng trong hộp thư?</AlertDialogTitle>
            <AlertDialogDescription>Các ý tưởng sẽ chuyển sang mục Đã bỏ. Bạn vẫn khôi phục lại được.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Giữ lại</AlertDialogCancel>
            <AlertDialogAction onClick={() => discardAll.mutate()}>Bỏ hết</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
