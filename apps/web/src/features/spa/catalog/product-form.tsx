// Form sản phẩm trong panel bên. Giá nhập chỉ nạp khi người dùng chủ động bấm hiện,
// và chỉ nạp được khi có quyền product.cost.view (server trả 403 thì ô giữ nguyên ****).
import { useEffect, useState } from 'react'
import { Eye, Loader2, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import type { SpaProduct, SpaProductKind, SpaUnit } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { spaCatalogI18n } from '@/i18n/spa-catalog'
import {
  spaForbidden,
  useSaveSpaProduct,
  useSpaBrands,
  useSpaProductCategories,
  useSpaProductCost,
  SPA_CATALOG_KEY,
  uploadSpaImages,
} from './api'
import { SpaCard, spaFieldStyle } from './ui'
import { SpaImageGallery } from './image-gallery'

const { useT } = spaCatalogI18n

const UNITS: SpaUnit[] = ['hop', 'chai', 'lo', 'cai', 'vien', 'ml', 'mg', 'lit', 'kg', 'typ']
const KINDS: SpaProductKind[] = ['ban', 'tieu_hao', 'thuoc']
const NONE = '__none__'
const MASK = '****'

interface Draft {
  name: string
  kind: SpaProductKind
  brand_id: string
  category_id: string
  price: string
  sale_price: string
  base_unit: SpaUnit
  sub_unit: string
  sub_ratio: string
  sku: string
  barcode: string
  status: 'active' | 'blocked'
}

const toDraft = (p?: SpaProduct | null): Draft => ({
  name: p?.name ?? '',
  kind: p?.kind ?? 'ban',
  brand_id: p?.brand_id ?? '',
  category_id: p?.category_id ?? '',
  price: p ? String(p.price) : '',
  sale_price: p?.sale_price ? String(p.sale_price) : '',
  base_unit: (p?.base_unit as SpaUnit) ?? 'cai',
  sub_unit: p?.sub_unit ?? '',
  sub_ratio: p?.sub_ratio ? String(p.sub_ratio) : '',
  sku: p?.sku ?? '',
  barcode: p?.barcode ?? '',
  status: p?.status ?? 'active',
})

const num = (s: string): number => {
  const n = Number(String(s).replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

export function SpaProductForm({
  open,
  product,
  onOpenChange,
}: {
  open: boolean
  product: SpaProduct | null
  onOpenChange: (open: boolean) => void
}) {
  const t = useT()
  const [draft, setDraft] = useState<Draft>(() => toDraft(product))
  const [error, setError] = useState<string | null>(null)
  // Ảnh chọn khi đang tạo mới: chờ có mã rồi mới tải lên (xem submit).
  const [photos, setPhotos] = useState<File[]>([])
  const qc = useQueryClient()
  // Giá nhập: null = chưa mở khoá (hiện ****), chuỗi = đang sửa.
  const [cost, setCost] = useState<string | null>(null)
  const [wantCost, setWantCost] = useState(false)

  const brands = useSpaBrands()
  const categories = useSpaProductCategories()
  const costQuery = useSpaProductCost(wantCost && product ? product.id : null)
  const save = useSaveSpaProduct()

  useEffect(() => {
    if (!open) return
    setPhotos([])
    setDraft(toDraft(product))
    setError(null)
    setCost(product ? null : '')
    setWantCost(false)
  }, [open, product])

  useEffect(() => {
    if (costQuery.data) setCost(costQuery.data.cost_price == null ? '' : String(costQuery.data.cost_price))
  }, [costQuery.data])

  const costLocked = spaForbidden(costQuery.error)

  async function submit() {
    setError(null)
    if (!draft.name.trim()) return setError(t('prd.errName'))
    if (num(draft.price) < 0) return setError(t('prd.errPrice'))
    if (draft.sub_unit && num(draft.sub_ratio) <= 0) return setError(t('prd.errSubRatio'))
    try {
      const saved = await save.mutateAsync({
        id: product?.id,
        input: {
          name: draft.name.trim(),
          kind: draft.kind,
          brand_id: draft.brand_id || null,
          category_id: draft.category_id || null,
          price: Math.round(num(draft.price)),
          sale_price: Math.round(num(draft.sale_price)),
          base_unit: draft.base_unit,
          sub_unit: (draft.sub_unit || null) as SpaUnit | null,
          sub_ratio: draft.sub_unit ? num(draft.sub_ratio) : null,
          sku: draft.sku.trim() || null,
          barcode: draft.barcode.trim() || null,
          status: draft.status,
          // Chỉ gửi giá nhập khi đã mở khoá được ô đó, tránh ghi đè bằng giá trị rỗng.
          ...(cost !== null ? { cost_price: cost.trim() === '' ? null : Math.round(num(cost)) } : {}),
        },
      })
      if (photos.length && !product?.id) {
        try {
          await uploadSpaImages('product', saved.id, photos)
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
      <SheetContent side="right" className="spa-theme w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle style={{ color: 'var(--spa-fg)' }}>{product ? t('prd.formEdit') : t('prd.formNew')}</SheetTitle>
          <SheetDescription>{product?.code ?? ''}</SheetDescription>
        </SheetHeader>

        <div className="space-y-4 px-4 pb-4">
          <SpaCard>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="prd-name" className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                  {t('common.name')} · {t('common.required')}
                </Label>
                <Input
                  id="prd-name"
                  style={spaFieldStyle}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  autoFocus
                />
              </div>
              <div>
                <Label className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                  {t('prd.kind')}
                </Label>
                <Select value={draft.kind} onValueChange={(v) => setDraft({ ...draft, kind: v as SpaProductKind })}>
                  <SelectTrigger style={spaFieldStyle}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {KINDS.map((k) => (
                      <SelectItem key={k} value={k}>
                        {t(`prd.kind.${k}` as 'prd.kind.ban')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="prd-price" className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                  {t('common.price')} · {t('common.required')}
                </Label>
                <Input
                  id="prd-price"
                  inputMode="numeric"
                  className="spa-num"
                  style={spaFieldStyle}
                  value={draft.price}
                  onChange={(e) => setDraft({ ...draft, price: e.target.value })}
                />
              </div>
              <div>
                <Label className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                  {t('prd.brand')}
                </Label>
                <Select
                  value={draft.brand_id || NONE}
                  onValueChange={(v) => setDraft({ ...draft, brand_id: v === NONE ? '' : v })}
                >
                  <SelectTrigger style={spaFieldStyle}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>{t('common.none')}</SelectItem>
                    {(brands.data ?? []).map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
            </div>
          </SpaCard>

          <SpaCard>
            <SpaImageGallery kind="product" ownerId={product?.id ?? null} staged={photos} onStagedChange={setPhotos} />
          </SpaCard>

          <SpaCard>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                  {t('prd.unit')}
                </Label>
                <Select value={draft.base_unit} onValueChange={(v) => setDraft({ ...draft, base_unit: v as SpaUnit })}>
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
              </div>
              <div>
                <Label className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                  {t('prd.subUnit')}
                </Label>
                <Select
                  value={draft.sub_unit || NONE}
                  onValueChange={(v) => setDraft({ ...draft, sub_unit: v === NONE ? '' : v })}
                >
                  <SelectTrigger style={spaFieldStyle}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>{t('common.none')}</SelectItem>
                    {UNITS.map((u) => (
                      <SelectItem key={u} value={u}>
                        {u}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {draft.sub_unit ? (
                <div>
                  <Label htmlFor="prd-ratio" className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                    {t('prd.subRatio')}
                  </Label>
                  <Input
                    id="prd-ratio"
                    inputMode="decimal"
                    className="spa-num"
                    style={spaFieldStyle}
                    value={draft.sub_ratio}
                    onChange={(e) => setDraft({ ...draft, sub_ratio: e.target.value })}
                  />
                </div>
              ) : null}
              <div>
                <Label htmlFor="prd-sale" className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                  {t('common.salePrice')}
                </Label>
                <Input
                  id="prd-sale"
                  inputMode="numeric"
                  className="spa-num"
                  style={spaFieldStyle}
                  value={draft.sale_price}
                  onChange={(e) => setDraft({ ...draft, sale_price: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="prd-sku" className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                  {t('prd.sku')}
                </Label>
                <Input
                  id="prd-sku"
                  style={spaFieldStyle}
                  value={draft.sku}
                  onChange={(e) => setDraft({ ...draft, sku: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="prd-barcode" className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                  {t('prd.barcode')}
                </Label>
                <Input
                  id="prd-barcode"
                  style={spaFieldStyle}
                  value={draft.barcode}
                  onChange={(e) => setDraft({ ...draft, barcode: e.target.value })}
                />
              </div>
              <div>
                <Label className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                  {t('common.status')}
                </Label>
                <Select value={draft.status} onValueChange={(v) => setDraft({ ...draft, status: v as Draft['status'] })}>
                  <SelectTrigger style={spaFieldStyle}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">{t('common.active')}</SelectItem>
                    <SelectItem value="blocked">{t('common.blocked')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </SpaCard>

          {/* Giá nhập: dữ liệu nhạy cảm, nằm riêng một thẻ và mặc định che */}
          <SpaCard>
            <Label htmlFor="prd-cost" className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
              {t('prd.cost')}
            </Label>
            {cost === null ? (
              <div className="flex items-center gap-2">
                <Input id="prd-cost" readOnly value={MASK} className="spa-num" style={spaFieldStyle} />
                <Button variant="outline" size="sm" disabled={costQuery.isFetching} onClick={() => setWantCost(true)}>
                  {costQuery.isFetching ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <Eye className="size-4" aria-hidden />
                  )}
                  {t('prd.costShow')}
                </Button>
              </div>
            ) : (
              <Input
                id="prd-cost"
                inputMode="numeric"
                className="spa-num"
                style={spaFieldStyle}
                value={cost}
                placeholder={t('prd.costNotSet')}
                onChange={(e) => setCost(e.target.value)}
              />
            )}
            {costLocked ? (
              <p className="mt-2 flex items-center gap-1 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
                <Lock className="size-3" aria-hidden /> {t('prd.costNoPerm')}
              </p>
            ) : null}
          </SpaCard>

          {error ? (
            <p className="text-sm" style={{ color: 'var(--spa-danger)' }} role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <SheetFooter>
          <Button onClick={() => void submit()} disabled={save.isPending}>
            {save.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null} {t('common.save')}
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>
            {t('common.cancel')}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
