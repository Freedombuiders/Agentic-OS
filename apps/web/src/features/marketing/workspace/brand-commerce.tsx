import { Link } from 'react-router'
import { ArrowRight } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useNiches } from '@/features/dream/niches'
import { fmtPrice, useProducts } from '@/features/products/products-api'
import { marketingI18n } from '@/i18n/marketing'

/** Bước Định vị: ngách nghiên cứu brand theo dõi (docs/NICHES.md). */
export function BrandNiches({ brandId, value, onChange }: { brandId: string; value: string[]; onChange: (v: string[]) => void }) {
  const t = marketingI18n.useT()
  const niches = useNiches()
  const list = niches.data ?? []
  return <fieldset className="space-y-2 border-t py-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <legend className="text-sm font-semibold">{t('niches.title')}</legend>
      <Button type="button" size="sm" variant="ghost" asChild><Link to="/content/dream100?tab=channels">{t('niches.open')}<ArrowRight aria-hidden /></Link></Button>
    </div>
    <p className="text-xs leading-relaxed text-muted-foreground">{t('niches.hint')}</p>
    {list.length === 0 ? <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">{t('niches.empty')}</p>
      : <div className="grid gap-2 sm:grid-cols-2">{list.map((n) => {
        const others = n.brands.filter((b) => b.id !== brandId).map((b) => b.name)
        return <label key={n.id} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border p-3">
          <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={value.includes(n.id)} onChange={(e) => onChange(e.target.checked ? [...value, n.id] : value.filter((x) => x !== n.id))} />
          <span className="min-w-0 text-sm"><span className="block font-medium">{n.name}</span>
            <span className="block text-xs text-muted-foreground">{t('niches.stats', { channels: n.channelCount, videos: n.videoCount })}{others.length ? ` · ${t('niches.shared', { brands: others.join(', ') })}` : ''}</span></span>
        </label>
      })}</div>}
  </fieldset>
}

/** Bước Tài sản: sản phẩm gắn với brand (Kho sản phẩm, khoá `brand`). */
export function BrandProducts({ brandId, saved }: { brandId: string; saved: boolean }) {
  const t = marketingI18n.useT()
  const q = useProducts()
  const mine = (q.data?.products ?? []).filter((p) => p.brandId === brandId)
  return <section className="space-y-2 rounded-lg border p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold">{t('prod.title', { count: mine.length })}</h3>
      <Button type="button" size="sm" variant="outline" asChild><Link to={saved ? `/products?brand=${encodeURIComponent(brandId)}` : '/products'}>{t('prod.open')}<ArrowRight aria-hidden /></Link></Button>
    </div>
    <p className="text-xs leading-relaxed text-muted-foreground">{t('prod.hint')}</p>
    {!saved ? <p className="text-xs text-muted-foreground">{t('prod.saveFirst')}</p>
      : mine.length === 0 ? <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">{t('prod.empty')}</p>
      : <ul className="divide-y rounded-md border text-sm">{mine.map((p) => <li key={p.slug} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-2.5">
        <span className="font-medium">{p.ten}</span>
        {p.gia !== null ? <span className="text-xs text-muted-foreground">{fmtPrice(p.gia, p.tienTe)}</span> : null}
        {p.cuaHang.map((s) => <Badge key={s.ten} variant="outline" className="font-normal">{s.ten}</Badge>)}
      </li>)}</ul>}
  </section>
}
