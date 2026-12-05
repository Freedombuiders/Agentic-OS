import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight, Building2, Images, Pencil, Radio, Trash2, Users } from 'lucide-react'
import type { MarketingBrand, MarketingPersona } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { marketingI18n } from '@/i18n/marketing'
import { assetUrl } from './workspace-api'

const STATUS_KEY = { draft: 'wizard.status.draft', active: 'wizard.status.active', paused: 'wizard.status.paused' } as const
const KIND_KEY = { personal: 'wizard.kind.personal', company: 'wizard.kind.company', product: 'wizard.kind.product' } as const

export function BrandCard({ brand, personas, onDelete, deleting }: { brand: MarketingBrand; personas: MarketingPersona[]; onDelete: () => void; deleting: boolean }) {
  const t = marketingI18n.useT()
  const presenter = personas.find((p) => p.id === brand.defaultPersonaId)
    ?? personas.find((p) => brand.personaIds.includes(p.id) && p.portrait)
  const image = brand.logo ?? presenter?.portrait
  const src = image && /\.(png|jpe?g|webp)$/i.test(image.path) ? assetUrl(image) : null
  const [failedImage, setFailedImage] = useState<string | null>(null)
  const href = `/brands?tab=brands&brand=${encodeURIComponent(brand.id)}`

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-[14px] border bg-card text-card-foreground shadow-xs transition-colors duration-200 hover:border-primary/50">
      <Link to={href}
        aria-label={t('setup.brandCard.openAria', { name: brand.name })}
        className="flex min-w-0 flex-1 cursor-pointer flex-col transition-colors duration-200 hover:bg-accent/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
        <div className="relative flex aspect-[3/2] items-center justify-center overflow-hidden border-b bg-muted">
          {src && failedImage !== src
            ? <img src={src} alt={brand.name} loading="lazy" onError={() => setFailedImage(src)}
                className={brand.logo ? 'size-full object-contain p-8' : 'size-full object-cover object-[50%_18%]'} />
            : <Building2 aria-hidden className="size-14 text-muted-foreground/50" />}
          <Badge variant="secondary" className="absolute top-3 right-3 border bg-background/95 text-foreground shadow-xs">{t(STATUS_KEY[brand.status])}</Badge>
        </div>
        <div className="flex flex-1 flex-col gap-4 p-4">
          <div className="min-w-0 space-y-1.5">
            <p className="text-xs text-muted-foreground">{t(KIND_KEY[brand.kind])}</p>
            <div className="flex items-start justify-between gap-3">
              <h2 className="break-words text-lg leading-snug font-semibold">{brand.name}</h2>
              <ArrowUpRight aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
            </div>
            <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">{brand.positioning || t('setup.brandCard.noPositioning')}</p>
          </div>
          <div className="mt-auto space-y-3">
            {brand.colors.length > 0 && <div className="flex flex-wrap gap-1.5" aria-label={t('wizard.brandColors')}>
              {brand.colors.map((color, index) => <span key={`${color}-${index}`} className="size-4 rounded-full border border-foreground/15" style={{ backgroundColor: color }} title={color} />)}
            </div>}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><Radio aria-hidden className="size-3.5" />{t(brand.channelIds.length === 1 ? 'setup.brandCard.channel' : 'setup.brandCard.channels', { n: brand.channelIds.length })}</span>
              <span className="inline-flex items-center gap-1.5"><Images aria-hidden className="size-3.5" />{t('setup.brandCard.assets', { n: brand.library.photos.length + brand.library.broll.length + brand.library.folders.length })}</span>
              <span className="inline-flex items-center gap-1.5"><Users aria-hidden className="size-3.5" />{t(brand.personaIds.length === 1 ? 'setup.brandCard.persona' : 'setup.brandCard.personas', { n: brand.personaIds.length })}</span>
            </div>
          </div>
        </div>
      </Link>
      <div className="flex items-center gap-2 border-t px-4 py-3">
        <Button variant="outline" size="sm" className="flex-1" asChild>
          <Link to={href} aria-label={t('setup.brandCard.editAria', { name: brand.name })}><Pencil aria-hidden />{t('setup.brandCard.edit')}</Link>
        </Button>
        <Button type="button" variant="destructive" size="sm" className="flex-1" disabled={deleting} onClick={onDelete} aria-label={t('setup.brandCard.deleteAria', { name: brand.name })}>
          <Trash2 aria-hidden />{t('common.delete')}
        </Button>
      </div>
    </article>
  )
}
