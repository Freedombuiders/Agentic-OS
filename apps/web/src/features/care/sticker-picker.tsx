import { useEffect, useState } from 'react'
import { LoaderCircle, Search, Sticker } from 'lucide-react'
import type { CareStickerItem } from '@aios/shared'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { careI18n } from '@/i18n/care'
import { useStickers } from './care-api'

const KEYWORDS = [
  { query: 'hi', labelKey: 'sticker.kw.hi' as const },
  { query: 'cảm ơn', labelKey: 'sticker.kw.thanks' as const },
  { query: 'ok', labelKey: 'sticker.kw.ok' as const },
  { query: 'yêu', labelKey: 'sticker.kw.love' as const },
  { query: 'haha', labelKey: 'sticker.kw.haha' as const },
] as const

/** Bảng sticker: tìm (debounce 300ms), chip từ khoá, bấm là gửi ngay. */
export function StickerPicker({ disabled, onPick }: { disabled?: boolean; onPick: (s: CareStickerItem) => void }) {
  const t = careI18n.useT()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [chip, setChip] = useState<string | null>(null)
  const [debounced, setDebounced] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(q.trim()), 300)
    return () => clearTimeout(timer)
  }, [q])
  const stickers = useStickers(debounced || chip || 'hi', open)
  const list = (stickers.data ?? []).filter((s) => s.url)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={t('sticker.sendAria')}
          title={t('sticker.title')}
          className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-zalo disabled:pointer-events-none disabled:opacity-40"
        >
          <Sticker className="size-[18px]" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-80 p-2">
        <div className="relative">
          <Search className="absolute top-2.5 left-2 size-4 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setChip(null) }}
            placeholder={t('sticker.searchPlaceholder')}
            className="h-9 w-full rounded-md border bg-transparent pr-2 pl-8 text-sm outline-none focus-visible:border-zalo"
          />
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {KEYWORDS.map((k) => (
            <button
              key={k.query}
              type="button"
              onClick={() => { setQ(''); setChip(k.query) }}
              className={cn('rounded-full border px-2 py-0.5 text-xs hover:bg-muted', !debounced && chip === k.query && 'border-zalo text-zalo')}
            >
              {t(k.labelKey)}
            </button>
          ))}
        </div>
        <div className="mt-2 grid h-56 grid-cols-4 content-start gap-1 overflow-y-auto">
          {stickers.isFetching && list.length === 0 ? (
            <div className="col-span-4 flex justify-center py-8"><LoaderCircle className="size-5 animate-spin text-muted-foreground" /></div>
          ) : list.length === 0 ? (
            <div className="col-span-4 py-8 text-center text-sm text-muted-foreground">{stickers.isError ? t('sticker.loadError') : t('sticker.empty')}</div>
          ) : (
            list.map((s) => (
              <button
                key={`${s.cateId}-${s.id}`}
                type="button"
                onClick={() => { setOpen(false); onPick(s) }}
                className="flex aspect-square items-center justify-center rounded-md p-1 hover:bg-muted"
              >
                <img src={s.url ?? ''} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain" />
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
