import { useMemo } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Product } from '@aios/shared'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useMarketingWorkspace } from '@/features/marketing/workspace/workspace-api'
import { productsI18n } from '@/i18n/products'
import { errMsg, productKeys, productsApi } from './products-api'

// Sản phẩm thuộc một brand (khoá `brand` trong frontmatter). Bot đọc qua MCP brand_products {brandId}.

/** mã brand → tên, từ hồ sơ Marketing. */
export function useBrandNames(): Map<string, string> {
  const ws = useMarketingWorkspace()
  return useMemo(() => new Map((ws.data?.workspace.catalog.brands ?? []).map((b) => [b.id, b.name])), [ws.data])
}

/** Lọc danh sách sản phẩm theo brand: '' = mọi brand, 'none' = chưa gắn brand. */
export function BrandFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = productsI18n.useT()
  const names = useBrandNames()
  return (
    <Select value={value || '__all'} onValueChange={(v) => onChange(v === '__all' ? '' : v)}>
      <SelectTrigger className="h-8 w-44 bg-card text-[13px]" aria-label={t('products.brand.filterAria')}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="__all">{t('products.brand.all')}</SelectItem>
        {[...names].map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
        <SelectItem value="none">{t('products.brand.none')}</SelectItem>
      </SelectContent>
    </Select>
  )
}

/** Chọn brand sở hữu sản phẩm (trong khung chi tiết). */
export function ProductBrandSelect({ product }: { product: Product }) {
  const t = productsI18n.useT()
  const qc = useQueryClient()
  const names = useBrandNames()
  const save = useMutation({
    mutationFn: (brandId: string | null) => productsApi.setBrand(product.slug, brandId),
    onSuccess: (p) => {
      qc.setQueryData(productKeys.one(p.slug), p)
      void qc.invalidateQueries({ queryKey: productKeys.list })
      toast.success(t('products.brand.saved'))
    },
    onError: (e) => toast.error(errMsg(e)),
  })
  return (
    <Select value={product.brandId ?? '__none'} disabled={save.isPending} onValueChange={(v) => save.mutate(v === '__none' ? null : v)}>
      <SelectTrigger size="sm" className="w-48" aria-label={t('products.brand.pickAria')}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="__none">{t('products.brand.none')}</SelectItem>
        {[...names].map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
        {product.brandId && !names.has(product.brandId) ? <SelectItem value={product.brandId}>{product.brandId}</SelectItem> : null}
      </SelectContent>
    </Select>
  )
}
