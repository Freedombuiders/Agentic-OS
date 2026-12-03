import { X } from 'lucide-react'
import { careI18n } from '@/i18n/care'

export interface ReplyTarget { id: number; name: string; text: string }

/** Thanh xem trước tin đang trả lời, nằm trên ô nhập. */
export function ReplyBar({ target, onClear }: { target: ReplyTarget; onClear: () => void }) {
  const t = careI18n.useT()
  return (
    <div className="flex items-center gap-2 border-b bg-muted/40 px-3 py-2">
      <div className="min-w-0 flex-1 border-l-[3px] border-zalo pl-2 text-[13px]">
        <div className="truncate">{t('reply.toPrefix')} <b>{target.name}</b></div>
        <div className="truncate text-muted-foreground">{target.text}</div>
      </div>
      <button type="button" aria-label={t('reply.cancelAria')} onClick={onClear} className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
        <X className="size-4" />
      </button>
    </div>
  )
}
