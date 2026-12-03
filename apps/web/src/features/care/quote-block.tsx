import type { CareMessage } from '@aios/shared'
import { cn } from '@/lib/utils'
import { careI18n } from '@/i18n/care'

/** Khối trích dẫn trong bong bóng: viền trái, tên đậm, tối đa 2 dòng. Bấm để nhảy tới tin gốc. */
export function QuoteBlock({ quote, onJump }: { quote: NonNullable<CareMessage['quote']>; onJump?: (id: number) => void }) {
  const t = careI18n.useT()
  const id = quote.messageId
  return (
    <button
      type="button"
      disabled={id == null}
      onClick={() => id != null && onJump?.(id)}
      className={cn(
        'mb-1.5 block w-full rounded-md border-l-[3px] border-zalo bg-black/5 px-2 py-1 text-left text-[13px] dark:bg-white/10',
        id == null && 'cursor-default',
      )}
    >
      <span className="block truncate font-semibold">{quote.fromMe ? t('common.you') : quote.senderName || t('common.customer')}</span>
      <span className="line-clamp-2 text-muted-foreground">{quote.text}</span>
    </button>
  )
}
