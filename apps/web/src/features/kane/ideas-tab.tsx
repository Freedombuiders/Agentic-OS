import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { AlertTriangle, ExternalLink, Loader2, Pencil, Send, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import {
  KANE_AFTER, KANE_ANGLES, KANE_ANGLE_LABELS, KANE_EOVS, KANE_EOV_LABELS, KANE_MEDIA, KANE_MEDIA_LABELS, KANE_PLATFORMS, KANE_PLATFORM_LABELS, KANE_VIDEO_MODES, KANE_VIDEO_MODE_LABELS,
  type KaneAfter, type KaneIdea, type KaneIdeaStatus, type KanePlatform, type KaneVideoMode,
} from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { PlatformIcon } from '@/components/social-icons'
import { cn } from '@/lib/utils'
import { errMsg, kaneApi, rankLabel, useFormats, useIdeas, useKaneMutation, useKaneSettings } from './kane-api'
import { Chip, EmptyState } from './kane-ui'

const STATUS_TABS: [KaneIdeaStatus, string][] = [['inbox', 'Mới'], ['shortlist', 'Đã chọn'], ['assigned', 'Đã giao'], ['discarded', 'Đã bỏ']]
const NONE = '_none'

function Pick({ id, value, onChange, items, placeholder }: { id?: string; value: string; onChange: (v: string) => void; items: [string, string][]; placeholder: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="h-9 w-full" aria-label={placeholder}><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>{items.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
    </Select>
  )
}

function IdeaDialog({ idea, onClose }: { idea: KaneIdea | null; onClose: () => void }) {
  const formats = useFormats()
  const [f, setF] = useState<Record<string, string>>({})
  const [seed, setSeed] = useState<number | null>(null)
  if (idea && seed !== idea.id) {
    setSeed(idea.id)
    setF({
      title: idea.title, summary: idea.summary, formatId: idea.formatId ?? NONE, eov: idea.eov ?? NONE, angle: idea.angle ?? NONE, lastDab: idea.lastDab,
      rank: idea.rank?.toString() ?? NONE, hypothesis: idea.hypothesis, media: idea.media ?? NONE,
    })
  }
  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const nul = (v: string | undefined) => (!v || v === NONE ? null : v)
  const save = useKaneMutation(
    () => kaneApi.patchIdea((idea as KaneIdea).id, {
      title: f.title?.trim(), summary: f.summary, formatId: nul(f.formatId), eov: nul(f.eov), angle: nul(f.angle), lastDab: f.lastDab?.trim() ?? '',
      rank: nul(f.rank) ? Number(f.rank) : null, hypothesis: f.hypothesis?.trim() ?? '', media: nul(f.media),
    }),
    { ok: () => onClose() },
  )
  const withNone = (items: [string, string][], label: string): [string, string][] => [[NONE, label], ...items]
  return (
    <Dialog open={!!idea} onOpenChange={(o) => { if (!o) { onClose(); setSeed(null) } }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <form onSubmit={(e) => { e.preventDefault(); if (f.title?.trim()) save.mutate(undefined) }} className="space-y-3">
          <DialogHeader><DialogTitle>Sửa ý tưởng</DialogTitle></DialogHeader>
          <div className="space-y-1.5"><Label htmlFor="i-title">Tiêu đề</Label><Input id="i-title" value={f.title ?? ''} onChange={(e) => set('title')(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="i-sum">Mô tả</Label><Textarea id="i-sum" rows={3} value={f.summary ?? ''} onChange={(e) => set('summary')(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="i-dab">Câu chốt (last dab)</Label><Input id="i-dab" value={f.lastDab ?? ''} onChange={(e) => set('lastDab')(e.target.value)} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="i-fmt">Format</Label><Pick id="i-fmt" value={f.formatId ?? NONE} onChange={set('formatId')} placeholder="Format" items={withNone((formats.data ?? []).map((x) => [x.id, x.name]), 'Chưa gán format')} /></div>
            <div className="space-y-1.5"><Label htmlFor="i-media">Loại nội dung</Label><Pick id="i-media" value={f.media ?? NONE} onChange={set('media')} placeholder="Loại" items={withNone(KANE_MEDIA.map((m) => [m, KANE_MEDIA_LABELS[m]]), 'Chưa chọn')} /></div>
            <div className="space-y-1.5"><Label htmlFor="i-eov">EOV</Label><Pick id="i-eov" value={f.eov ?? NONE} onChange={set('eov')} placeholder="EOV" items={withNone(KANE_EOVS.map((m) => [m, KANE_EOV_LABELS[m]]), 'Chưa chọn')} /></div>
            <div className="space-y-1.5"><Label htmlFor="i-angle">Góc generalist</Label><Pick id="i-angle" value={f.angle ?? NONE} onChange={set('angle')} placeholder="Góc" items={withNone(KANE_ANGLES.map((m) => [m, KANE_ANGLE_LABELS[m]]), 'Chưa chọn')} /></div>
            <div className="space-y-1.5"><Label htmlFor="i-rank">Hạng (1 mạnh nhất)</Label><Pick id="i-rank" value={f.rank ?? NONE} onChange={set('rank')} placeholder="Hạng" items={withNone([1, 2, 3, 4, 5].map((n) => [String(n), `Hạng ${n}`]), 'Chưa chấm')} /></div>
            <div className="space-y-1.5"><Label htmlFor="i-hyp">Giả thuyết kiểm</Label><Input id="i-hyp" placeholder="H2" value={f.hypothesis ?? ''} onChange={(e) => set('hypothesis')(e.target.value)} /></div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Huỷ</Button>
            <Button type="submit" disabled={!f.title?.trim() || save.isPending}>{save.isPending ? <Loader2 className="animate-spin" /> : null} Lưu</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function IdeasTab() {
  const navigate = useNavigate()
  const ideas = useIdeas()
  const formats = useFormats()
  const settings = useKaneSettings()
  const [status, setStatus] = useState<KaneIdeaStatus>('inbox')
  const [fFormat, setFFormat] = useState(NONE)
  const [fEov, setFEov] = useState(NONE)
  const [fMedia, setFMedia] = useState(NONE)
  const [sel, setSel] = useState<Set<number>>(new Set())
  const [edit, setEdit] = useState<KaneIdea | null>(null)
  const [steps, setSteps] = useState({ write: true, review: true, video: true })
  const [videoMode, setVideoMode] = useState<KaneVideoMode>('studio')
  const [after, setAfter] = useState<KaneAfter>('review')
  const [platforms, setPlatforms] = useState<KanePlatform[]>(['youtube', 'facebook', 'tiktok', 'instagram'])

  const all = ideas.data ?? []
  const counts = useMemo(() => Object.fromEntries(STATUS_TABS.map(([s]) => [s, all.filter((i) => i.status === s).length])) as Record<KaneIdeaStatus, number>, [all])
  const rows = all.filter((i) => i.status === status && (fFormat === NONE || i.formatId === fFormat) && (fEov === NONE || i.eov === fEov) && (fMedia === NONE || i.media === fMedia))
  const chosen = all.filter((i) => sel.has(i.id) && (i.status === 'inbox' || i.status === 'shortlist'))

  const generate = useKaneMutation(() => kaneApi.generateIdeas(), { keys: [], ok: () => toast.success('Đã giao bot Chiến lược đề xuất thêm ý tưởng cho mọi format đã xác nhận.') })
  const discard = useKaneMutation((id: number) => kaneApi.patchIdea(id, { status: 'discarded' }), { keys: [['kane', 'ideas']] })
  const dispatch = useKaneMutation(
    () => kaneApi.dispatch({ ideaIds: chosen.map((i) => i.id), steps, videoMode, after, platforms }),
    {
      keys: [['kane']],
      ok: (r) => {
        for (const e of r.errors ?? []) toast.error(e)
        if (r.jobs?.length) { toast.success(`Đã giao ${r.jobs.length} việc cho GenBot.`); setSel(new Set()); navigate('/content/san-xuat') }
      },
    },
  )
  const toggle = (id: number) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const togglePlatform = (p: KanePlatform) => setPlatforms((x) => (x.includes(p) ? x.filter((k) => k !== p) : KANE_PLATFORMS.filter((k) => k === p || x.includes(k))))
  const s = settings.data
  const unconfirmed = chosen.filter((i) => i.formatStatus !== 'confirmed').length

  return (
    <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
          <Sparkles className="size-4 text-primary" aria-hidden />
          <span>{s?.ideasTime ? <>Bot Chiến lược đề xuất mỗi ngày lúc <b>{s.ideasTime}</b> ({s.ideasPerDay} ý tưởng)</> : 'Đề xuất tự động đang tắt'}</span>
          <Button size="sm" variant="outline" className="ml-auto" disabled={generate.isPending} onClick={() => generate.mutate(undefined)}>{generate.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />} Đề xuất thêm</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Lọc theo trạng thái ý tưởng" className="flex overflow-hidden rounded-md border">
            {STATUS_TABS.map(([k, l]) => (
              <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)} className={cn('h-9 border-r px-3 text-sm outline-none last:border-r-0 focus-visible:ring-2 focus-visible:ring-ring', status === k ? 'bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-accent')}>
                {l} <span className="text-xs">{counts[k]}</span>
              </button>
            ))}
          </div>
          <div className="w-44"><Pick value={fFormat} onChange={setFFormat} placeholder="Format" items={[[NONE, 'Mọi format'], ...(formats.data ?? []).map((f): [string, string] => [f.id, f.name])]} /></div>
          <div className="w-36"><Pick value={fEov} onChange={setFEov} placeholder="EOV" items={[[NONE, 'Mọi EOV'], ...KANE_EOVS.map((e): [string, string] => [e, KANE_EOV_LABELS[e]])]} /></div>
          <div className="w-36"><Pick value={fMedia} onChange={setFMedia} placeholder="Loại" items={[[NONE, 'Mọi loại'], ...KANE_MEDIA.map((e): [string, string] => [e, KANE_MEDIA_LABELS[e]])]} /></div>
        </div>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pb-4">
          {ideas.isLoading ? Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-24" />) : ideas.isError ? (
            <p className="text-sm text-destructive">Không tải được ý tưởng: {errMsg(ideas.error)}</p>
          ) : rows.length === 0 ? (
            <EmptyState title={status === 'inbox' ? 'Chưa có ý tưởng mới.' : 'Không có ý tưởng nào ở mục này.'}>
              {status === 'inbox' ? <p>Bấm "Đề xuất thêm" để bot Chiến lược gợi ý, hoặc "→ Ý tưởng" trên video ở tab Dream 100.</p> : null}
            </EmptyState>
          ) : rows.map((i) => {
            const selectable = i.status === 'inbox' || i.status === 'shortlist'
            return (
              <div key={i.id} className={cn('flex gap-3 rounded-lg border bg-card p-3', sel.has(i.id) && 'border-primary')}>
                <Checkbox className="mt-1" disabled={!selectable} checked={sel.has(i.id)} onCheckedChange={() => toggle(i.id)} aria-label={`Chọn ý tưởng ${i.title}`} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-start gap-2">
                    <Chip tone={i.rank === 1 ? 'ok' : 'muted'}>{rankLabel(i.rank)}</Chip>
                    <p className="min-w-0 flex-1 text-sm font-semibold leading-snug">{i.title}</p>
                    <Button size="icon-xs" variant="ghost" aria-label={`Sửa ý tưởng ${i.title}`} onClick={() => setEdit(i)}><Pencil /></Button>
                    {i.status !== 'discarded' && i.status !== 'assigned' ? <Button size="xs" variant="ghost" disabled={discard.isPending} onClick={() => discard.mutate(i.id)}><X /> Bỏ</Button> : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {i.formatName ? <Chip>{i.formatName}</Chip> : null}
                    {i.formatStatus && i.formatStatus !== 'confirmed' ? <Chip tone="warn" title="Chỉ được tự đăng khi format đã xác nhận"><AlertTriangle className="size-3" /> Format chưa xác nhận</Chip> : null}
                    {i.eov ? <Chip tone="info">EOV: {KANE_EOV_LABELS[i.eov]}</Chip> : null}
                    {i.angle ? <Chip>Góc {KANE_ANGLE_LABELS[i.angle]}</Chip> : null}
                    {i.media ? <Chip>{KANE_MEDIA_LABELS[i.media]}</Chip> : null}
                    {i.hypothesis ? <Chip>{i.hypothesis}</Chip> : null}
                  </div>
                  {i.lastDab ? <p className="text-sm italic text-muted-foreground">“{i.lastDab}”</p> : null}
                  {i.video ? (
                    <a href={i.video.url} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline">
                      <ExternalLink className="size-3 shrink-0" /><span className="truncate">Từ video: {i.video.title} · {i.video.channelName}</span>
                    </a>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <aside className="min-h-0 overflow-y-auto overscroll-contain pb-4">
        <Card><CardContent className="space-y-4 p-4">
          <h3 className="text-base font-semibold">Giao cho GenBot</h3>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Các bước</legend>
            {([['write', 'Viết kịch bản'], ['review', 'Kiểm duyệt (bot khác chấm)'], ['video', 'Làm video']] as const).map(([k, l]) => (
              <label key={k} className="flex items-center gap-2 text-sm"><Switch checked={steps[k]} onCheckedChange={(v) => setSteps((x) => ({ ...x, [k]: v }))} /> {l}</label>
            ))}
          </fieldset>
          <div className="space-y-1.5">
            <Label htmlFor="d-mode">Cách làm video</Label>
            <Pick id="d-mode" value={videoMode} onChange={(v) => setVideoMode(v as KaneVideoMode)} placeholder="Cách làm video" items={KANE_VIDEO_MODES.map((m): [string, string] => [m, KANE_VIDEO_MODE_LABELS[m]])} />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Sau khi xong</legend>
            {KANE_AFTER.map((a) => (
              <label key={a} className="flex items-start gap-2 text-sm">
                <input type="radio" name="kane-after" className="mt-1" checked={after === a} onChange={() => setAfter(a)} />
                <span>{a === 'review' ? 'Chờ tôi duyệt' : 'Tự đăng không cần duyệt'}</span>
              </label>
            ))}
            {after === 'auto' ? (
              <p className="rounded-md bg-muted/60 p-2 text-xs text-muted-foreground">
                Chỉ tự đăng khi công tắc "Tự đăng" ở tab Sản xuất đang bật{s ? <>, điểm kiểm duyệt từ <b>{s.autoMinScore}</b> trở lên</> : null} và format đã xác nhận. Không đủ điều kiện thì bài về mục Chờ duyệt.
                {unconfirmed ? <span className="mt-1 block text-amber-700 dark:text-amber-400">{unconfirmed} ý tưởng đã chọn thuộc format chưa xác nhận, sẽ không tự đăng.</span> : null}
              </p>
            ) : null}
          </fieldset>
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">Nền tảng</legend>
            <div className="flex flex-wrap gap-1.5">
              {KANE_PLATFORMS.map((p) => {
                const on = platforms.includes(p)
                return (
                  <button key={p} type="button" aria-pressed={on} onClick={() => togglePlatform(p)} className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring', on ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent')}>
                    <PlatformIcon platform={p} colored={on} className="size-3.5" />{KANE_PLATFORM_LABELS[p]}
                  </button>
                )
              })}
            </div>
          </fieldset>
          <Button className="w-full" disabled={chosen.length === 0 || dispatch.isPending} onClick={() => dispatch.mutate(undefined)}>
            {dispatch.isPending ? <Loader2 className="animate-spin" /> : <Send />} Giao {chosen.length} việc cho GenBot
          </Button>
          {chosen.length === 0 ? <p className="text-xs text-muted-foreground">Tick các ý tưởng ở bên trái rồi giao.</p> : null}
        </CardContent></Card>
      </aside>
      <IdeaDialog idea={edit} onClose={() => setEdit(null)} />
    </div>
  )
}
