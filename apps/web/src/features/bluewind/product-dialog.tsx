// Sheet sửa sản phẩm (Product Lock): thông tin chung, khối khoá tiếng Anh, màu + ảnh, điều được/không được nói,
// chính sách (rỗng = chưa xác nhận), mâu thuẫn nguồn, nguồn, ghi chú. Ảnh tải/xoá ngay qua API; phần còn lại lưu bằng nút Lưu.
import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Eye, ImagePlus, Loader2, Plus, ShieldCheck, Trash2, TriangleAlert, X } from 'lucide-react'
import { toast } from 'sonner'
import {
  BW_PHOTO_ROLES, BW_PRODUCT_STATUSES, type BwConflict, type BwPhotoRole, type BwProduct, type BwProductInput,
} from '@aios/shared'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { bluewindI18n } from '@/i18n/bluewind'
import { Block, Field } from '../studio/flow/ui'
import {
  bwPhotoUrl, errText, useDeletePhoto, useDeleteProduct, useLock, useProducts, useSaveProduct, useUploadPhoto,
} from './bluewind-api'
import { Chip, useBwLabels } from './bluewind-parts'

interface ColorForm { id: string; name: string; descriptionVi: string; colorwayEn: string; existing: boolean }
interface SourceForm { label: string; url: string; note: string }
interface Form {
  name: string; slug: string; status: (typeof BW_PRODUCT_STATUSES)[number]; priceVnd: string; sizeRange: string
  summaryVi: string; lockTemplateEn: string; soleNoteVi: string; materialsVi: string
  colors: ColorForm[]
  allowed: string; banned: string; limits: string
  sizeExchangeVi: string; warrantyVi: string; shippingVi: string
  sources: SourceForm[]; conflicts: BwConflict[]; notes: string
}

const EMPTY: Form = {
  name: '', slug: '', status: 'draft', priceVnd: '', sizeRange: '', summaryVi: '', lockTemplateEn: '', soleNoteVi: '', materialsVi: '',
  colors: [], allowed: '', banned: '', limits: '', sizeExchangeVi: '', warrantyVi: '', shippingVi: '', sources: [], conflicts: [], notes: '',
}
const MAX_IMAGE = 15 * 1024 * 1024
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
const slugify = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30)

function toForm(p: BwProduct): Form {
  return {
    name: p.name, slug: p.slug, status: p.status, priceVnd: p.priceVnd === null ? '' : String(p.priceVnd), sizeRange: p.sizeRange,
    summaryVi: p.summaryVi, lockTemplateEn: p.lockTemplateEn, soleNoteVi: p.soleNoteVi, materialsVi: p.materialsVi,
    colors: p.colors.map((c) => ({ id: c.id, name: c.name, descriptionVi: c.descriptionVi, colorwayEn: c.colorwayEn, existing: true })),
    allowed: p.allowedClaimsVi.join('\n'), banned: p.bannedClaimsVi.join('\n'), limits: p.limitsVi.join('\n'),
    sizeExchangeVi: p.policy.sizeExchangeVi, warrantyVi: p.policy.warrantyVi, shippingVi: p.policy.shippingVi,
    sources: p.sources.map((s) => ({ label: s.label, url: s.url, note: s.note })),
    conflicts: p.conflicts.map((c) => ({ ...c })), notes: p.notes,
  }
}

