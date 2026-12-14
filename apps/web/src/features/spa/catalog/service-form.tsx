// Form dịch vụ trong panel bên: 4 ô quyết định trước, phần còn lại gom vào nhóm mở rộng,
// dưới cùng là khối hoa hồng 4 vai trò và định mức vật tư.
import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Loader2, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import type { SpaService, SpaServiceConsumableInput, SpaUnit } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { spaCatalogI18n } from '@/i18n/spa-catalog'
import {
  useSaveSpaCommission,
  useSaveSpaConsumables,
  useSaveSpaService,
  useSpaConsumables,
  useSpaProducts,
  useSpaServiceCategories,
  useSpaServiceCommission,
  SPA_CATALOG_KEY,
  uploadSpaImages,
} from './api'
import {
  SpaCommissionBlock,
  commissionToDraft,
  draftToCommission,
  emptyCommissionDraft,
  type SpaCommissionDraft,
} from './commission-block'
import { SpaCard, spaFieldStyle } from './ui'
import { SpaImageGallery } from './image-gallery'

const { useT } = spaCatalogI18n

const UNITS: SpaUnit[] = ['hop', 'chai', 'lo', 'cai', 'vien', 'ml', 'mg', 'lit', 'kg', 'typ']
const NONE = '__none__'

interface Draft {
  name: string
  category_id: string
  price: string
  duration_min: string
  sale_price: string
  sort: string
  code2: string
  description: string
  bookable: boolean
  status: 'active' | 'blocked'
}

const toDraft = (s?: SpaService | null): Draft => ({
  name: s?.name ?? '',
  category_id: s?.category_id ?? '',
  price: s ? String(s.price) : '',
  duration_min: s && !s.needs_duration ? String(s.duration_min) : '',
  sale_price: s?.sale_price ? String(s.sale_price) : '',
  sort: s ? String(s.sort) : '0',
  code2: s?.code2 ?? '',
  description: s?.description ?? '',
  bookable: s?.bookable ?? true,
  status: s?.status ?? 'active',
})

