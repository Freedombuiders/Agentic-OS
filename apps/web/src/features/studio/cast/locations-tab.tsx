// Tab Locations: thư viện bối cảnh. Mỗi nơi có mô tả tiếng Anh, ánh sáng, bảng màu và ảnh cảnh rộng không người theo tỉ lệ
// (sinh bằng Nano Banana 3 hoặc ChatGPT, chủ duyệt). Bot dùng ảnh đã duyệt làm tham chiếu chung cho mọi cảnh cùng nơi.
import { useEffect, useRef, useState } from 'react'
import { AtSign, Check, ImagePlus, Loader2, MapPin, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { refHandle, STUDIO_LOCATION_RATIOS, type CastImageEngine, type StudioLocation, type StudioLocationInput } from '@aios/shared'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { studioI18n } from '@/i18n/studio'
import { Field, PanelHead, Seg } from '../flow/ui'
import { copyMention } from './copy-mention'
import { errText } from '../flow/flow-api'
import {
  locationImageUrl, useApproveLocationImage, useDeleteLocation, useGenerateLocation, useLocations, useSaveLocation, useUploadLocationImage,
} from './cast-api'

type Ratio = (typeof STUDIO_LOCATION_RATIOS)[number]
const EMPTY: StudioLocationInput = { name: '', description: '', lighting: '', palette: '', notes: '' }
const MAX_IMAGE = 15 * 1024 * 1024

export function LocationsTab() {
  const t = studioI18n.useT()
  const list = useLocations()
  const [editing, setEditing] = useState<StudioLocation | 'new' | null>(null)
  const [engine, setEngine] = useState<CastImageEngine>('nano-banana-3')
  const items = list.data ?? []

  return (
    <div className="space-y-4">
      <PanelHead icon={<MapPin />} title={t('tab.locations')} desc={t('loc.desc')}
        right={<Button onClick={() => setEditing('new')}><Plus />{t('loc.new')}</Button>} />
      <Seg label={t('pack.engine')} value={engine} onChange={setEngine}
        options={[{ value: 'nano-banana-3', label: 'Nano Banana 3' }, { value: 'chatgpt', label: 'ChatGPT' }]} />
      {list.isError ? <p className="text-sm text-destructive">{errText(list.error)}</p> : null}
      {list.isLoading ? <p className="text-sm text-muted-foreground">{t('common.loading')}</p> : null}
      {list.data && items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[14px] border border-dashed bg-card px-6 py-14 text-center">
          <div className="flex size-11 items-center justify-center rounded-[12px] bg-tint text-tint-foreground"><MapPin className="size-5" /></div>
          <h3 className="text-base font-semibold">{t('loc.emptyTitle')}</h3>
          <p className="max-w-lg text-sm text-muted-foreground">{t('loc.emptyDesc')}</p>
          <Button onClick={() => setEditing('new')}><Plus />{t('loc.new')}</Button>
        </div>
      ) : null}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4">
        {items.map((l) => <LocationCard key={l.id} l={l} engine={engine} onEdit={() => setEditing(l)} />)}
      </div>
      <LocationDialog open={editing !== null} location={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
    </div>
  )
}

function LocationCard({ l, engine, onEdit }: { l: StudioLocation; engine: CastImageEngine; onEdit: () => void }) {
  const t = studioI18n.useT()
  const gen = useGenerateLocation()
  const del = useDeleteLocation()
  const busy = l.generating.length > 0 || gen.isPending
  const missing = STUDIO_LOCATION_RATIOS.filter((r) => !l.images.some((i) => i.ratio === r))

  const generate = (ratios: Ratio[]) => {
    if (!l.description.trim()) { toast.error(t('loc.needDesc')); return }
    gen.mutate({ id: l.id, ratios, engine }, { onSuccess: () => toast.success(t('loc.queued')), onError: (e) => toast.error(errText(e)) })
  }

  return (
    <article className="flex flex-col gap-3 rounded-[14px] border bg-card p-3 shadow-xs">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold">{l.name}</h3>
          <p className="line-clamp-2 text-xs text-muted-foreground">{l.description || t('loc.noDesc')}</p>
          {l.lighting ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{t('loc.lightingShort', { v: l.lighting })}</p> : null}
        </div>
        <Button size="icon-sm" variant="outline" title={t('refs.copyMention', { m: `@${refHandle(l.name)}` })} aria-label={t('refs.copyMention', { m: `@${refHandle(l.name)}` })} onClick={() => void copyMention(`@${refHandle(l.name)}`, t)}><AtSign /></Button>
        <Button size="icon-sm" variant="outline" title={t('cast.edit')} aria-label={t('cast.edit')} onClick={onEdit}><Pencil /></Button>
        <Button size="icon-sm" variant="outline" title={t('common.delete')} aria-label={t('common.delete')} disabled={del.isPending}
          onClick={() => { if (window.confirm(t('loc.deleteConfirm', { name: l.name }))) del.mutate(l.id, { onError: (e) => toast.error(errText(e)) }) }}><Trash2 /></Button>
      </div>
      <div className="grid grid-cols-[9fr_16fr] items-start gap-2">
        {STUDIO_LOCATION_RATIOS.map((r) => <RatioSlot key={r} l={l} ratio={r} generating={l.generating.includes(r)} onGenerate={() => generate([r])} />)}
      </div>
      {l.error ? <p className="text-xs text-destructive">{l.error}</p> : null}
      <Button size="sm" variant={l.images.length ? 'outline' : 'default'} disabled={busy} onClick={() => generate(missing.length ? missing : [...STUDIO_LOCATION_RATIOS])}>
        {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}{busy ? t('pack.generating') : missing.length ? t('loc.generateMissing') : t('loc.regenerateAll')}
      </Button>
    </article>
  )
}

function RatioSlot({ l, ratio, generating, onGenerate }: { l: StudioLocation; ratio: Ratio; generating: boolean; onGenerate: () => void }) {
  const t = studioI18n.useT()
  const approve = useApproveLocationImage()
  const upload = useUploadLocationImage()
  const pick = useRef<HTMLInputElement>(null)
  const img = l.images.find((i) => i.ratio === ratio)

  const take = (f: File | undefined) => {
    if (!f) return
    if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > MAX_IMAGE) { toast.error(t('cast.f.imageBad')); return }
    upload.mutate({ id: l.id, ratio, file: f }, { onError: (e) => toast.error(errText(e)) })
  }

  return (
    <div className="space-y-1">
      <div className={cn('relative overflow-hidden rounded-[10px] border bg-muted', ratio === '9:16' ? 'aspect-[9/16]' : 'aspect-[16/9]', img?.status === 'approved' && 'border-ok')}>
        {img ? <img src={locationImageUrl(l, ratio)} alt="" loading="lazy" className="size-full object-cover" /> : null}
        {generating ? <div className="absolute inset-0 flex items-center justify-center bg-background/70"><Loader2 className="size-4 animate-spin" /></div> : null}
        <span className="absolute left-1 top-1 rounded-full bg-card/90 px-1.5 py-0.5 text-[10px] font-medium">{ratio}{img ? ` · ${t(`pack.status.${img.status}`)}` : ''}</span>
      </div>
      <div className="flex gap-1">
        {img && img.status !== 'approved' ? (
          <Button size="sm" className="h-7 flex-1 px-2 text-xs" disabled={approve.isPending}
            onClick={() => approve.mutate({ id: l.id, ratio, approved: true }, { onError: (e) => toast.error(errText(e)) })}><Check />{t('pack.approve')}</Button>
        ) : null}
        <Button size="icon-sm" variant="outline" title={t('pack.upload')} aria-label={t('pack.upload')} onClick={() => pick.current?.click()} disabled={upload.isPending}><ImagePlus /></Button>
        <Button size="icon-sm" variant="outline" title={t('pack.generate')} aria-label={t('pack.generate')} onClick={onGenerate} disabled={generating}><Sparkles /></Button>
        <input ref={pick} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { take(e.target.files?.[0]); e.target.value = '' }} />
      </div>
    </div>
  )
}

