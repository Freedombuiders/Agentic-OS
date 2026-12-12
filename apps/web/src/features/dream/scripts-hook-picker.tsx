import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { dreamI18n } from '@/i18n/dream'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { fmtViews, studioApi, thumbSrc } from './dream-api'

/** Chọn nhiều mẫu hook trong kho để sinh hook mới. */
export function HookPickerDialog({ open, onOpenChange, busy, onConfirm }: {
  open: boolean
  onOpenChange: (o: boolean) => void
  busy: boolean
  onConfirm: (ids: number[]) => void
}) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<number[]>([])
  const hooks = useQuery({ queryKey: ['dream', 'hooks', q], queryFn: () => studioApi.hooks(q), enabled: open })
  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 12 ? p : [...p, id]))
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t('scripts.hookPicker.title')}</DialogTitle>
          <DialogDescription>{t('scripts.hookPicker.desc')}</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="text-muted-foreground absolute top-2.5 left-2.5 size-4" aria-hidden />
          <Input className="pl-8" placeholder={t('scripts.hookPicker.searchPlaceholder')} aria-label={t('scripts.hookPicker.searchAria')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="grid max-h-[50vh] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
          {hooks.isLoading && <p className="text-muted-foreground text-sm">{t('common.loading')}</p>}
          {hooks.data?.length === 0 && <p className="text-muted-foreground text-sm">{t('scripts.hookPicker.empty')}</p>}
          {hooks.data?.map((h) => {
            const on = picked.includes(h.id)
            return (
              <button key={h.id} type="button" onClick={() => toggle(h.id)} aria-pressed={on}
                className={cn('flex gap-2 rounded-lg border p-2 text-left text-sm transition', on ? 'border-primary bg-tint text-tint-foreground ring-primary/40 ring-2' : 'hover:bg-muted/50')}>
                {h.thumbnail && <img src={thumbSrc(h.thumbnail)} alt="" className="h-16 w-10 shrink-0 rounded object-cover" />}
                <span className="min-w-0 flex-1">
                  <span className="text-muted-foreground block text-xs">{h.category}{h.sourceHandle ? ` · ${h.sourceHandle}` : ''}{h.sourceViews !== null ? ` · ${t('common.views', { views: fmtViews(h.sourceViews, locale) })}` : ''}</span>
                  <span className="line-clamp-3">{h.example || h.formula}</span>
                </span>
                {on && <Check className="text-primary size-4 shrink-0" aria-hidden />}
              </button>
            )
          })}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('common.close')}</Button>
          <Button disabled={busy || picked.length === 0} onClick={() => onConfirm(picked)}>
            {busy ? t('scripts.hookPicker.generating') : t('scripts.hookPicker.generateCount', { count: picked.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
