import { Bot, Puzzle } from 'lucide-react'
import type { StudioBot, StudioKind, StudioTemplate } from '@aios/shared'
import { studioI18n } from '@/i18n/studio'
import { cn } from '@/lib/utils'
import { useStudioBots } from './studio-api'

/** Tên bot GenBot đã chọn cho từng loại mẫu (Cài đặt › Bot). */
export function useBotNames(): Partial<Record<StudioKind, string>> {
  const bots = useStudioBots()
  const out: Partial<Record<StudioKind, string>> = {}
  for (const b of (bots.data ?? []) as StudioBot[]) if (b.botName) out[b.kind] = b.botName
  return out
}

/** Nhãn "bot nào, skill nào" của một mẫu. `compact`: chữ nhỏ, tối đa 2 dòng mỗi nhãn (thẻ trong lưới); rê chuột xem đủ. */
export function RunsOn({ t, botName, compact }: { t: StudioTemplate; botName?: string; compact?: boolean }) {
  const tr = studioI18n.useT()
  const row = cn('flex min-w-0 items-center gap-1 rounded-md border px-1.5 py-0.5', compact ? 'text-[10px]' : 'text-xs')
  const text = compact ? 'line-clamp-2 break-words' : 'break-words'
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', !compact && 'sm:flex-row sm:flex-wrap')}>
      <span className={cn(row, botName ? 'border-primary/30 bg-primary/10 text-primary' : 'border-dashed text-muted-foreground')} title={`${tr('gallery.bot')}: ${botName ?? tr('gallery.noBot')}`}>
        <Bot className="size-3 shrink-0" /><span className={text}>{botName ?? tr('gallery.noBot')}</span>
      </span>
      <span className={cn(row, 'bg-muted/60 font-mono text-muted-foreground')} title={`${tr('gallery.skill')}: ${t.skill}`}>
        <Puzzle className="size-3 shrink-0" /><span className={text}>{t.skill}</span>
      </span>
    </div>
  )
}
