import { CARE_REACTIONS, type CareMessage } from '@aios/shared'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { careI18n } from '@/i18n/care'

/** Thanh 6 cảm xúc nhanh (trong popover khi bấm “Thả cảm xúc”). Bấm lại cảm xúc mình đã thả = bỏ. */
export function ReactionBar({ mine, onPick }: { mine: string | null; onPick: (emoji: (typeof CARE_REACTIONS)[number]) => void }) {
  const t = careI18n.useT()
  return (
    <div className="flex items-center gap-0.5">
      {CARE_REACTIONS.map((e) => (
        <button
          key={e}
          type="button"
          aria-label={t('reaction.reactAria', { emoji: e })}
          aria-pressed={mine === e}
          onClick={() => onPick(e)}
          className={cn('flex size-9 items-center justify-center rounded-full text-[22px] leading-none transition-transform hover:scale-125', mine === e && 'bg-zalo-soft')}
        >
          {e}
        </button>
      ))}
    </div>
  )
}

/** Viên thuốc cảm xúc đè lên góc dưới bong bóng: tối đa 3 emoji + tổng số. */
export function ReactionPill({ reactions, onClick }: { reactions: CareMessage['reactions']; onClick?: () => void }) {
  const t = careI18n.useT()
  if (reactions.length === 0) return null
  const sorted = [...reactions].sort((a, b) => b.count - a.count)
  const total = reactions.reduce((n, r) => n + r.count, 0)
  const mine = reactions.some((r) => r.mine)
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          aria-label={t('reaction.countAria', { count: total })}
          className={cn(
            'absolute -bottom-3 right-2 z-[1] flex items-center gap-0.5 rounded-full border bg-background px-1.5 py-px text-xs shadow-sm',
            mine && 'border-zalo bg-zalo-soft',
          )}
        >
          <span className="text-[13px] leading-none">{sorted.slice(0, 3).map((r) => r.emoji).join('')}</span>
          {total > 1 || sorted.length > 1 ? <span className="font-medium text-muted-foreground">{total}</span> : null}
        </button>
      </TooltipTrigger>
      <TooltipContent>{sorted.map((r) => `${r.emoji} ${r.count}${r.mine ? t('reaction.youSuffix') : ''}`).join('  ·  ')}</TooltipContent>
    </Tooltip>
  )
}
