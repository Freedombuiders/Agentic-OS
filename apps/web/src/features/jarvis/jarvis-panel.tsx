import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLocation } from 'react-router'
import { ExternalLink, Maximize2, MessageSquare, Minimize2, Phone, X } from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { jarvisI18n } from '@/i18n/jarvis'
import { JarvisOrb } from './orb/jarvis-orb'
import { useJarvis, type JarvisTab } from './jarvis-context'
import { JarvisCallScreen } from './jarvis-call-screen'

const WIDTH_KEY = 'jarvis.width'
const DEFAULT_W = 420
const MIN_W = 320
const WIDE_W = 820
const maxW = () => Math.max(MIN_W, Math.min(1400, Math.round(window.innerWidth * 0.75)))
const clampW = (w: number) => Math.round(Math.min(maxW(), Math.max(MIN_W, w)))
const readWidth = () => {
  try {
    const n = Number(localStorage.getItem(WIDTH_KEY))
    return Number.isFinite(n) && n >= MIN_W ? n : DEFAULT_W
  } catch {
    return DEFAULT_W
  }
}
const saveWidth = (w: number) => {
  try {
    localStorage.setItem(WIDTH_KEY, String(w))
  } catch {
    /* bỏ qua */
  }
}

// GenBot mở thẳng chat của một bot bằng ?genbot-bot=<id> (không phải ?bot=).
const withBot = (frameUrl: string, botId: string) => `${frameUrl}${frameUrl.includes('?') ? '&' : '?'}genbot-bot=${encodeURIComponent(botId)}`

/**
 * Thanh Jarvis kéo ra bên phải (kiểu bảng AI chat của Whop), hai chế độ:
 * - Chat: nhắn thẳng với bot CEO (bot chính của GenBot) trong khung GenBot.
 * - Gọi điện: nói chuyện Live với bot Jarvis; quả cầu + phụ đề ở trên, chat GenBot (có nút gọi) ở dưới.
 * Mỗi khung GenBot chỉ tải lần đầu được xem rồi giữ nguyên (ẩn chứ không gỡ), để đóng thanh hay chuyển trang không rớt cuộc gọi.
 */
