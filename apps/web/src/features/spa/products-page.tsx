// Màn Sản phẩm (/spa/products). Cột đầu là SL còn lại kèm tình trạng kho:
// tồn âm là lỗi dữ liệu thật của phòng khám nên phải đập vào mắt trước tên sản phẩm.
import { useMemo, useState } from 'react'
import { AlertTriangle, CircleSlash, Minus, Pencil, Plus } from 'lucide-react'
import type { SpaProduct, SpaProductKind } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { spaCatalogI18n } from '@/i18n/spa-catalog'
import { SpaShell } from './spa-shell'
import { useSpaBrands, useSpaProducts, type SpaProductFilters } from './catalog/api'
import { SpaProductForm } from './catalog/product-form'
import { SpaThumb } from './catalog/image-gallery'
import {
  SpaCard,
  SpaEmptyState,
  SpaErrorState,
  SpaFilteredEmptyState,
  SpaHiddenColumnsNote,
  SpaTableFrame,
  SpaTableSkeleton,
  spaFieldStyle,
  spaMoney,
  spaNumber,
  uniformColumns,
} from './catalog/ui'

const { useT } = spaCatalogI18n

const TABS: ('all' | SpaProductKind)[] = ['all', 'ban', 'tieu_hao', 'thuoc']
const MASK = '****'

/** Tình trạng kho: chữ + hình, không chỉ dựa vào màu. */
function stockState(qty: number | null): 'unknown' | 'negative' | 'out' | 'ok' {
  if (qty == null) return 'unknown'
  if (qty < 0) return 'negative'
  if (qty === 0) return 'out'
  return 'ok'
}

