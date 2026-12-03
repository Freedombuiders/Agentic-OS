// Tab Flow Studio trong Video Studio: chỉ phần thiết lập cho bot GenBot tạo video bằng Google Flow (flow-mcp).
// Kết nối (tài khoản Flow, liên kết GenBot) · Nhân vật (dùng lại giữa các cảnh) · Giọng nhân vật (15 giọng Flow, nghe thử qua AI Studio). Việc tạo video do bot làm qua MCP "flow".
import { useState } from 'react'
import { AudioLines, Plug, UserRound } from 'lucide-react'
import { cn } from 'cn'
import { studioI18n } from '@/i18n/studio'
import { CastPanel } from './panels/cast-panel'
import { ConnectPanel } from './panels/connect-panel'
import { VoicesPanel } from './panels/voices-panel'

const PANELS = [
  { id: 'connect', labelKey: 'flow.tab.connect', icon: Plug, el: ConnectPanel },
  { id: 'cast', labelKey: 'flow.tab.cast', icon: UserRound, el: CastPanel },
  { id: 'voices', labelKey: 'flow.tab.voices', icon: AudioLines, el: VoicesPanel },
] as const
type PanelId = (typeof PANELS)[number]['id']

const KEY = 'aios.flow-studio.tab'
const readTab = (): PanelId => {
  try {
    const v = localStorage.getItem(KEY)
    return PANELS.some((p) => p.id === v) ? (v as PanelId) : 'connect'
  } catch { return 'connect' }
}

export function FlowStudio() {
  const t = studioI18n.useT()
  const [tab, setTab] = useState<PanelId>(readTab)
  const go = (t: PanelId) => {
    setTab(t)
    try { localStorage.setItem(KEY, t) } catch { /* bỏ qua */ }
  }
  const Panel = PANELS.find((p) => p.id === tab)!.el
  return (
    <div className="w-full space-y-4">
      <nav aria-label={t('tab.flow')} className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-[10px] border bg-muted p-[3px]">
        {PANELS.map((p) => {
          const on = p.id === tab
          return (
            <button key={p.id} type="button" onClick={() => go(p.id)} aria-current={on ? 'page' : undefined}
              className={cn('flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] px-3.5 text-[13px] font-medium text-muted-foreground',
                on && 'bg-card text-foreground shadow-xs')}>
              <p.icon className="size-4" /> {t(p.labelKey)}
            </button>
          )
        })}
      </nav>
      <Panel />
    </div>
  )
}
