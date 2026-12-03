import type { CareMember } from '@aios/shared'
import { cn } from '@/lib/utils'
import { careI18n } from '@/i18n/care'
import { ZaloAvatar } from './zalo-avatar'

/** Danh sách gợi ý @ ngay trên ô nhập. Dòng đầu là @All (uid '-1'). */
export function MentionList({ items, active, onPick, onHover }: { items: CareMember[]; active: number; onPick: (m: CareMember) => void; onHover: (i: number) => void }) {
  const t = careI18n.useT()
  if (items.length === 0) return null
  return (
    <div role="listbox" className="absolute bottom-full left-3 z-20 mb-1 max-h-60 w-72 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
      {items.map((m, i) => (
        <button
          key={m.uid}
          type="button"
          role="option"
          aria-selected={i === active}
          // mousedown để không làm ô nhập mất focus trước khi chọn
          onMouseDown={(e) => { e.preventDefault(); onPick(m) }}
          onMouseEnter={() => onHover(i)}
          className={cn('flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm', i === active && 'bg-zalo-soft')}
        >
          {m.uid === '-1' ? <span className="flex size-7 items-center justify-center rounded-full bg-zalo text-[11px] font-bold text-white">@</span> : <ZaloAvatar src={m.avatar} name={m.name} size={28} />}
          <span className="min-w-0 truncate">{m.uid === '-1' ? <><b>@All</b> <span className="text-muted-foreground">{t('mention.allMembers')}</span></> : m.name}</span>
        </button>
      ))}
    </div>
  )
}
