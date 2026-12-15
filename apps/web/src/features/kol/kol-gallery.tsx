import { useState } from 'react'
import type { CastCharacter } from '@aios/shared'
import { Cake, ChevronLeft, ChevronRight, ImageOff, Tag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useLocale } from '@/lib/i18n'
import { packImageUrl } from '../studio/cast/cast-api'
import { kolImageUrl } from './kol-api'

export function KolFacts({ kol }: { kol: CastCharacter }) {
  const vi = useLocale() === 'vi'
  // Only use explicit descriptions in the opening sentence of the look field.
  const intro = kol.look.split(/[.,;]/)[0] ?? ''
  const age = intro.match(/~?\d{1,3}(?=\s*tuổi|[- ]years?[- ]old)|(?:early|mid|late)[- ]\d0s\b/i)?.[0]
  const ageLabel = vi ? age?.replace(/^(early|mid|late)[- ](\d0)s$/i, (_, part: string, decade: string) => {
    const period = part.toLowerCase()
    return `${period === 'early' ? 'Đầu' : period === 'mid' ? 'Giữa' : 'Cuối'} tuổi ${decade}`
  }) : age
  const country = /người Việt|\bVietnamese\b/i.test(intro) ? (vi ? '🇻🇳 Việt Nam' : '🇻🇳 Vietnam')
    : /người Mỹ|\bAmerican\b/i.test(intro) ? (vi ? '🇺🇸 Mỹ' : '🇺🇸 USA') : null
  const roles = kol.role.split(/\s+[·—]\s+/).filter(Boolean)
  const chip = 'inline-flex max-w-full items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs font-medium shadow-xs wrap-anywhere sm:text-[13px]'
  return <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm font-semibold">
    {!!roles.length && <div className="min-w-0 space-y-1">
      <dt>{vi ? 'Vai trò' : 'Role'}</dt>
      <dd className="flex flex-wrap gap-2">{roles.map((role, i) =>
        <span key={i} className={chip}><Tag className="size-3.5 shrink-0 text-muted-foreground" />{role}</span>)}</dd>
    </div>}
    {age && <div className="space-y-1">
      <dt>{vi ? 'Tuổi' : 'Age'}</dt>
      <dd className={chip}><Cake className="size-3.5 text-amber-600" />{ageLabel}</dd>
    </div>}
    {country && <div className="space-y-1">
      <dt>{vi ? 'Quốc gia' : 'Country'}</dt>
      <dd className={chip}>{country}</dd>
    </div>}
  </dl>
}

export function KolGallery({ kol }: { kol: CastCharacter }) {
  const vi = useLocale() === 'vi'
  const [selected, setSelected] = useState<string>()
  const photos = kol.images
    .filter(img => img.path && (img.status === 'approved' || img.status === 'draft'))
    .map(img => ({ id: img.id, src: packImageUrl(kol, img) }))
  if (!photos.length && kol.hasImage) photos.push({ id: kol.id, src: kolImageUrl(kol.id) })
  if (!photos.length) return <p className="rounded-xl bg-muted py-10 text-center text-sm text-muted-foreground">
    {vi ? 'Chưa có ảnh. Mở Studio để tạo ảnh đầu tiên.' : 'No photos yet. Open Studio to create the first one.'}
  </p>

  const index = photos.findIndex(photo => photo.id === selected)
  const current = photos[index]
  const move = (step: number) => setSelected(photos[(index + step + photos.length) % photos.length]?.id)
  const label = (i: number) => `${kol.name} · ${i + 1} / ${photos.length}`
  return <Dialog open={!!current} onOpenChange={open => !open && setSelected(undefined)}>
    <div className="grid grid-cols-2 gap-2 @sm:grid-cols-3 @2xl:grid-cols-4 @2xl:gap-4 @4xl:grid-cols-6">
      {photos.map((photo, i) => <button key={photo.id} type="button" onClick={() => setSelected(photo.id)}
        className="group relative aspect-square overflow-hidden rounded-xl bg-muted focus-visible:ring-2 focus-visible:ring-primary">
        <ImageOff aria-hidden className="absolute inset-0 m-auto size-5 text-muted-foreground" />
        <img loading="lazy" src={photo.src} alt={label(i)} onError={e => { e.currentTarget.hidden = true }}
          className="relative size-full bg-muted object-cover object-top transition-transform motion-safe:group-hover:scale-105" />
      </button>)}
    </div>
    {current && <DialogContent aria-describedby={undefined} className="sm:max-w-3xl" onKeyDown={e => {
      if (e.key === 'ArrowLeft') move(-1)
      if (e.key === 'ArrowRight') move(1)
    }}>
      <DialogTitle className="pr-8">{label(index)}</DialogTitle>
      <img className="mx-auto max-h-[70dvh] object-contain" src={current.src} alt={kol.name} />
      {photos.length > 1 && <div className="flex justify-center gap-3">
        <Button variant="outline" size="icon" aria-label={vi ? 'Ảnh trước' : 'Previous photo'} onClick={() => move(-1)}><ChevronLeft /></Button>
        <Button variant="outline" size="icon" aria-label={vi ? 'Ảnh sau' : 'Next photo'} onClick={() => move(1)}><ChevronRight /></Button>
      </div>}
    </DialogContent>}
  </Dialog>
}