export function SpaProductsPage() {
  const t = useT()
  const [tab, setTab] = useState<'all' | SpaProductKind>('all')
  const [filters, setFilters] = useState<SpaProductFilters>({ page: 1, size: 100 })
  const [editing, setEditing] = useState<SpaProduct | null>(null)
  const [formOpen, setFormOpen] = useState(false)

  const query: SpaProductFilters = { ...filters, kind: tab === 'all' ? undefined : tab }
  const list = useSpaProducts(query)
  const brands = useSpaBrands()

  const rows = list.data?.items ?? []
  const summary = list.data?.summary

  const { hidden, notes } = useMemo(
    () =>
      uniformColumns(rows, [
        { key: 'kind', label: t('prd.kind'), show: (r) => r.kind },
        { key: 'brand', label: t('prd.brand'), show: (r) => r.brand_name ?? '—' },
        { key: 'category', label: t('common.category'), show: (r) => r.category_name ?? '—' },
        { key: 'sale', label: t('common.salePrice'), show: (r) => String(r.sale_price) },
        { key: 'status', label: t('common.status'), show: (r) => (r.status === 'active' ? t('common.active') : t('common.blocked')) },
      ]),
    [rows, t],
  )

  const activeFilterLabels = [
    filters.q ? `“${filters.q}”` : null,
    tab === 'all' ? null : t(`prd.kind.${tab}` as 'prd.kind.ban'),
    filters.brand_id ? brands.data?.find((b) => b.id === filters.brand_id)?.name ?? filters.brand_id : null,
    filters.negative_only ? t('prd.stock.negative') : null,
  ].filter(Boolean) as string[]

  const clearFilters = () => {
    setFilters({ page: 1, size: 100 })
    setTab('all')
  }

  const openForm = (p: SpaProduct | null) => {
    setEditing(p)
    setFormOpen(true)
  }

  const tabCount = (k: 'all' | SpaProductKind): number | null => {
    if (!summary) return null
    return k === 'all' ? summary.total : summary[k]
  }

  return (
    <SpaShell title={t('prd.title')}>
      {summary && summary.stock_ready && summary.negative_stock > 0 ? (
        <SpaCard className="mb-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" style={{ color: 'var(--spa-danger)' }} aria-hidden />
            <div className="flex-1">
              <p className="font-medium" style={{ color: 'var(--spa-fg)' }}>
                {t('prd.warnNegative', { n: summary.negative_stock })}
              </p>
              <Button
                size="sm"
                variant={filters.negative_only ? 'default' : 'outline'}
                className="mt-3"
                onClick={() => setFilters((f) => ({ ...f, negative_only: !f.negative_only, page: 1 }))}
              >
                {t('prd.stock.negative')}
              </Button>
            </div>
          </div>
        </SpaCard>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Tabs value={tab} onValueChange={(v) => setTab(v as 'all' | SpaProductKind)}>
          <TabsList>
            {TABS.map((k) => {
              const n = tabCount(k)
              const label = k === 'all' ? t('common.all') : t(`prd.kind.${k}` as 'prd.kind.ban')
              return (
                <TabsTrigger key={k} value={k}>
                  {label}
                  {n == null ? '' : ` · ${n}`}
                </TabsTrigger>
              )
            })}
          </TabsList>
        </Tabs>
        <Input
          className="max-w-xs"
          style={spaFieldStyle}
          placeholder={t('common.search')}
          value={filters.q ?? ''}
          onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value, page: 1 }))}
          aria-label={t('common.search')}
        />
        <div className="flex-1" />
        <Button size="sm" onClick={() => openForm(null)}>
          <Plus className="size-4" aria-hidden /> {t('prd.new')}
        </Button>
      </div>

      {list.isPending ? (
        <SpaTableSkeleton cols={6} />
      ) : list.isError ? (
        <SpaErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : rows.length === 0 && activeFilterLabels.length ? (
        <SpaFilteredEmptyState filters={activeFilterLabels.join(' · ')} onClear={clearFilters} />
      ) : rows.length === 0 ? (
        <SpaEmptyState
          title={t('prd.emptyTitle')}
          desc={t('prd.emptyDesc')}
          action={
            <Button onClick={() => openForm(null)}>
              <Plus className="size-4" aria-hidden /> {t('prd.new')}
            </Button>
          }
        />
      ) : (
        <SpaTableFrame>
          <Table>
            <TableHeader>
              <TableRow style={{ background: 'var(--spa-surface-2)' }}>
                <TableHead className="w-52">{t('prd.stock')}</TableHead>
                <TableHead>{t('common.name')}</TableHead>
                <TableHead className="w-28">{t('common.code')}</TableHead>
                {hidden.kind ? null : <TableHead className="w-36">{t('prd.kind')}</TableHead>}
                {hidden.brand ? null : <TableHead className="w-32">{t('prd.brand')}</TableHead>}
                {hidden.category ? null : <TableHead className="w-48">{t('common.category')}</TableHead>}
                <TableHead className="w-32 text-right">{t('common.price')}</TableHead>
                {hidden.sale ? null : <TableHead className="w-32 text-right">{t('common.salePrice')}</TableHead>}
                <TableHead className="w-28 text-right">{t('prd.cost')}</TableHead>
                {hidden.status ? null : <TableHead className="w-28">{t('common.status')}</TableHead>}
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => {
                const st = stockState(p.stock_qty)
                return (
                  <TableRow key={p.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span
                          className="spa-num w-14 text-right font-medium"
                          style={{ color: st === 'negative' ? 'var(--spa-danger)' : 'var(--spa-fg)' }}
                        >
                          {p.stock_qty == null ? '—' : spaNumber(p.stock_qty, 2)}
                        </span>
                        <span className="text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
                          {p.base_unit}
                        </span>
                        {st === 'negative' ? (
                          <Badge variant="destructive">
                            <AlertTriangle className="size-3" aria-hidden /> {t('prd.stock.negative')}
                          </Badge>
                        ) : st === 'out' ? (
                          <Badge variant="outline">
                            <CircleSlash className="size-3" aria-hidden /> {t('prd.stock.out')}
                          </Badge>
                        ) : st === 'ok' ? (
                          <Badge variant="secondary">{t('prd.stock.ok')}</Badge>
                        ) : (
                          <Badge variant="outline" title={t('prd.stockUnknown')}>
                            <Minus className="size-3" aria-hidden /> {t('prd.stockUnknown')}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell style={{ color: 'var(--spa-fg)' }}>
                      <span className="flex items-center gap-2.5">
                        <SpaThumb url={p.cover_url} name={p.name} />
                        <span className="min-w-0">
                          <span className="block">{p.name}</span>
                          {(p.image_count ?? 0) > 1 ? (
                            <span className="block text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
                              {t('img.count', { n: p.image_count ?? 0 })}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="spa-num text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
                      {p.code}
                    </TableCell>
                    {hidden.kind ? null : <TableCell>{t(`prd.kind.${p.kind}` as 'prd.kind.ban')}</TableCell>}
                    {hidden.brand ? null : <TableCell>{p.brand_name ?? '—'}</TableCell>}
                    {hidden.category ? null : <TableCell>{p.category_name ?? '—'}</TableCell>}
                    <TableCell className="spa-num text-right">{spaMoney(p.price)}</TableCell>
                    {hidden.sale ? null : (
                      <TableCell className="spa-num text-right">{p.sale_price ? spaMoney(p.sale_price) : '—'}</TableCell>
                    )}
                    {/* Giá nhập không có trong danh sách: chỉ endpoint /products/:id/cost mới trả, mở trong form. */}
                    <TableCell className="spa-num text-right" title={t('prd.costHidden')}>
                      {MASK}
                    </TableCell>
                    {hidden.status ? null : (
                      <TableCell>
                        <Badge variant={p.status === 'active' ? 'secondary' : 'outline'}>
                          {p.status === 'active' ? t('common.active') : t('common.blocked')}
                        </Badge>
                      </TableCell>
                    )}
                    <TableCell>
                      <Button variant="ghost" size="icon" aria-label={t('prd.formEdit')} onClick={() => openForm(p)}>
                        <Pencil className="size-4" aria-hidden />
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <div className="border-t" style={{ borderColor: 'var(--spa-border-sub)' }}>
            <p className="px-3 pt-2 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
              {t('prd.costNote')}
            </p>
            <SpaHiddenColumnsNote notes={notes} />
            <p className="px-3 pb-2 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
              {t('common.page', { page: filters.page ?? 1, total: list.data?.total ?? rows.length })}
            </p>
          </div>
        </SpaTableFrame>
      )}

      <SpaProductForm open={formOpen} product={editing} onOpenChange={setFormOpen} />
    </SpaShell>
  )
}
