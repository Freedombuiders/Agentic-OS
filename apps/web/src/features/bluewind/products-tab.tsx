// Tab Products (Product Lock): lưới thẻ sản phẩm, nạp sản phẩm mẫu, mở sheet sửa.
import { useState } from 'react'
import { Download, ImageOff, Loader2, Package, Plus, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import type { BwProduct } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { bluewindI18n } from '@/i18n/bluewind'
import { PanelHead } from '../studio/flow/ui'
import { bwPhotoUrl, errText, useProducts, useSeedProducts } from './bluewind-api'
import { Chip, EmptyBox, ErrorLine, useMoney } from './bluewind-parts'
import { ProductDialog, StatusChip } from './product-dialog'

function coverOf(p: BwProduct): string | null {
  const all = p.colors.flatMap((c) => c.photos)
  const hit = all.find((x) => x.role === 'hero') ?? all[0]
  return hit ? bwPhotoUrl(p.id, hit.file) : null
}

export function ProductsTab() {
  const t = bluewindI18n.useT()
  const list = useProducts()
  const seed = useSeedProducts()
  const [target, setTarget] = useState<string | null>(null)
  const products = list.data ?? []

  const runSeed = () =>
    seed.mutate(undefined, {
      onSuccess: (r) => toast.success(r.created.length ? t('products.seeded', { created: r.created.length, skipped: r.skipped.length }) : t('products.seedNone')),
      onError: (e) => toast.error(errText(e)),
    })

  const seedBtn = (
    <Button variant="outline" onClick={runSeed} disabled={seed.isPending}>
      {seed.isPending ? <Loader2 className="animate-spin" /> : <Download />}{t('products.seed')}
    </Button>
  )

  return (
    <div className="space-y-4">
      <PanelHead icon={<Package />} title={t('tab.products')} desc={t('products.desc')}
        right={<div className="flex flex-wrap gap-2">{seedBtn}<Button onClick={() => setTarget('new')}><Plus />{t('products.new')}</Button></div>} />

      {list.isError ? <ErrorLine title={t('products.loadFailed')} error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.isLoading ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-64 rounded-[14px]" />)}
        </div>
      ) : null}
      {list.data && products.length === 0 ? (
        <EmptyBox icon={<Package />} title={t('products.emptyTitle')} desc={t('products.emptyDesc')}>
          {seedBtn}
          <Button onClick={() => setTarget('new')}><Plus />{t('products.new')}</Button>
        </EmptyBox>
      ) : null}
      {products.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
          {products.map((p) => <ProductCard key={p.id} p={p} onOpen={() => setTarget(p.id)} />)}
        </div>
      ) : null}

      <ProductDialog target={target} onTarget={setTarget} onClose={() => setTarget(null)} />
    </div>
  )
}

function ProductCard({ p, onOpen }: { p: BwProduct; onOpen: () => void }) {
  const t = bluewindI18n.useT()
  const money = useMoney()
  const cover = coverOf(p)
  const photoCount = p.colors.reduce((n, c) => n + c.photos.length, 0)
  const openConflicts = p.conflicts.filter((c) => !c.resolved).length
  return (
    <button type="button" onClick={onOpen}
      className="flex flex-col overflow-hidden rounded-[14px] border bg-card text-left shadow-xs transition-colors hover:border-primary focus-visible:border-primary focus-visible:outline-none">
      <div className="relative aspect-[4/3] bg-muted">
        {cover
          ? <img src={cover} alt={p.name} loading="lazy" className="size-full object-cover" />
          : <div className="flex size-full flex-col items-center justify-center gap-1 text-muted-foreground"><ImageOff className="size-8" /><span className="text-xs">{t('products.noPhoto')}</span></div>}
        <div className="absolute top-2 left-2"><StatusChip status={p.status} /></div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold">{p.name}</h3>
          <p className="text-xs text-muted-foreground">
            {money(p.priceVnd)}{p.sizeRange ? ` · ${t('products.size', { size: p.sizeRange })}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Chip>{t('products.colors', { count: p.colors.length })}</Chip>
          <Chip tone={photoCount === 0 ? 'warn' : 'muted'}>{t('products.photos', { count: photoCount })}</Chip>
          {openConflicts > 0 ? <Chip tone="warn"><TriangleAlert className="size-3" />{t('products.conflicts', { count: openConflicts })}</Chip> : null}
        </div>
      </div>
    </button>
  )
}
