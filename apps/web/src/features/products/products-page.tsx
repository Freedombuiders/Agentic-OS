import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Bot, BookOpen, FolderOpen, Plus, Search, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { BRAIN_PATHS, PRODUCT_BOT_STATUSES, PRODUCT_STATUSES, type ProductStatus, type ProductSummary } from '@aios/shared'
import { Page, PageTitle } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { productsI18n } from '@/i18n/products'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { CreateProductDialog } from './create-product-dialog'
import { KnowledgeDialog } from './knowledge-dialog'
import { ProductSheet } from './product-sheet'
import { ProductCover } from './product-cover'
import { discountPct, errMsg, fmtPrice, productsApi, useProducts } from './products-api'
import { BrandFilter, useBrandNames } from './product-brand'
import { StatusBadge, statusLabel } from './status-badge'

function ProductCard({ p, onOpen, brandName }: { p: ProductSummary; onOpen: () => void; brandName: string | null }) {
  const locale = useLocale()
  const t = productsI18n.useT()
  const inBot = PRODUCT_BOT_STATUSES.includes(p.trangThai)
  const pct = discountPct(p.gia, p.giaGoc)
  return (
    <Card role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter') onOpen() }}
      className="group h-full min-w-0 cursor-pointer gap-0 overflow-hidden rounded-[14px] py-0 shadow-xs transition-shadow hover:shadow-sm">
      <ProductCover slug={p.slug} loai={p.loai} anh={p.anh} ten={p.ten} showAction>
        <div className="absolute top-2 left-2 rounded-md bg-background/80 backdrop-blur-sm"><StatusBadge status={p.trangThai} /></div>
        <Badge variant="outline" className="absolute top-2 right-2 border-transparent bg-background/85 backdrop-blur-sm">{p.nhanLoai}</Badge>
      </ProductCover>
      <CardContent className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 font-semibold leading-snug">{p.ten}</h3>
          {p.warnings.length ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="flex shrink-0 items-center gap-0.5 text-warn-foreground"><TriangleAlert className="size-4" />{p.warnings.length}</span>
              </TooltipTrigger>
              <TooltipContent>{p.warnings.join(' · ')}</TooltipContent>
            </Tooltip>
          ) : null}
        </div>
        {p.gia !== null ? (
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-lg font-semibold text-foreground">{fmtPrice(p.gia, p.tienTe, locale)}{p.donVi ? `/${p.donVi}` : ''}</span>
            {p.giaGoc !== null && p.giaGoc > p.gia ? <span className="text-sm text-muted-foreground line-through">{fmtPrice(p.giaGoc, p.tienTe, locale)}</span> : null}
            {pct > 0 ? <Badge className="h-4 px-1.5 text-[11px]">-{pct}%</Badge> : null}
          </p>
        ) : null}
        <p className="flex flex-wrap items-center gap-1 text-xs">
          {brandName ? <Badge variant="secondary">{brandName}</Badge> : <Badge variant="outline" className="border-warn-border bg-warn text-warn-foreground">{t('products.brand.none')}</Badge>}
          {p.cuaHang.map((sh) => <Badge key={sh.ten} variant="outline" className="font-normal">{sh.ten}</Badge>)}
        </p>
        {p.moTaNgan ? <p className="line-clamp-2 text-sm text-muted-foreground">{p.moTaNgan}</p> : null}
        {p.doiTuong ? <p className="line-clamp-1 text-xs text-muted-foreground">{t('products.card.for', { audience: p.doiTuong })}</p> : null}
        <div className="mt-auto flex flex-wrap items-center gap-1 pt-1">
          {p.tags.map((tag) => <Badge key={tag} variant="outline" className="font-normal">{tag}</Badge>)}
          {inBot ? <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground"><Bot className="size-3.5" /> {t('products.card.usedByBots')}</span> : null}
        </div>
      </CardContent>
    </Card>
  )
}

