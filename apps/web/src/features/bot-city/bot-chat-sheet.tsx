import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ExternalLink, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { botCityI18n } from '@/i18n/bot-city'
import { Avatar } from './bot-city-page'
import { BRAIN_BADGE, BRAIN_DOT, formatBotBrain } from './brain'
import type { BotState } from './model'

const DOT = { working: 'bg-violet-500', waiting: 'bg-orange-500', done: 'bg-emerald-500', idle: 'bg-slate-400' }
const KEY_W = 'aios.botcity.chatWidth'
const MIN_W = 340
const clampW = (w: number) => Math.round(Math.min(Math.max(w, MIN_W), Math.max(MIN_W, window.innerWidth * 0.6)))

/**
 * Cột chat bên phải (không phủ mờ trang): bấm một bot trong Bot City → chat GenBot của bot đó,
 * văn phòng 3D bên trái vẫn xem và thao tác được. Kéo mép trái để đổi bề rộng.
 */
export function BotChatDock({ state, onClose, floating }: { state: BotState | null; onClose: () => void; floating?: boolean }) {
  const t = botCityI18n.useT()
  const [width, setWidth] = useState(() => {
    try { return clampW(Number(localStorage.getItem(KEY_W)) || 460) } catch { return 460 }
  })
  const [dragging, setDragging] = useState(false)
  const frameQ = useQuery({
    queryKey: ['genbot-frame'],
    queryFn: () => api<{ running: boolean; frameUrl: string | null; reason?: string }>('/genbot/frame'),
    enabled: !!state,
    refetchInterval: (q) => (q.state.data?.running ? false : 3000),
  })

  useEffect(() => {
    if (!state) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [state, onClose])

  if (!state) return null
  const { bot } = state
  const brain = formatBotBrain(bot)
  const frameUrl = frameQ.data?.frameUrl ?? null
  // GenBot chỉ đọc ?thread=&bot= (không có ?bot= riêng): bot đang làm / chờ duyệt mở đúng luồng của việc đó,
  // còn lại mở luồng chính của bot.
  const thread = state.thread
  const params = new URLSearchParams({ bot: bot.id, 'genbot-bot': bot.id, ...(thread ? { thread } : {}) })
  const src = frameUrl ? `${frameUrl}${frameUrl.includes('?') ? '&' : '?'}${params}` : ''
  const fullPage = `/genbot?${new URLSearchParams({ bot: bot.id, ...(thread ? { thread } : {}) })}`

  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault()
    const x0 = e.clientX
    const w0 = width
    setDragging(true)
    const move = (ev: PointerEvent) => setWidth(clampW(w0 + (x0 - ev.clientX)))
    const up = () => {
      setDragging(false)
      setWidth((w) => { try { localStorage.setItem(KEY_W, String(w)) } catch { /* ignore */ } return w })
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <aside
      style={{ '--cw': `${width}px` } as React.CSSProperties}
      className={cn(
        'relative flex flex-col overflow-hidden border bg-background',
        'max-md:fixed max-md:inset-0 max-md:z-50',
        floating
          ? 'md:fixed md:inset-y-3 md:right-3 md:z-40 md:w-(--cw) md:rounded-xl md:shadow-xl'
          : 'md:mb-3 md:mr-3 md:w-(--cw) md:shrink-0 md:rounded-xl md:shadow-sm',
      )}
    >
      {/* Tay kéo đổi bề rộng */}
      <div
        onPointerDown={startDrag}
        className="absolute inset-y-0 left-0 z-10 hidden w-1.5 cursor-col-resize hover:bg-violet-500/30 md:block"
        aria-hidden
      />
      <header className="flex items-center gap-3 border-b px-4 py-3">
        <Avatar bot={bot} size={34} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold">{bot.name}</span>
            {brain && (
              <span
                title={brain.fullLabel}
                className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-px text-[10px]', BRAIN_BADGE[brain.tone])}
              >
                <span className={cn('size-1.5 shrink-0 rounded-full', BRAIN_DOT[brain.tone])} />
                <span className="font-semibold">{brain.engine}</span>
                {brain.model && <span className="opacity-75">· {brain.model}</span>}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 truncate text-[12px] text-muted-foreground">
            <span className={cn('size-2 flex-none rounded-full', DOT[state.status], state.status === 'working' && 'animate-pulse')} />
            <span className="truncate">{t(`status.${state.status}`)}{state.activity ? ` · ${state.activity}` : ''}</span>
          </div>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to={fullPage}><ExternalLink />{t('chat.fullPage')}</Link>
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={t('chat.closeAria')} onClick={onClose}><X /></Button>
      </header>
      {src ? (
        <iframe
          key={src}
          title={t('chat.iframeTitle', { name: bot.name })}
          src={src}
          // Khi đang kéo bề rộng, iframe không được nuốt sự kiện chuột.
          className={cn('min-h-0 w-full flex-1 bg-card', dragging && 'pointer-events-none')}
          allow="clipboard-read; clipboard-write; microphone"
        />
      ) : (
        <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-muted-foreground">
          {frameQ.data && !frameQ.data.running ? (frameQ.data.reason ?? t('chat.genbotNotRunning')) : t('chat.loading')}
        </div>
      )}
    </aside>
  )
}

/** Cột chat nổi bên phải cho màn không có chỗ gắn cột (vd Hub): không phủ mờ, trang phía sau vẫn bấm được. */
export function BotChatSheet(props: { state: BotState | null; onClose: () => void }) {
  return <BotChatDock {...props} floating />
}
