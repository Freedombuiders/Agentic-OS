import { useEffect, useState } from 'react'
import { LoaderCircle, Search, Sticker } from 'lucide-react'
import type { CareStickerItem } from '@aios/shared'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { useStickers } from './care-api'

const KEYWORDS = ['hi', 'cảm ơn', 'ok', 'yêu', 'haha']

/** Bảng sticker: tìm (debounce 300ms), chip từ khoá, bấm là gửi ngay. */
export function StickerPicker({ disabled, onPick }: { disabled?: boolean; onPick: (s: CareStickerItem) => void }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 300)
    return () => clearTimeout(t)
  }, [q])
  const stickers = useStickers(debounced || 'hi', open)
  const list = (stickers.data ?? []).filter((s) => s.url)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label="Gửi sticker"
          title="Sticker"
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
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm sticker…"
            className="h-9 w-full rounded-md border bg-transparent pr-2 pl-8 text-sm outline-none focus-visible:border-zalo"
          />
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {KEYWORDS.map((k) => (
            <button key={k} type="button" onClick={() => setQ(k)} className={cn('rounded-full border px-2 py-0.5 text-xs hover:bg-muted', debounced === k && 'border-zalo text-zalo')}>
              {k}
            </button>
          ))}
        </div>
        <div className="mt-2 grid h-56 grid-cols-4 content-start gap-1 overflow-y-auto">
          {stickers.isFetching && list.length === 0 ? (
            <div className="col-span-4 flex justify-center py-8"><LoaderCircle className="size-5 animate-spin text-muted-foreground" /></div>
          ) : list.length === 0 ? (
            <div className="col-span-4 py-8 text-center text-sm text-muted-foreground">{stickers.isError ? 'Không tải được sticker.' : 'Không có sticker phù hợp.'}</div>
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
