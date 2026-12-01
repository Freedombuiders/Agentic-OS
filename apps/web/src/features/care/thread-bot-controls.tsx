import type { CareThread } from '@aios/shared'
import { BotSelect, ModeSelect } from './bot-select'
import { MODE_LABEL, SOURCE_LABEL, useCareMutations } from './care-api'

/** Chọn bot + chế độ riêng cho một hội thoại; để trống = theo thiết lập nick. */
export function ThreadBotControls({ thread: t }: { thread: CareThread }) {
  const { patchThread } = useCareMutations()
  const patch = (p: Parameters<typeof patchThread.mutate>[0]['patch']) => patchThread.mutate({ id: t.id, patch: p })
  const e = t.effective
  const botSrc = SOURCE_LABEL[e.botSource]
  const modeSrc = SOURCE_LABEL[e.modeSource]
  return (
    <div className="space-y-2 border-b bg-muted/40 px-4 py-2">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <BotSelect value={t.botId} onChange={(botId) => patch({ botId })} noneLabel="Bot: theo thiết lập nick" />
        <ModeSelect value={t.aiModeOverride} onChange={(aiMode) => patch({ aiMode })} noneLabel="Chế độ: theo thiết lập nick" />
      </div>
      <p className="text-xs text-muted-foreground">
        Đang dùng: {e.botName ?? 'chưa có bot CSKH'}{botSrc === modeSrc ? '' : ` (${botSrc})`} · {MODE_LABEL[e.mode]} ({modeSrc})
        {t.kind === 'group' ? '. Trong nhóm, bot chỉ soạn khi có người @nhắc nick hoặc trả lời tin của nick.' : ''}
      </p>
    </div>
  )
}
