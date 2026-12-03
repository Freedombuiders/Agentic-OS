import type { CareThread } from '@aios/shared'
import { useLocale } from '@/lib/i18n'
import { careI18n } from '@/i18n/care'
import { BotSelect, ModeSelect } from './bot-select'
import { modeLabel, sourceLabel, useCareMutations } from './care-api'

/** Chọn bot + chế độ riêng cho một hội thoại; để trống = theo thiết lập nick. */
export function ThreadBotControls({ thread: t }: { thread: CareThread }) {
  const locale = useLocale()
  const tr = careI18n.useT()
  const { patchThread } = useCareMutations()
  const patch = (p: Parameters<typeof patchThread.mutate>[0]['patch']) => patchThread.mutate({ id: t.id, patch: p })
  const e = t.effective
  const botSrc = sourceLabel(e.botSource, locale)
  const modeSrc = sourceLabel(e.modeSource, locale)
  return (
    <div className="space-y-3 p-3">
      <div className="text-sm font-medium">{tr('threadBot.title')}</div>
      <div className="grid grid-cols-1 gap-2">
        <BotSelect value={t.botId} onChange={(botId) => patch({ botId })} noneLabel={tr('threadBot.botNone')} />
        <ModeSelect value={t.aiModeOverride} onChange={(aiMode) => patch({ aiMode })} noneLabel={tr('threadBot.modeNone')} />
      </div>
      <p className="text-xs text-muted-foreground">
        {tr('threadBot.inUse', {
          bot: e.botName ?? tr('threadBot.noSupportBot'),
          botSrc: botSrc === modeSrc ? '' : ` (${botSrc})`,
          mode: modeLabel(e.mode, locale),
          modeSrc,
        })}
        {t.kind === 'group' ? tr('threadBot.groupNote') : ''}
      </p>
    </div>
  )
}
