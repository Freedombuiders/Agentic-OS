import { useState } from 'react'
import { Check, ChevronRight, ImagePlus, Loader2, RotateCcw, Sparkles, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { CAST_STUDIO_RATIOS, type CastCharacter, type CastImageEngine } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useLocale, type MessageEntry } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { packImageUrl, useCastSettings, useDeletePackImage, useGeneratePack } from '../studio/cast/cast-api'
import { PackDialog } from '../studio/cast/pack-dialog'
import { uploadClip } from '../studio/studio-api'
import { presets } from './studio-presets'

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')

export function KolStudio({ kol }: { kol: CastCharacter }) {
  const lang = useLocale()
  const tr = (vi: string, en: string) => lang === 'vi' ? vi : en
  const [selected, setSelected] = useState<Partial<Record<string, MessageEntry>>>({})
  const [group, setGroup] = useState<typeof presets[number]>()
  const [search, setSearch] = useState('')
  const [note, setNote] = useState('')
  const [only, setOnly] = useState(false)
  const [model, setModel] = useState<CastImageEngine>()
  const [aspect, setAspect] = useState<typeof CAST_STUDIO_RATIOS[number]>('3:4')
  const [count, setCount] = useState(2)
  const [pack, setPack] = useState(false)
  const [file, setFile] = useState<File>()
  const [uploading, setUploading] = useState(false)
  const settings = useCastSettings()
  const engine = model ?? settings.data?.engine ?? 'chatgpt'
  const generate = useGeneratePack()
  const remove = useDeletePackImage()
  const approved = (role: string) => kol.images.find(i => i.role === role && i.status === 'approved' && i.path)
  const front = approved('front')
  const body = approved('full_body')
  const photos = kol.images.filter(i => i.role === 'studio')
  const busy = uploading || generate.isPending || kol.images.some(i => i.status === 'generating')
  const prompt = [
    note.trim(),
    ...presets.map(g => !only && selected[g.en] && g.en + ': ' + selected[g.en]?.en),
  ].filter(Boolean).join('\n')
  const ready = front && !busy && (!only || !!note.trim())
  const fallback = tr('Mặc định', 'Default')
  const choose = (option?: MessageEntry) => {
    if (group) setSelected({ ...selected, [group.en]: option })
    setGroup(undefined)
  }
  const create = async () => {
    if (!ready) return
    try {
      setUploading(true)
      const composition = file ? (await uploadClip(file, () => {}, 'image')).path : undefined
      await generate.mutateAsync({ id: kol.id, roles: ['studio'], prompt, engine, aspect, count, composition })
      toast.success(tr('Đã gửi yêu cầu tạo ảnh', 'Photos queued'))
    } catch (e) {
      toast.error(String(e))
    } finally {
      setUploading(false)
    }
  }

  return <div className="@container min-w-0 space-y-4 text-sm">
    <div className="grid items-start gap-4 @4xl:grid-cols-[minmax(0,1fr)_310px]">
      <section className="min-w-0 space-y-4 rounded-2xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{tr('Sáng tạo của bạn', 'Creative direction')}</h2>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} />{tr('Chỉ dùng prompt của tôi', 'Use only my prompt')}</label>
        </div>
        <label className="block space-y-2">
          <span className="text-xs text-muted-foreground">{only ? 'Prompt' : tr('Chỉ dẫn thêm (tùy chọn)', 'Additional instructions (optional)')}</span>
          <textarea className="block w-full rounded-lg border bg-background p-3 focus-visible:outline-primary" rows={3} maxLength={1800}
            value={note} onChange={e => setNote(e.target.value)} onKeyDown={e => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); void create() }
            }} placeholder={tr('Ví dụ, cười nhẹ nhìn ra cửa sổ, tay cầm ly cà phê', 'Smiling by the window, holding a cup of coffee')} />
        </label>
        {!only && <div className="grid gap-2 @lg:grid-cols-2">
          {presets.map(g => {
            const choice = selected[g.en]
            const Icon = g.icon
            return <button key={g.en} type="button" onClick={() => { setSearch(''); setGroup(g) }}
              className={cn('flex min-w-0 items-center gap-3 rounded-xl border p-2 text-left transition hover:border-primary/50 hover:bg-muted/50', choice && 'border-primary/50 bg-primary/5')}>
              <span className="grid h-14 w-11 shrink-0 place-items-center rounded-lg bg-tint text-primary"><Icon className="size-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{g[lang]}</span>
                <span className="block truncate font-medium">{choice?.[lang] ?? fallback}</span>
                <span className="block text-xs text-muted-foreground">{g.options.length} {tr('lựa chọn', 'options')}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </button>
          })}
        </div>}
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="font-medium">{tr('Ảnh để tái tạo', 'Composition reference')}</h3>
            <span className="text-xs text-muted-foreground">{tr('Lấy bố cục, dáng và ánh sáng, bỏ qua khuôn mặt.', 'Use layout, pose and lighting only. Ignore the face.')}</span>
          </div>
          {file ? <div className="flex items-center gap-2 rounded-lg border p-2"><span className="flex-1 truncate">{file.name}</span>
            <Button variant="ghost" size="icon-sm" aria-label={tr('Bỏ ảnh', 'Remove image')} onClick={() => setFile(undefined)}><X /></Button></div> :
            <label className="relative flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed p-4 text-xs text-muted-foreground hover:bg-muted focus-within:ring-2">
              <ImagePlus className="size-4" />{tr('Kéo thả hoặc chọn ảnh', 'Drop or choose an image')} · JPG, PNG, WebP
              <input type="file" className="absolute inset-0 size-full cursor-pointer opacity-0" accept="image/jpeg,image/png,image/webp"
                onChange={e => setFile(e.target.files?.[0])} />
            </label>}
        </div>
      </section>
      <section className="min-w-0 space-y-4 rounded-2xl border bg-card p-4">
        <h2 className="text-base font-semibold">{tr('Thiết lập ảnh', 'Image settings')}</h2>
        <label className="block space-y-2"><span>{tr('Mô hình', 'Model')}</span>
          <select className="block w-full rounded-lg border bg-background p-2" value={engine} onChange={e => setModel(e.target.value as CastImageEngine)}>
            <option value="chatgpt">ChatGPT</option><option value="nano-banana-3">Nano Banana 3</option>
          </select>
        </label>
        <fieldset><legend className="mb-2">{tr('Tỷ lệ', 'Aspect ratio')}</legend>
          <div className="grid grid-cols-4 gap-1">{CAST_STUDIO_RATIOS.map(r =>
            <button key={r} aria-pressed={aspect === r} onClick={() => setAspect(r)}
              className="flex h-16 flex-col items-center justify-end gap-1 rounded-lg border pb-1.5 hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary">
              <span className="h-6 max-w-9 rounded-xs border border-current" style={{ aspectRatio: r.replace(':', '/') }} />{r}
            </button>)}</div>
        </fieldset>
        <fieldset><legend className="mb-2">{tr('Số ảnh', 'Photos')}</legend>
          <div className="grid grid-cols-4 gap-1">{[1, 2, 3, 4].map(n => <Button key={n} aria-pressed={count === n} variant={count === n ? 'default' : 'outline'} onClick={() => setCount(n)}>{n}</Button>)}</div>
        </fieldset>
        <div className="space-y-2 border-t pt-3">
          <div className="flex items-center justify-between">{tr('Ảnh nhận diện', 'Identity references')}
            <Button size="sm" variant="ghost" onClick={() => setPack(true)}>{tr('Bộ ảnh', 'Identity pack')} <ChevronRight /></Button>
          </div>
          {front ? <div className="flex gap-3">{[front, body].map((img, i) => img && <figure key={img.id}>
            <img className="h-20 w-16 rounded-lg border object-cover object-top" src={packImageUrl(kol, img)} alt={kol.name} />
            <figcaption className="mt-1 text-xs text-muted-foreground">{i ? tr('Toàn thân', 'Full body') : tr('Khuôn mặt', 'Face')}</figcaption>
          </figure>)}</div> : <p className="text-xs text-muted-foreground">{tr('Mở Bộ ảnh và duyệt ảnh chính diện trước khi tạo.', 'Approve a front photo in the identity pack first.')}</p>}
        </div>
        {prompt && <details className="text-xs"><summary className="cursor-pointer">{tr('Xem trước prompt', 'Preview prompt')}</summary>
          <p className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words text-muted-foreground">{prompt}</p></details>}
        <div className="flex gap-2">
          <Button size="icon-lg" variant="outline" title={tr('Đặt lại', 'Reset')} aria-label={tr('Đặt lại', 'Reset')} onClick={() => {
            setNote(''); setSelected({}); setOnly(false); setFile(undefined); setCount(2); setAspect('3:4'); setModel(undefined)
          }}><RotateCcw /></Button>
          <Button className="flex-1" size="lg" disabled={!ready} onClick={create}>
            {busy ? <><Loader2 className="animate-spin" />{tr('Đang tạo', 'Generating')}</> : <><Sparkles />{tr('Tạo ' + count + ' ảnh', 'Create ' + count + (count === 1 ? ' photo' : ' photos'))}</>}
          </Button>
        </div>
      </section>
    </div>
    {photos.length > 0 && <section className="space-y-3">
      <h2 className="font-semibold">{tr('Ảnh Studio', 'Studio photos')} · {photos.length}</h2>
      <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">{photos.map(photo =>
        <div key={photo.id} className="min-w-0 overflow-hidden rounded-xl border bg-card">
          {photo.status === 'generating' ? <div className="grid h-40 place-items-center"><Loader2 className="animate-spin" /></div> : <>
            {photo.path && <a href={packImageUrl(kol, photo)} target="_blank" rel="noreferrer"><img loading="lazy" alt={kol.name} src={packImageUrl(kol, photo)} className="aspect-square w-full object-contain" /></a>}
            <div className="flex items-center gap-2 p-2">
              <span className="min-w-0 flex-1 break-words text-xs" title={photo.note}>{photo.status === 'failed' ? photo.note : <span className="line-clamp-2">{photo.note || fallback}</span>}</span>
              <Button size="icon-sm" variant="ghost" aria-label={tr('Xóa', 'Delete')} onClick={() => {
                if (window.confirm(tr('Xóa ảnh Studio này?', 'Delete this Studio photo?'))) remove.mutate({ id: kol.id, imageId: photo.id }, { onError: e => toast.error(e.message) })
              }}><Trash2 /></Button>
            </div>
          </>}
        </div>)}</div>
    </section>}
    <PackDialog character={pack ? kol : null} onClose={() => setPack(false)} />
    <Dialog open={!!group} onOpenChange={open => { if (!open) setGroup(undefined) }}>
      {group && <DialogContent className="sm:max-w-2xl" aria-describedby={undefined}>
        <DialogHeader><DialogTitle>{group[lang]}</DialogTitle></DialogHeader>
        <Input placeholder={tr('Tìm lựa chọn…', 'Search options…')} value={search} onChange={e => setSearch(e.target.value)} />
        <div className="grid max-h-[55vh] grid-cols-2 gap-2 overflow-y-auto p-1 sm:grid-cols-3">
          {[undefined, ...group.options].filter(o => !o || normalize(o.vi + ' ' + o.en).includes(normalize(search.trim()))).map(o =>
            <button key={o?.en ?? 'default'} aria-pressed={selected[group.en] === o} onClick={() => choose(o)}
              className="flex items-center justify-between gap-1 rounded-lg border p-3 text-left hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/10">
              {o?.[lang] ?? fallback}{selected[group.en] === o && <Check className="size-4 shrink-0 text-primary" />}
            </button>)}
        </div>
      </DialogContent>}
    </Dialog>
  </div>
}