export function ProductsPage() {
  const locale = useLocale()
  const t = productsI18n.useT()
  const q = useProducts()
  const [loai, setLoai] = useState('all')
  const [status, setStatus] = useState<'all' | ProductStatus>('all')
  const [search, setSearch] = useState('')
  const [params, setParams] = useSearchParams()
  const brand = params.get('brand') ?? ''
  const setBrand = (v: string) => setParams((prev) => { const n = new URLSearchParams(prev); if (v) n.set('brand', v); else n.delete('brand'); return n }, { replace: true })
  const brandNames = useBrandNames()
  const [createOpen, setCreateOpen] = useState(false)
  const [knowledgeOpen, setKnowledgeOpen] = useState(false)
  const [slug, setSlug] = useState<string | null>(null)
  const [tab, setTab] = useState('overview')

  const products = useMemo(() => q.data?.products ?? [], [q.data])
  const templates = useMemo(() => q.data?.templates ?? [], [q.data])

  const types = useMemo(() => {
    const m = new Map<string, { nhanLoai: string; count: number }>()
    for (const tpl of templates) m.set(tpl.loai, { nhanLoai: tpl.nhanLoai, count: 0 })
    for (const p of products) {
      const cur = m.get(p.loai)
      m.set(p.loai, { nhanLoai: cur?.nhanLoai ?? p.nhanLoai, count: (cur?.count ?? 0) + 1 })
    }
    return [...m.entries()]
  }, [products, templates])

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase()
    return products.filter((p) => {
      if (brand === 'none' ? p.brandId : brand && p.brandId !== brand) return false
      if (loai !== 'all' && p.loai !== loai) return false
      if (status !== 'all' && p.trangThai !== status) return false
      if (!s) return true
      return [p.ten, p.moTaNgan ?? '', ...p.tags].some((x) => x.toLowerCase().includes(s))
    })
  }, [products, loai, status, search, brand])

  const openFolder = async () => {
    try { await productsApi.open() } catch (e) { toast.error(errMsg(e)) }
  }
  const show = (s: string, nextTab = 'overview') => { setSlug(s); setTab(nextTab) }

  const tiles = [
    { label: t('products.tile.products'), value: products.length, tone: '' },
    { label: t('products.tile.onSale'), value: products.filter((p) => p.trangThai === 'dang-ban').length, tone: 'text-ok-foreground' },
    { label: t('products.tile.usedByBots'), value: products.filter((p) => PRODUCT_BOT_STATUSES.includes(p.trangThai)).length, tone: '' },
    { label: t('products.tile.needAttention'), value: products.filter((p) => p.warnings.length > 0).length + (q.data?.errors.length ?? 0), tone: 'text-warn-foreground' },
  ]
  const seg = (on: boolean) => cn('h-7 rounded-[6px] px-2.5 text-[12.5px] font-medium text-muted-foreground', on && 'bg-card text-foreground shadow-xs')

  return (
    <>
      <Page>
        <PageTitle title={t('products.title')}
          description={t('products.description')}
          actions={
            <>
              <Button size="sm" variant="outline" className="h-8" onClick={() => setKnowledgeOpen(true)}><BookOpen /> {t('products.btnKnowledge')}</Button>
              <Button size="sm" variant="outline" className="h-8" title={q.data?.dir} onClick={() => void openFolder()}><FolderOpen /> {t('products.btnOpenFolder')}</Button>
              <Button size="sm" className="h-8" onClick={() => setCreateOpen(true)}><Plus /> {t('products.btnAdd')}</Button>
            </>
          } />
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {tiles.map((tile) => (
            <div key={tile.label} className="flex items-baseline justify-between gap-2 rounded-[12px] border bg-card px-3.5 py-2.5 shadow-xs">
              <span className="text-[12.5px] text-muted-foreground">{tile.label}</span>
              <b className={cn('text-xl leading-none font-semibold tabular-nums', tile.tone)}>{q.isLoading ? '–' : tile.value}</b>
            </div>
          ))}
        </div>

        {q.data?.errors.length ? (
          <div className="rounded-[12px] border border-destructive/40 bg-destructive/10 p-3 text-sm">
            <p className="font-medium">{t('products.readError', { slugs: q.data.errors.map((e) => e.slug).join(', ') })}</p>
            <ul className="mt-1 list-disc pl-5 text-muted-foreground">
              {q.data.errors.map((e) => <li key={e.slug}><span className="font-medium text-foreground">{e.slug}</span>: {e.error}</li>)}
            </ul>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-0.5 rounded-[9px] border bg-muted p-[2px]">
            <button type="button" onClick={() => setLoai('all')} className={seg(loai === 'all')}>{t('products.filterAll', { count: products.length })}</button>
            {types.map(([k, v]) => (
              <button key={k} type="button" onClick={() => setLoai(k)} className={seg(loai === k)}>{v.nhanLoai} ({v.count})</button>
            ))}
          </div>
          <BrandFilter value={brand} onChange={setBrand} />
          <Select value={status} onValueChange={(v) => setStatus(v as 'all' | ProductStatus)}>
            <SelectTrigger className="h-8 w-40 bg-card text-[13px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('products.allStatuses')}</SelectItem>
              {PRODUCT_STATUSES.map((s) => <SelectItem key={s} value={s}>{statusLabel(s, locale)}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="relative min-w-48 flex-1">
            <Search className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input className="h-8 bg-card pl-8 text-[13px]" placeholder={t('products.searchPlaceholder')} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        {q.isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-80" />)}
          </div>
        ) : q.isError ? (
          <p className="text-sm text-destructive">{errMsg(q.error)}</p>
        ) : products.length === 0 ? (
          <div className="grid justify-items-center gap-3 rounded-[14px] border border-dashed bg-card p-8 text-center">
            <p className="font-medium">{t('products.emptyTitle')}</p>
            <p className="max-w-lg text-sm text-muted-foreground">
              {t('products.emptyDescPrefix')}
              <code className="rounded bg-muted px-1">{BRAIN_PATHS.products}/&lt;name&gt;/</code>
              {t('products.emptyDescMid')}
              <code className="rounded bg-muted px-1">index.md</code>
              {t('products.emptyDescSuffix')}
            </p>
            <Button onClick={() => setCreateOpen(true)}><Plus /> {t('products.emptyAddBtn')}</Button>
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('products.noMatch')}</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {filtered.map((p) => <ProductCard key={p.slug} p={p} onOpen={() => show(p.slug)} brandName={p.brandId ? brandNames.get(p.brandId) ?? p.brandId : null} />)}
          </div>
        )}
      </Page>

      <ProductSheet slug={slug} tab={tab} onTabChange={setTab} onClose={() => setSlug(null)} />
      <CreateProductDialog open={createOpen} onOpenChange={setCreateOpen} templates={templates} onCreated={(s) => show(s, 'edit')} />
      <KnowledgeDialog open={knowledgeOpen} onOpenChange={setKnowledgeOpen} />
    </>
  )
}
