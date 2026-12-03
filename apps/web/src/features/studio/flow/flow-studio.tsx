// Tab Flow Studio trong Video Studio: chỉ phần thiết lập cho bot GenBot tạo video bằng Google Flow (flow-mcp).
// Kết nối (tài khoản Flow, liên kết GenBot) · Nhân vật (dùng lại giữa các cảnh) · Giọng nhân vật (15 giọng Flow, nghe thử qua AI Studio). Việc tạo video do bot làm qua MCP "flow".
import { useState } from 'react'
import { AudioLines, Plug, UserRound } from 'lucide-react'
import { cn } from 'cn'
import { CastPanel } from './panels/cast-panel'
import { ConnectPanel } from './panels/connect-panel'
import { VoicesPanel } from './panels/voices-panel'

const PANELS = [
  { id: 'connect', label: 'Kết nối', icon: Plug, el: ConnectPanel },
  { id: 'cast', label: 'Nhân vật', icon: UserRound, el: CastPanel },
  { id: 'voices', label: 'Giọng nhân vật', icon: AudioLines, el: VoicesPanel },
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
  const [tab, setTab] = useState<PanelId>(readTab)
  const go = (t: PanelId) => {
    setTab(t)
    try { localStorage.setItem(KEY, t) } catch { /* bỏ qua */ }
  }
  const Panel = PANELS.find((p) => p.id === tab)!.el
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <nav aria-label="Flow Studio" className="flex gap-1 overflow-x-auto border-b">
        {PANELS.map((p) => {
          const on = p.id === tab
          return (
            <button key={p.id} type="button" onClick={() => go(p.id)} aria-current={on ? 'page' : undefined}
              className={cn('-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm transition-colors',
                on ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>
              <p.icon className="size-4" /> {p.label}
            </button>
          )
        })}
      </nav>
      <Panel />
    </div>
  )
}