const num = (s: string): number => {
  const n = Number(String(s).replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

export function SpaServiceForm({
  open,
  service,
  onOpenChange,
}: {
  open: boolean
  service: SpaService | null
  onOpenChange: (open: boolean) => void
}) {
  const t = useT()
  const [draft, setDraft] = useState<Draft>(() => toDraft(service))
  const [more, setMore] = useState(false)
  const [commission, setCommission] = useState<SpaCommissionDraft>(emptyCommissionDraft)
  const [consumables, setConsumables] = useState<SpaServiceConsumableInput[]>([])
  const [error, setError] = useState<string | null>(null)
  // Ảnh chọn khi đang tạo mới: chờ có mã rồi mới tải lên (xem submit).
  const [photos, setPhotos] = useState<File[]>([])
  const qc = useQueryClient()

  const categories = useSpaServiceCategories()
  const products = useSpaProducts({ kind: 'tieu_hao', size: 200 })
  const savedCommission = useSpaServiceCommission(service?.id)
  const savedConsumables = useSpaConsumables(service?.id)
  const saveService = useSaveSpaService()
  const saveCommission = useSaveSpaCommission()
  const saveConsumables = useSaveSpaConsumables()

  // Mở panel cho dịch vụ nào thì nạp lại bản nháp của đúng dịch vụ đó.
  useEffect(() => {
    if (!open) return
    setPhotos([])
    setDraft(toDraft(service))
    setMore(false)
    setError(null)
  }, [open, service])

  useEffect(() => {
    if (savedCommission.data) setCommission(commissionToDraft(savedCommission.data))
    else if (!service) setCommission(emptyCommissionDraft())
  }, [savedCommission.data, service])

  useEffect(() => {
    if (savedConsumables.data) {
      setConsumables(savedConsumables.data.map((c) => ({ product_id: c.product_id, qty: c.qty, unit: c.unit as SpaUnit })))
    } else if (!service) setConsumables([])
  }, [savedConsumables.data, service])

  const price = useMemo(() => num(draft.price), [draft.price])
  const busy = saveService.isPending || saveCommission.isPending || saveConsumables.isPending

  async function submit() {
    setError(null)
    if (!draft.name.trim()) return setError(t('svc.errName'))
    const duration = num(draft.duration_min)
    if (duration <= 0) return setError(t('svc.errDuration'))
    if (price < 0) return setError(t('svc.errPrice'))
    try {
      const saved = await saveService.mutateAsync({
        id: service?.id,
        input: {
          name: draft.name.trim(),
          category_id: draft.category_id || null,
          price: Math.round(price),
          sale_price: Math.round(num(draft.sale_price)),
          duration_min: Math.round(duration),
          sort: Math.round(num(draft.sort)),
          code2: draft.code2.trim() || null,
          description: draft.description.trim() || null,
          bookable: draft.bookable,
          status: draft.status,
        },
      })
      await saveCommission.mutateAsync({ serviceId: saved.id, rules: draftToCommission(commission) })
      await saveConsumables.mutateAsync({ serviceId: saved.id, items: consumables.filter((c) => c.product_id && c.qty > 0) })
      if (photos.length && !service?.id) {
        try {
          await uploadSpaImages('service', saved.id, photos)
          void qc.invalidateQueries({ queryKey: SPA_CATALOG_KEY })
        } catch (e) {
          toast.error(t('img.savedNoPhotos', { e: e instanceof Error ? e.message : String(e) }))
        }
      }
      toast.success(t('common.saved'))
      onOpenChange(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="spa-theme w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle style={{ color: 'var(--spa-fg)' }}>{service ? t('svc.formEdit') : t('svc.formNew')}</SheetTitle>
          <SheetDescription>{t('svc.formLead')}</SheetDescription>
        </SheetHeader>

        <div className="space-y-4 px-4 pb-4">
          {/* 4 ô quyết định: tên, danh mục, giá, thời lượng */}
          <SpaCard>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="svc-name" className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                  {t('common.name')} · {t('common.required')}
                </Label>
                <Input
                  id="svc-name"
                  style={spaFieldStyle}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  autoFocus
                />
              </div>
              <div>
                <Label className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                  {t('common.category')}
                </Label>
                <Select
                  value={draft.category_id || NONE}
                  onValueChange={(v) => setDraft({ ...draft, category_id: v === NONE ? '' : v })}
                >
                  <SelectTrigger style={spaFieldStyle}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>{t('common.none')}</SelectItem>
                    {(categories.data ?? []).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="svc-price" className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                  {t('common.price')} · {t('common.required')}
                </Label>
                <Input
                  id="svc-price"
                  inputMode="numeric"
                  className="spa-num"
                  style={spaFieldStyle}
                  value={draft.price}
                  onChange={(e) => setDraft({ ...draft, price: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="svc-dur" className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                  {t('svc.durationShort')} · {t('common.required')}
                </Label>
                <Input
                  id="svc-dur"
                  inputMode="numeric"
                  className="spa-num"
                  style={spaFieldStyle}
                  value={draft.duration_min}
                  placeholder="60"
                  onChange={(e) => setDraft({ ...draft, duration_min: e.target.value })}
                />
                <p className="mt-1 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
                  {t('svc.errDuration')}
                </p>
              </div>
            </div>
          </SpaCard>

          <SpaCard>
            <SpaImageGallery kind="service" ownerId={service?.id ?? null} staged={photos} onStagedChange={setPhotos} />
          </SpaCard>

          {/* Phần còn lại gom lại, mặc định đóng để form không dài ngoằng */}
          <button
            type="button"
            className="flex w-full items-center gap-2 text-sm"
            style={{ color: 'var(--spa-fg-body)' }}
            onClick={() => setMore((v) => !v)}
            aria-expanded={more}
          >
            {more ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
            {t('common.more')}
          </button>

          {more ? (
            <SpaCard>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="svc-sale" className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                    {t('common.salePrice')}
                  </Label>
                  <Input
                    id="svc-sale"
                    inputMode="numeric"
                    className="spa-num"
                    style={spaFieldStyle}
                    value={draft.sale_price}
                    onChange={(e) => setDraft({ ...draft, sale_price: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="svc-sort" className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                    {t('svc.sort')}
                  </Label>
                  <Input
                    id="svc-sort"
                    inputMode="numeric"
                    className="spa-num"
                    style={spaFieldStyle}
                    value={draft.sort}
                    onChange={(e) => setDraft({ ...draft, sort: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="svc-code2" className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                    {t('svc.code2')}
                  </Label>
                  <Input
                    id="svc-code2"
                    style={spaFieldStyle}
                    value={draft.code2}
                    onChange={(e) => setDraft({ ...draft, code2: e.target.value })}
                  />
                </div>
                <div>
                  <Label className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                    {t('common.status')}
                  </Label>
                  <Select
                    value={draft.status}
                    onValueChange={(v) => setDraft({ ...draft, status: v as Draft['status'] })}
                  >
                    <SelectTrigger style={spaFieldStyle}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">{t('common.active')}</SelectItem>
                      <SelectItem value="blocked">{t('common.blocked')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="svc-desc" className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                    {t('svc.description')}
                  </Label>
                  <Textarea
                    id="svc-desc"
                    rows={3}
                    style={spaFieldStyle}
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  />
                </div>
                <div className="flex items-center gap-2 sm:col-span-2">
                  <Switch
                    id="svc-bookable"
                    checked={draft.bookable}
                    onCheckedChange={(v) => setDraft({ ...draft, bookable: v })}
                  />
                  <Label htmlFor="svc-bookable" className="text-sm" style={{ color: 'var(--spa-fg-body)' }}>
                    {t('svc.bookable')}
                  </Label>
                </div>
              </div>
            </SpaCard>
          ) : null}

          <SpaCommissionBlock draft={commission} price={price} onChange={setCommission} />

          {/* Định mức vật tư: mỗi lần làm dịch vụ trừ bao nhiêu vật tư tiêu hao */}
          <SpaCard>
            <p className="font-medium" style={{ color: 'var(--spa-fg)' }}>
              {t('cons.title')}
            </p>
            {consumables.length === 0 ? (
              <p className="mt-2 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
                {t('cons.empty')}
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {consumables.map((row, i) => (
                  <div key={i} className="grid grid-cols-[1fr_90px_110px_auto] items-end gap-2">
                    <Select
                      value={row.product_id || NONE}
                      onValueChange={(v) =>
                        setConsumables(consumables.map((r, j) => (j === i ? { ...r, product_id: v === NONE ? '' : v } : r)))
                      }
                    >
                      <SelectTrigger style={spaFieldStyle}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>{t('common.none')}</SelectItem>
                        {(products.data?.items ?? []).map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      aria-label={t('cons.qty')}
                      inputMode="decimal"
                      className="spa-num"
                      style={spaFieldStyle}
                      value={String(row.qty)}
                      onChange={(e) =>
                        setConsumables(consumables.map((r, j) => (j === i ? { ...r, qty: num(e.target.value) } : r)))
                      }
                    />
                    <Select
                      value={row.unit}
                      onValueChange={(v) => setConsumables(consumables.map((r, j) => (j === i ? { ...r, unit: v as SpaUnit } : r)))}
                    >
                      <SelectTrigger style={spaFieldStyle}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {UNITS.map((u) => (
                          <SelectItem key={u} value={u}>
                            {u}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('cons.remove')}
                      onClick={() => setConsumables(consumables.filter((_, j) => j !== i))}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                ))}
              </div>
            )}
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => setConsumables([...consumables, { product_id: '', qty: 1, unit: 'cai' }])}
            >
              <Plus className="size-4" aria-hidden /> {t('cons.add')}
            </Button>
          </SpaCard>

          {error ? (
            <p className="text-sm" style={{ color: 'var(--spa-danger)' }} role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <SheetFooter>
          <Button onClick={() => void submit()} disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null} {t('common.save')}
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            {t('common.cancel')}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