function LocationDialog({ open, location, onClose }: { open: boolean; location: StudioLocation | null; onClose: () => void }) {
  const t = studioI18n.useT()
  const save = useSaveLocation()
  const [form, setForm] = useState<StudioLocationInput>(EMPTY)
  useEffect(() => {
    if (open) setForm(location ? { name: location.name, description: location.description, lighting: location.lighting, palette: location.palette, notes: location.notes } : EMPTY)
  }, [open, location])
  const set = <K extends keyof StudioLocationInput>(k: K, v: string) => setForm((f) => ({ ...f, [k]: v }))
  const submit = () => {
    if (!form.name.trim()) { toast.error(t('loc.nameRequired')); return }
    save.mutate({ id: location?.id, input: form }, { onSuccess: () => { toast.success(t('loc.saved')); onClose() }, onError: (e) => toast.error(errText(e)) })
  }
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !save.isPending) onClose() }}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{location ? t('loc.edit') : t('loc.new')}</DialogTitle>
          <DialogDescription>{t('loc.dialogDesc')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label={t('loc.f.name')} htmlFor="loc-name"><Input id="loc-name" value={form.name} maxLength={60} onChange={(e) => set('name', e.target.value)} /></Field>
          <Field label={t('loc.f.description')} hint={t('loc.f.descriptionHint')}>
            <Textarea rows={4} value={form.description} maxLength={1200} placeholder="Small Hanoi living room, green velvet sofa, wooden bookshelf, tiled floor, balcony door with plants" onChange={(e) => set('description', e.target.value)} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('loc.f.lighting')}><Input value={form.lighting} maxLength={300} placeholder="warm window light from the left, late afternoon" onChange={(e) => set('lighting', e.target.value)} /></Field>
            <Field label={t('loc.f.palette')}><Input value={form.palette} maxLength={200} placeholder="warm beige, olive green, wood" onChange={(e) => set('palette', e.target.value)} /></Field>
          </div>
          <Field label={t('loc.f.notes')}><Textarea rows={2} value={form.notes} maxLength={600} onChange={(e) => set('notes', e.target.value)} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={save.isPending}>{t('common.cancel')}</Button>
          <Button onClick={submit} disabled={save.isPending}>{save.isPending ? <Loader2 className="animate-spin" /> : null}{t('loc.save')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
