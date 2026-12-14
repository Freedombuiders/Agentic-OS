// Chọn KOL AI cho thương hiệu: lưới thẻ nhân vật thư viện Video Studio, chọn nhiều, đánh dấu một KOL chính.
import { Link } from 'react-router'
import { ArrowRight, Check, Star, User } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { marketingI18n } from '@/i18n/marketing'
import { castImageUrl, useCast } from '@/features/studio/cast/cast-api'

export function BrandKols({ value, main, onChange }: { value: string[]; main: string | null; onChange: (kolIds: string[], defaultKolId: string | null) => void }) {
  const t = marketingI18n.useT()
  const cast = useCast()
  const list = cast.data ?? []
  const toggle = (id: string) => {
    const on = value.includes(id)
    const next = on ? value.filter((x) => x !== id) : [...value, id]
    onChange(next, on && main === id ? (next[0] ?? null) : main ?? (on ? null : id))
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{t('wizard.kols.title')}</h3>
          <p className="text-xs text-muted-foreground">{t('wizard.kols.desc')}</p>
        </div>
        <Button type="button" variant="outline" size="sm" asChild><Link to="/studio?tab=characters">{t('wizard.kols.open')}<ArrowRight aria-hidden /></Link></Button>
      </div>
      {list.length ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
          {list.map((c) => {
            const on = value.includes(c.id)
            const isMain = main === c.id
            return (
              <div key={c.id} className={cn('group relative overflow-hidden rounded-xl border bg-card transition-colors', on ? 'border-primary ring-1 ring-primary' : 'hover:border-primary/50')}>
                <button type="button" aria-pressed={on} onClick={() => toggle(c.id)} className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <div className="relative aspect-[4/5] bg-muted">
                    {c.hasImage ? <img src={castImageUrl(c)} alt={c.name} loading="lazy" className="size-full object-cover object-[50%_20%]" /> : <User aria-hidden className="absolute inset-0 m-auto size-10 text-muted-foreground/40" />}
                    <span className={cn('absolute top-2 left-2 grid size-6 place-items-center rounded-full border text-white shadow-xs', on ? 'border-primary bg-primary' : 'border-white/70 bg-black/30')}>{on ? <Check className="size-3.5" /> : null}</span>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2.5 pt-6 pb-2 text-white">
                      <div className="truncate text-sm font-semibold">{c.name}</div>
                      <div className="truncate text-[11px] text-white/80">{c.role || ' '}</div>
                    </div>
                  </div>
                </button>
                {on ? (
                  <button type="button" onClick={() => onChange(value, c.id)} aria-pressed={isMain}
                    className={cn('flex w-full items-center justify-center gap-1 border-t py-1.5 text-xs', isMain ? 'bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:text-foreground')}>
                    <Star className={cn('size-3.5', isMain && 'fill-current')} />{isMain ? t('wizard.kols.main') : t('wizard.kols.setMain')}
                  </button>
                ) : null}
              </div>
            )
          })}
        </div>
      ) : (
        <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">{cast.isPending ? '…' : t('wizard.kols.empty')}</p>
      )}
    </div>
  )
}