export function JarvisPanel() {
  const t = jarvisI18n.useT()
  const { status, onCall, orbState, getLevel, dockOpen, panelTab, openDock, closeDock, events } = useJarvis()
  const { pathname } = useLocation()
  const [mounted, setMounted] = useState<Record<JarvisTab, boolean>>({ chat: false, call: false })
  const [width, setWidth] = useState(readWidth)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<{ x: number; w: number } | null>(null)
  const wide = width >= 700
  const setAndSave = (w: number) => {
    const v = clampW(w)
    setWidth(v)
    saveWidth(v)
  }
  // Kéo mép trái để đổi bề rộng. Trong lúc kéo, khung GenBot không nhận chuột (không thì iframe "nuốt" sự kiện).
  const onHandleDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    drag.current = { x: e.clientX, w: width }
    setDragging(true)
    const move = (ev: PointerEvent) => {
      if (!drag.current) return
      setWidth(clampW(drag.current.w + (drag.current.x - ev.clientX)))
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      drag.current = null
      setDragging(false)
      setWidth((w) => {
        saveWidth(w)
        return w
      })
    }
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  // Cửa sổ thu nhỏ thì kéo bề rộng về trong giới hạn.
  useEffect(() => {
    const fit = () => setWidth((w) => clampW(w))
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  useEffect(() => {
    if (dockOpen) setMounted((m) => (m[panelTab] ? m : { ...m, [panelTab]: true }))
  }, [dockOpen, panelTab])

  const frameQ = useQuery({
    queryKey: ['genbot-frame'],
    queryFn: () => api<{ running: boolean; frameUrl: string | null; reason?: string }>('/genbot/frame'),
    enabled: dockOpen || mounted.chat || mounted.call,
    refetchInterval: (q) => (q.state.data?.running ? false : 3000),
  })
  const frameUrl = frameQ.data?.frameUrl ?? null
  const jarvisId = status?.bot.id ?? null
  const ceoId = status?.ceo?.id ?? null
  const chatSrc = frameUrl && ceoId ? withBot(frameUrl, ceoId) : ''
  const callSrc = frameUrl && jarvisId ? withBot(frameUrl, jarvisId) : ''
  const activeSrc = panelTab === 'chat' ? chatSrc : callSrc

  const lastTool = events.find((e) => e.type === 'tool')
  const [recentTool, setRecentTool] = useState<typeof lastTool>()
  useEffect(() => {
    if (!lastTool) return
    const remaining = Date.parse(lastTool.at) + 15_000 - Date.now()
    if (remaining <= 0) return
    const show = window.setTimeout(() => setRecentTool(lastTool), 0)
    const hide = window.setTimeout(() => setRecentTool(undefined), remaining)
    return () => {
      window.clearTimeout(show)
      window.clearTimeout(hide)
    }
  }, [lastTool])
  const showLauncher = !dockOpen && (onCall || !!recentTool) && pathname !== '/jarvis'

  const orbLabel = t(`orb.${orbState}`)
  const emptyText = (botId: string | null, who: string) =>
    !botId ? t('panel.emptyNoBot', { who }) : frameQ.data && !frameQ.data.running ? (frameQ.data.reason ?? t('panel.genbotNotRunning')) : t('panel.loading')

  const tabBtn = (tab: JarvisTab, icon: React.ReactNode, label: string) => (
    <button
      type="button"
      onClick={() => openDock(tab)}
      className={cn(
        'flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
        panelTab === tab ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {icon}
      {label}
      {tab === 'call' && onCall && <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />}
    </button>
  )

  return (
    <>
      <aside
        aria-hidden={!dockOpen}
        style={{ '--jw': `${width}px` } as CSSProperties}
        className={cn(
          'flex flex-col overflow-hidden bg-background',
          !dragging && 'transition-[width,opacity] duration-300 ease-out',
          // Điện thoại: phủ toàn màn hình. Máy tính: một cột bên phải như SidebarInset (bo góc, cách mép 0.5rem).
          'max-md:fixed max-md:inset-0 max-md:z-50',
          'md:relative md:my-2 md:mr-2 md:h-[calc(100dvh-1rem)] md:shrink-0 md:rounded-xl md:shadow-sm',
          dockOpen
            ? 'opacity-100 md:w-(--jw) md:border'
            : 'pointer-events-none invisible opacity-0 max-md:hidden md:w-0 md:border-0',
        )}
      >
        {/* Mép kéo đổi bề rộng (máy tính). Bấm đúp để về mặc định. */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={t('panel.resizeAria')}
          title={t('panel.resizeTitle')}
          onPointerDown={onHandleDown}
          onDoubleClick={() => setAndSave(DEFAULT_W)}
          className="group absolute inset-y-0 left-0 z-20 w-3 cursor-col-resize max-md:hidden"
        >
          <span className={cn('absolute inset-y-0 left-0 w-0.5 bg-transparent transition-colors group-hover:bg-primary/50', dragging && 'bg-primary')} />
          <span className="absolute top-1/2 left-0.5 h-10 w-1 -translate-y-1/2 rounded-full bg-border group-hover:bg-primary/60" />
        </div>
        {/* Đầu thanh */}
        <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2.5">
          <div className="size-7 shrink-0">
            <JarvisOrb state={orbState} getLevel={getLevel} compact />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold leading-tight">Jarvis</div>
            <div className="truncate text-[11px] text-muted-foreground">
              {panelTab === 'chat'
                ? t('panel.chatWith', { name: status?.ceo?.name ?? t('panel.ceoBotName') })
                : onCall
                  ? t('panel.onCallState', { state: orbLabel })
                  : orbLabel}
            </div>
          </div>
          {activeSrc && (
            <Button asChild variant="ghost" size="icon-sm" title={t('panel.openNewTab')}>
              <a href={activeSrc} target="_blank" rel="noreferrer">
                <ExternalLink />
              </a>
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            className="max-md:hidden"
            title={wide ? t('panel.collapse') : t('panel.expand')}
            onClick={() => setAndSave(wide ? DEFAULT_W : WIDE_W)}
          >
            {wide ? <Minimize2 /> : <Maximize2 />}
          </Button>
          <Button variant="ghost" size="icon-sm" title={onCall ? t('panel.hideOnCall') : t('panel.close')} onClick={closeDock}>
            <X />
          </Button>
        </div>

        {/* Chọn chế độ */}
        <div className="shrink-0 border-b px-3 py-2">
          <div className="flex gap-1 rounded-lg bg-muted p-1">
            {tabBtn('chat', <MessageSquare className="size-4" />, t('panel.tabChat'))}
            {tabBtn('call', <Phone className="size-4" />, t('panel.tabCall'))}
          </div>
        </div>

        {/* Tab Chat: GenBot, bot CEO */}
        <div className={cn('min-h-0 flex-1', panelTab !== 'chat' && 'hidden')}>
          {mounted.chat && chatSrc ? (
            <iframe title={t('panel.chatIframeTitle')} src={chatSrc} className={cn('size-full border-0', dragging && 'pointer-events-none')} allow="microphone; autoplay; clipboard-read; clipboard-write" />
          ) : (
            <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">{emptyText(ceoId, t('panel.whoCeo'))}</div>
          )}
        </div>

        {/* Tab Call: màn hình cuộc gọi (hướng A) */}
        <div className={cn('flex min-h-0 flex-1 flex-col', panelTab !== 'call' && 'hidden')}>
          <JarvisCallScreen callSrc={callSrc} emptyText={emptyText(jarvisId, t('panel.whoJarvis'))} dragging={dragging} />
        </div>
      </aside>

      {showLauncher && (
        <button
          type="button"
          onClick={() => openDock()}
          title={t('panel.launcherTitle')}
          className="group fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-full border border-cyan-400/40 bg-[#040814]/92 p-1 text-xs text-cyan-100 shadow-md backdrop-blur-md transition-[padding,transform,box-shadow] duration-200 hover:scale-105 hover:border-cyan-300/70 hover:pr-4 hover:shadow-[0_0_38px_-2px_rgba(34,211,238,0.75)]"
        >
          <span className="relative block size-10">
            <span
              aria-hidden
              className="jarvis-spin-slow pointer-events-none absolute -inset-0.5 rounded-full opacity-70"
              style={{ background: 'conic-gradient(from 0deg, rgba(34,211,238,0.6), rgba(168,85,247,0.45), transparent 55%, rgba(56,189,248,0.6))', maskImage: 'radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))' }}
            />
            {onCall && <span className="jarvis-sonar pointer-events-none absolute inset-1 rounded-full border border-cyan-300/60" />}
            <JarvisOrb state={orbState} getLevel={getLevel} compact />
          </span>
          <span className="max-w-44 truncate pr-3">{recentTool ? recentTool.label : t('panel.onCallState', { state: orbLabel })}</span>
        </button>
      )}
    </>
  )
}