/** `target`: 'new' = tạo mới; chuỗi khác = id sản phẩm đang sửa; null = đóng. */
export function ProductDialog({ target, onTarget, onClose }: { target: string | null; onTarget: (id: string) => void; onClose: () => void }) {
  const t = bluewindI18n.useT()
  const products = useProducts()
  const save = useSaveProduct()
  const del = useDeleteProduct()
  const isNew = target === 'new'
  const product = !isNew && target ? (products.data ?? []).find((p) => p.id === target) ?? null : null
  const [form, setForm] = useState<Form>(EMPTY)
  const [confirmDel, setConfirmDel] = useState(false)

  // Chỉ nạp lại form khi đổi sản phẩm đang mở, không nạp lại khi ảnh vừa tải (tránh mất phần đang gõ).
  const loadedId = product?.id ?? null
  useEffect(() => {
    if (!target) return
    setForm(isNew ? EMPTY : product ? toForm(product) : EMPTY)
  }, [target, loadedId])

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))
  const setColor = (i: number, patch: Partial<ColorForm>) => setForm((f) => ({ ...f, colors: f.colors.map((c, j) => (j === i ? { ...c, ...patch } : c)) }))

  const buildInput = (override?: Partial<Form>): BwProductInput | null => {
    const f = { ...form, ...override }
    if (!f.name.trim()) { toast.error(t('product.err.name')); return null }
    const price = f.priceVnd.trim() === '' ? null : Number(f.priceVnd.replace(/[.,\s]/g, ''))
    if (price !== null && (!Number.isInteger(price) || price < 0)) { toast.error(t('product.err.price')); return null }
    const used = new Set<string>()
    const colors = []
    for (const c of f.colors) {
      if (!c.name.trim()) { toast.error(t('product.err.colorName')); return null }
      let id = c.id.trim() || slugify(c.name) || 'mau'
      if (!/^[a-z0-9-]{1,30}$/.test(id)) { toast.error(t('product.err.colorId', { id })); return null }
      if (used.has(id)) { toast.error(t('product.err.colorDup', { id })); return null }
      used.add(id)
      id = id.trim()
      const photos = product?.colors.find((x) => x.id === id)?.photos ?? []
      colors.push({ id, name: c.name.trim(), descriptionVi: c.descriptionVi.trim(), colorwayEn: c.colorwayEn.trim(), photos })
    }
    return {
      name: f.name.trim(),
      ...(isNew && /^[a-z0-9-]{1,60}$/.test(f.slug.trim()) ? { slug: f.slug.trim() } : {}),
      status: f.status,
      priceVnd: price,
      sizeRange: f.sizeRange.trim(),
      summaryVi: f.summaryVi.trim(),
      lockTemplateEn: f.lockTemplateEn.trim(),
      soleNoteVi: f.soleNoteVi.trim(),
      materialsVi: f.materialsVi.trim(),
      colors,
      allowedClaimsVi: lines(f.allowed),
      bannedClaimsVi: lines(f.banned),
      limitsVi: lines(f.limits),
      policy: { sizeExchangeVi: f.sizeExchangeVi.trim(), warrantyVi: f.warrantyVi.trim(), shippingVi: f.shippingVi.trim() },
      sources: f.sources.filter((s) => s.label.trim()).map((s) => ({ label: s.label.trim(), url: s.url.trim(), note: s.note.trim() })),
      conflicts: f.conflicts,
      notes: f.notes.trim(),
    }
  }

  const submit = (override?: Partial<Form>) => {
    const input = buildInput(override)
    if (!input) return
    save.mutate({ id: isNew ? undefined : target ?? undefined, input }, {
      onSuccess: (p) => {
        toast.success(isNew ? t('product.createdToast') : t('product.savedToast'))
        if (isNew) onTarget(p.id)
        else setForm(toForm(p))
      },
      onError: (e) => toast.error(errText(e)),
    })
  }

  const markVerified = () => {
    if (!window.confirm(t('product.verifyConfirm'))) return
    set('status', 'verified')
    submit({ status: 'verified' })
  }

  const open = target !== null
  const waiting = !isNew && !!target && !product && products.isLoading
  const missing = !isNew && !!target && !product && !products.isLoading
  const openConflicts = form.conflicts.filter((c) => !c.resolved).length
  const lockNoPlaceholder = form.lockTemplateEn.trim() !== '' && !form.lockTemplateEn.includes('{{COLORWAY}}')
  const busy = save.isPending

  return (
    <>
      <Sheet open={open} onOpenChange={(o) => { if (!o && !busy) onClose() }}>
        <SheetContent className="w-full gap-0 sm:max-w-3xl">
          <SheetHeader className="border-b">
            <SheetTitle className="flex flex-wrap items-center gap-2">
              {isNew ? t('product.dialogNew') : form.name || t('product.dialogEdit')}
              {!isNew && product ? <StatusChip status={product.status} /> : null}
            </SheetTitle>
            <SheetDescription>{t('product.dialogDesc')}</SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {waiting ? <Skeleton className="h-64 w-full rounded-[14px]" /> : null}
            {missing ? <p className="text-sm text-destructive">{t('product.notFound')}</p> : null}
            {!waiting && !missing ? (
              <>
                <Block title={t('product.sec.general')}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={t('product.f.name')} htmlFor="bw-name">
                      <Input id="bw-name" value={form.name} maxLength={120} onChange={(e) => set('name', e.target.value)} />
                    </Field>
                    {isNew ? (
                      <Field label={t('product.f.slug')} htmlFor="bw-slug" hint={t('product.f.slugHint')}>
                        <Input id="bw-slug" value={form.slug} maxLength={60} placeholder="german-trainer" onChange={(e) => set('slug', e.target.value)} />
                      </Field>
                    ) : (
                      <Field label={t('product.f.status')}>
                        <Select value={form.status} onValueChange={(v) => set('status', v as Form['status'])}>
                          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {BW_PRODUCT_STATUSES.map((s) => <SelectItem key={s} value={s}>{t(`pstatus.${s}`)}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </Field>
                    )}
                    <Field label={t('product.f.price')} htmlFor="bw-price" hint={t('product.f.priceHint')}>
                      <Input id="bw-price" inputMode="numeric" value={form.priceVnd} placeholder="590000" onChange={(e) => set('priceVnd', e.target.value)} />
                    </Field>
                    <Field label={t('product.f.sizes')} htmlFor="bw-sizes">
                      <Input id="bw-sizes" value={form.sizeRange} maxLength={40} placeholder="35 - 39" onChange={(e) => set('sizeRange', e.target.value)} />
                    </Field>
                  </div>
                  <Field label={t('product.f.summary')} htmlFor="bw-summary">
                    <Textarea id="bw-summary" rows={3} value={form.summaryVi} maxLength={1500} onChange={(e) => set('summaryVi', e.target.value)} />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={t('product.f.sole')} htmlFor="bw-sole" hint={t('product.f.soleHint')}>
                      <Input id="bw-sole" value={form.soleNoteVi} maxLength={300} onChange={(e) => set('soleNoteVi', e.target.value)} />
                    </Field>
                    <Field label={t('product.f.materials')} htmlFor="bw-mat">
                      <Input id="bw-mat" value={form.materialsVi} maxLength={500} onChange={(e) => set('materialsVi', e.target.value)} />
                    </Field>
                  </div>
                  {!isNew && form.status === 'draft' ? (
                    <div className="flex flex-wrap items-center gap-3 rounded-[10px] border border-tint-border bg-tint px-3 py-2 text-sm text-tint-foreground">
                      <ShieldCheck className="size-4 shrink-0" />
                      <span className="min-w-0 flex-1">{t('product.verifyHint')}</span>
                      <Button size="sm" onClick={markVerified} disabled={busy}><CheckCircle2 />{t('product.markVerified')}</Button>
                    </div>
                  ) : null}
                </Block>

                <Block title={t('product.sec.lock')}>
                  <p className="text-xs text-muted-foreground">{t('product.lockDesc')}</p>
                  <Textarea rows={9} className="font-mono text-xs" value={form.lockTemplateEn} maxLength={3000}
                    placeholder={t('product.lockPlaceholder')} onChange={(e) => set('lockTemplateEn', e.target.value)} />
                  {lockNoPlaceholder ? (
                    <p className="flex items-center gap-1.5 text-xs text-warn-foreground"><TriangleAlert className="size-3.5" />{t('product.lockNoPlaceholder')}</p>
                  ) : null}
                </Block>

                <Block title={t('product.sec.colors', { count: form.colors.length })}
                  aside={<Button size="sm" variant="outline" onClick={() => set('colors', [...form.colors, { id: '', name: '', descriptionVi: '', colorwayEn: '', existing: false }])}><Plus />{t('product.addColor')}</Button>}>
                  {isNew ? <p className="text-xs text-muted-foreground">{t('product.photosNeedSave')}</p> : null}
                  {form.colors.length === 0 ? <p className="text-sm text-muted-foreground">{t('product.noColors')}</p> : null}
                  {form.colors.map((c, i) => (
                    <ColorEditor key={i} color={c} product={isNew ? null : product}
                      onChange={(patch) => setColor(i, patch)}
                      onRemove={() => {
                        if (c.existing && !window.confirm(t('product.removeColorConfirm', { name: c.name || c.id }))) return
                        set('colors', form.colors.filter((_, j) => j !== i))
                      }} />
                  ))}
                </Block>

                <Block title={t('product.sec.claims')}>
                  <p className="text-xs text-muted-foreground">{t('product.linesHint')}</p>
                  <div className="grid gap-3 lg:grid-cols-3">
                    <Field label={t('product.f.allowed')} htmlFor="bw-allowed">
                      <Textarea id="bw-allowed" rows={6} value={form.allowed} onChange={(e) => set('allowed', e.target.value)} />
                    </Field>
                    <Field label={t('product.f.banned')} htmlFor="bw-banned">
                      <Textarea id="bw-banned" rows={6} value={form.banned} onChange={(e) => set('banned', e.target.value)} />
                    </Field>
                    <Field label={t('product.f.limits')} htmlFor="bw-limits">
                      <Textarea id="bw-limits" rows={6} value={form.limits} onChange={(e) => set('limits', e.target.value)} />
                    </Field>
                  </div>
                </Block>

                <Block title={t('product.sec.policy')}>
                  <p className="flex items-start gap-1.5 text-xs text-warn-foreground"><TriangleAlert className="mt-px size-3.5 shrink-0" />{t('product.policyWarn')}</p>
                  {([
                    ['sizeExchangeVi', 'product.f.sizeExchange'],
                    ['warrantyVi', 'product.f.warranty'],
                    ['shippingVi', 'product.f.shipping'],
                  ] as const).map(([k, label]) => (
                    <Field key={k} htmlFor={`bw-${k}`}
                      label={t(label)}
                      hint={form[k].trim() === '' ? <Chip tone="warn">{t('product.notConfirmed')}</Chip> : <Chip tone="ok">{t('product.confirmed')}</Chip>}>
                      <Textarea id={`bw-${k}`} rows={2} value={form[k]} maxLength={300} onChange={(e) => set(k, e.target.value)} />
                    </Field>
                  ))}
                </Block>

                <Block title={t('product.sec.conflicts', { count: openConflicts })}>
                  {form.conflicts.length === 0 ? <p className="text-sm text-muted-foreground">{t('product.noConflicts')}</p> : null}
                  {form.conflicts.map((c, i) => (
                    <div key={i} className={`space-y-1.5 rounded-[10px] border p-3 text-sm ${c.resolved ? 'bg-muted/40 opacity-70' : 'border-warn-border bg-warn/50'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{c.field}</span>
                        <Button size="xs" variant={c.resolved ? 'outline' : 'default'}
                          onClick={() => set('conflicts', form.conflicts.map((x, j) => (j === i ? { ...x, resolved: !x.resolved } : x)))}>
                          {c.resolved ? t('product.reopen') : <><CheckCircle2 />{t('product.resolve')}</>}
                        </Button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <p><span className="text-xs text-muted-foreground">{t('product.ours')}: </span>{c.ours || '—'}</p>
                        <p><span className="text-xs text-muted-foreground">{t('product.theirs')}: </span>{c.theirs || '—'}</p>
                      </div>
                      {c.note ? <p className="text-xs text-muted-foreground">{c.note}</p> : null}
                    </div>
                  ))}
                </Block>

                <Block title={t('product.sec.sources')}
                  aside={<Button size="sm" variant="outline" onClick={() => set('sources', [...form.sources, { label: '', url: '', note: '' }])}><Plus />{t('product.addSource')}</Button>}>
                  {form.sources.length === 0 ? <p className="text-sm text-muted-foreground">{t('product.noSources')}</p> : null}
                  {form.sources.map((s, i) => {
                    const upd = (patch: Partial<SourceForm>) => set('sources', form.sources.map((x, j) => (j === i ? { ...x, ...patch } : x)))
                    return (
                      <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_1fr_auto]">
                        <Input value={s.label} maxLength={120} placeholder={t('product.f.sourceLabel')} onChange={(e) => upd({ label: e.target.value })} />
                        <Input value={s.url} maxLength={300} placeholder="https://" onChange={(e) => upd({ url: e.target.value })} />
                        <Input value={s.note} maxLength={300} placeholder={t('product.f.sourceNote')} onChange={(e) => upd({ note: e.target.value })} />
                        <Button size="icon" variant="outline" aria-label={t('common.delete')} onClick={() => set('sources', form.sources.filter((_, j) => j !== i))}><X /></Button>
                      </div>
                    )
                  })}
                  <Field label={t('product.f.notes')} htmlFor="bw-notes">
                    <Textarea id="bw-notes" rows={3} value={form.notes} maxLength={2000} onChange={(e) => set('notes', e.target.value)} />
                  </Field>
                </Block>
              </>
            ) : null}
          </div>

          <SheetFooter className="flex-row items-center justify-between border-t">
            {!isNew && product ? (
              <Button variant="outline" onClick={() => setConfirmDel(true)} disabled={busy}><Trash2 />{t('common.delete')}</Button>
            ) : <span />}
            <div className="flex gap-2">
              <Button variant="outline" onClick={onClose} disabled={busy}>{t('common.close')}</Button>
              <Button onClick={() => submit()} disabled={busy || waiting || missing}>
                {busy ? <Loader2 className="animate-spin" /> : null}{t('common.save')}
              </Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmDel} onOpenChange={setConfirmDel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('product.deleteTitle', { name: product?.name ?? '' })}</AlertDialogTitle>
            <AlertDialogDescription>{t('product.deleteDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => {
              if (!product) return
              del.mutate(product.id, {
                onSuccess: () => { toast.success(t('product.deletedToast')); setConfirmDel(false); onClose() },
                onError: (e) => toast.error(errText(e)),
              })
            }}>{t('common.delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export function StatusChip({ status }: { status: BwProduct['status'] }) {
  const t = bluewindI18n.useT()
  return <Chip tone={status === 'verified' ? 'ok' : status === 'draft' ? 'warn' : 'muted'}>{t(`pstatus.${status}`)}</Chip>
}

/** Một màu: tên, id, mô tả, colorwayEn + ảnh (tải/xoá ngay) + xem trước khối lock đầy đủ. */
function ColorEditor({ color, product, onChange, onRemove }: {
  color: ColorForm; product: BwProduct | null; onChange: (patch: Partial<ColorForm>) => void; onRemove: () => void
}) {
  const t = bluewindI18n.useT()
  const labels = useBwLabels()
  const upload = useUploadPhoto()
  const delPhoto = useDeletePhoto()
  const pick = useRef<HTMLInputElement>(null)
  const [role, setRole] = useState<BwPhotoRole>('hero')
  const [label, setLabel] = useState('')
  const [showLock, setShowLock] = useState(false)
  const saved = product?.colors.find((c) => c.id === color.id) ?? null
  const photos = saved?.photos ?? []
  const lock = useLock(showLock && saved ? product?.id ?? null : null, saved ? saved.id : null, product?.updatedAt ?? '')

  const take = async (files: FileList | null) => {
    if (!files || !product || !saved) return
    for (const f of Array.from(files)) {
      if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > MAX_IMAGE) { toast.error(t('product.photoBad', { name: f.name })); continue }
      try {
        await upload.mutateAsync({ productId: product.id, colorId: saved.id, file: f, role, label })
        toast.success(t('product.photoUploaded'))
      } catch (e) { toast.error(errText(e)) }
    }
    setLabel('')
  }

  return (
    <div className="space-y-3 rounded-[12px] border bg-background p-3">
      <div className="flex items-start gap-2">
        <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_9rem]">
          <Field label={t('product.f.colorName')}>
            <Input value={color.name} maxLength={40} onChange={(e) => onChange({ name: e.target.value })} />
          </Field>
          <Field label={t('product.f.colorId')}>
            <Input value={color.id} maxLength={30} disabled={color.existing} placeholder={t('product.f.colorIdAuto')} onChange={(e) => onChange({ id: e.target.value })} />
          </Field>
        </div>
        <Button size="icon" variant="outline" className="mt-5" aria-label={t('product.removeColor')} title={t('product.removeColor')} onClick={onRemove}><Trash2 /></Button>
      </div>
      <Field label={t('product.f.colorDesc')}>
        <Input value={color.descriptionVi} maxLength={300} onChange={(e) => onChange({ descriptionVi: e.target.value })} />
      </Field>
      <Field label={t('product.f.colorway')} hint={t('product.f.colorwayHint')}>
        <Textarea rows={2} className="font-mono text-xs" value={color.colorwayEn} maxLength={400} onChange={(e) => onChange({ colorwayEn: e.target.value })} />
      </Field>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">{t('product.photos', { count: photos.length })}</span>
          {saved ? (
            <Button size="xs" variant="ghost" onClick={() => setShowLock((v) => !v)}><Eye />{showLock ? t('product.hideLock') : t('product.showLock')}</Button>
          ) : null}
        </div>
        {!saved ? (
          <p className="text-xs text-muted-foreground">{t('product.photosNeedSaveColor')}</p>
        ) : (
          <>
            {photos.length === 0 ? <p className="text-sm text-muted-foreground">{t('product.noPhotos')}</p> : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2">
                {photos.map((p) => (
                  <figure key={p.file} className="group relative overflow-hidden rounded-[10px] border bg-muted">
                    <img src={bwPhotoUrl(product!.id, p.file)} alt={p.label || p.file} loading="lazy" className="aspect-square w-full object-cover" />
                    <figcaption className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-black/60 px-1.5 py-1 text-[10px] text-white">
                      <span className="rounded bg-white/20 px-1">{labels.photoRole(p.role)}</span>
                      <span className="truncate">{p.label}</span>
                    </figcaption>
                    <button type="button" aria-label={t('common.delete')} title={t('common.delete')} disabled={delPhoto.isPending}
                      onClick={() => {
                        if (!window.confirm(t('product.photoDeleteConfirm'))) return
                        delPhoto.mutate({ productId: product!.id, colorId: saved.id, file: p.file }, { onError: (e) => toast.error(errText(e)) })
                      }}
                      className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100">
                      <X className="size-3.5" />
                    </button>
                  </figure>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Select value={role} onValueChange={(v) => setRole(v as BwPhotoRole)}>
                <SelectTrigger size="sm" className="w-36"><SelectValue /></SelectTrigger>
                <SelectContent>{BW_PHOTO_ROLES.map((r) => <SelectItem key={r} value={r}>{labels.photoRole(r)}</SelectItem>)}</SelectContent>
              </Select>
              <Input className="h-7 min-w-32 flex-1" value={label} maxLength={120} placeholder={t('product.photoLabelPh')} onChange={(e) => setLabel(e.target.value)} />
              <Button size="sm" variant="outline" disabled={upload.isPending} onClick={() => pick.current?.click()}>
                {upload.isPending ? <Loader2 className="animate-spin" /> : <ImagePlus />}{t('product.uploadPhoto')}
              </Button>
              <input ref={pick} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden
                onChange={(e) => { void take(e.target.files); e.target.value = '' }} />
            </div>
          </>
        )}
        {showLock && saved ? (
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">{t('product.lockPreviewHint')}</p>
            {lock.isLoading ? <Skeleton className="h-24 w-full" /> : lock.isError
              ? <p className="text-xs text-destructive">{errText(lock.error)}</p>
              : <pre className="max-h-64 overflow-auto rounded-[10px] border bg-muted/50 p-3 text-[11px] leading-relaxed whitespace-pre-wrap">{lock.data}</pre>}
          </div>
        ) : null}
      </div>
    </div>
  )
}
