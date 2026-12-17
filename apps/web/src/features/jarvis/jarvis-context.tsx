import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { JarvisCall, JarvisEvent, JarvisStatus, JarvisTranscriptLine } from '@aios/shared'
import { api } from '@/lib/api'
import { findNavEntry } from '@/app/nav'
import { jarvisI18n } from '@/i18n/jarvis'
import { useMicLevel } from './orb/use-mic-level'
import { currentScreenEntities, subscribeScreenEntities } from './screen-context'
import { useLiveCall, type LiveCall } from './use-live-call'
import type { OrbState } from './orb/jarvis-orb'

const MICFX_KEY = 'jarvis.micfx'
const TAB_KEY = 'jarvis.tab'

export type JarvisTab = 'chat' | 'call'

function readTab(): JarvisTab {
  try {
    return localStorage.getItem(TAB_KEY) === 'call' ? 'call' : 'chat'
  } catch {
    return 'chat'
  }
}
const THINK_MS = 3500
const SPEAK_LEVEL = 0.12

function readMicFx(): boolean {
  try {
    return localStorage.getItem(MICFX_KEY) !== '0'
  } catch {
    return true
  }
}

interface JarvisCtx {
  status: JarvisStatus | undefined
  statusError: boolean
  refetchStatus: () => void
  events: JarvisEvent[]
  call: JarvisCall | null
  /** Đang có cuộc gọi Live (bất kỳ bot nào). */
  onCall: boolean
  /** Phụ đề cuộc gọi đang chạy hoặc vừa xong. */
  transcript: JarvisTranscriptLine[]
  orbState: OrbState
  getLevel: () => number
  /** Thanh Jarvis bên phải đang mở. */
  dockOpen: boolean
  /** Tab đang xem: chat với bot CEO hoặc gọi điện với Jarvis. */
  panelTab: JarvisTab
  /** Mở thanh Jarvis (giữ tab đang chọn nếu không truyền tab). */
  openDock: (tab?: JarvisTab) => void
  closeDock: () => void
  toggleDock: () => void
  micFx: boolean
  setMicFx: (v: boolean) => void
  /** Cuộc gọi bằng nút của AIOS (WebRTC qua GenBot). */
  live: LiveCall
}

const Ctx = createContext<JarvisCtx | null>(null)

export function useJarvis(): JarvisCtx {
  const v = useContext(Ctx)
  if (!v) throw new Error('useJarvis must be used inside JarvisProvider')
  return v
}

export function JarvisProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const [events, setEvents] = useState<JarvisEvent[]>([])
  const [callEvent, setCallEvent] = useState<{ call: JarvisCall | null } | null>(null)
  const [dockOpen, setDockOpen] = useState(false)
  const [panelTab, setPanelTab] = useState<JarvisTab>(readTab)
  const openDock = useCallback((tab?: JarvisTab) => {
    if (tab) {
      setPanelTab(tab)
      try {
        localStorage.setItem(TAB_KEY, tab)
      } catch {
        /* bỏ qua */
      }
    }
    setDockOpen(true)
  }, [])
  const closeDock = useCallback(() => setDockOpen(false), [])
  const toggleDock = useCallback(() => setDockOpen((v) => !v), [])
  const [micFx, setMicFxState] = useState(readMicFx)
  const [lastToolAt, setLastToolAt] = useState(0)
  const [loud, setLoud] = useState(false)
  const [, setTick] = useState(0)

  const statusQ = useQuery({
    queryKey: ['jarvis-status'],
    queryFn: () => api<JarvisStatus>('/jarvis/status'),
    refetchInterval: 15_000,
    retry: false,
  })
  const status = statusQ.data
  const statusError = statusQ.isError || (status ? !status.genbot.running : false)
  const refetchStatus = useCallback(() => void statusQ.refetch(), [statusQ])

  const call = callEvent ? callEvent.call : (status?.call ?? null)
  // Mọi cuộc gọi Live đều làm quả cầu phản ứng; gọi nhầm bot thì khung Jarvis tự cảnh báo.
  const onCall = !!call
  const onJarvisCall = onCall

  // Phụ đề: đọc luồng chat GenBot của cuộc gọi mỗi 1,5 giây khi đang gọi; giữ lại cuộc gọi gần nhất sau khi cúp máy.
  const [lastCall, setLastCall] = useState<JarvisCall | null>(null)
  useEffect(() => {
    if (call?.threadId) setLastCall(call)
  }, [call])
  const tCall = call?.threadId ? call : lastCall
  const sinceMs = tCall?.startedAt ? Date.parse(tCall.startedAt) - 2000 : 0
  const transcriptQ = useQuery({
    queryKey: ['jarvis-transcript', tCall?.threadId, sinceMs],
    queryFn: () => api<{ lines: JarvisTranscriptLine[] }>(`/jarvis/transcript?thread=${encodeURIComponent(tCall!.threadId!)}&since=${sinceMs}`),
    enabled: !!tCall?.threadId,
    refetchInterval: onCall ? 1500 : false,
  })
  const transcript = useMemo(() => transcriptQ.data?.lines ?? [], [transcriptQ.data])
  // Anh vừa nói mà bot chưa trả lời chữ: bot đang làm (gọi công cụ, tra dữ liệu).
  const lastLine = transcript[transcript.length - 1]
  const botWorking = onCall && lastLine?.role === 'user' && Date.now() - lastLine.at < 120_000

  const setMicFx = useCallback((v: boolean) => {
    setMicFxState(v)
    try {
      localStorage.setItem(MICFX_KEY, v ? '1' : '0')
    } catch {
      /* bỏ qua */
    }
  }, [])

  const navRef = useRef(navigate)
  navRef.current = navigate

  // SSE với tự nối lại (lùi dần 1s → 15s).
  useEffect(() => {
    let es: EventSource | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let delay = 1000
    let stopped = false
    const connect = () => {
      if (stopped) return
      es = new EventSource('/api/jarvis/events')
      es.onopen = () => {
        delay = 1000
      }
      es.addEventListener('jarvis', (m) => {
        let ev: JarvisEvent
        try {
          ev = JSON.parse((m as MessageEvent<string>).data) as JarvisEvent
        } catch {
          return
        }
        if (ev.type === 'screen_request') {
          // Chỉ tab đang hiện trả lời; tab ẩn sau tab khác thì im để không đè màn hình anh đang xem.
          if (document.visibilityState === 'visible') reportRef.current(ev.reqId)
          return
        }
        setEvents((prev) => [ev, ...prev.filter((e) => e.id !== ev.id)].slice(0, 30))
        if (ev.type === 'tool') setLastToolAt(Date.now())
        else if (ev.type === 'call') setCallEvent({ call: ev.call })
        else if (ev.type === 'navigate') {
          navRef.current(ev.path)
          toast(jarvisI18n.t('toast.openedPage', { label: ev.label }))
        }
      })
      es.onerror = () => {
        es?.close()
        es = null
        if (stopped) return
        timer = setTimeout(connect, delay)
        delay = Math.min(delay * 2, 15_000)
      }
    }
    connect()
    return () => {
      stopped = true
      es?.close()
      if (timer) clearTimeout(timer)
    }
  }, [])

  // Báo màn hình hiện tại cho Jarvis: khi đổi trang, khi trang khai thứ đang mở (useScreenContext),
  // khi tab hiện lại, và khi bot gọi ui_read_screen (server gửi screen_request, tab đang hiện trả lời kèm reqId).
  const locRef = useRef({ pathname, search })
  locRef.current = { pathname, search }
  const reportScreen = useCallback((reqId?: string) => {
    const { pathname: p, search: q } = locRef.current
    const el = document.querySelector('[data-jarvis-main]') as HTMLElement | null
    const text = (el?.innerText ?? '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 5000)
    const title = findNavEntry(p)?.item.title ?? document.title
    const body = { path: p + q, title, text, entities: currentScreenEntities(), visible: document.visibilityState === 'visible', ...(reqId ? { reqId } : {}) }
    void api('/jarvis/screen', { method: 'POST', body: JSON.stringify(body) }).catch(() => {})
  }, [])
  const reportRef = useRef(reportScreen)
  reportRef.current = reportScreen
  useEffect(() => {
    reportScreen()
    const t = setTimeout(() => reportScreen(), 1500)
    return () => clearTimeout(t)
  }, [pathname, search, reportScreen])
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined
    const later = () => {
      if (t) clearTimeout(t)
      t = setTimeout(() => reportScreen(), 400)
    }
    const unsub = subscribeScreenEntities(later)
    const onVis = () => {
      if (document.visibilityState === 'visible') later()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      unsub()
      document.removeEventListener('visibilitychange', onVis)
      if (t) clearTimeout(t)
    }
  }, [reportScreen])

  // Bật micro cho hiệu ứng khi đang gọi hoặc khi khung nói chuyện đang mở (GenBot có thể chưa báo cuộc gọi kịp).
  const callTabOpen = dockOpen && panelTab === 'call'
  // Cuộc gọi bằng nút của AIOS: tự có micro + giọng Jarvis, nên không mở micro thứ hai cho hiệu ứng.
  const live = useLiveCall()
  const ownCall = live.phase === 'connecting' || live.phase === 'live'
  const mic = useMicLevel(micFx && !ownCall && (onJarvisCall || callTabOpen))
  const getLevelRef = useRef(mic.getLevel)
  getLevelRef.current = ownCall && micFx ? () => Math.max(live.getRemoteLevel(), live.getLocalLevel()) : mic.getLevel
  const getLevel = useCallback(() => getLevelRef.current(), [])
  // Jarvis đang nói (đo trên giọng Jarvis thật khi gọi bằng nút của AIOS).
  const [jarvisTalking, setJarvisTalking] = useState(false)
  const lastTalkRef = useRef(0)
  useEffect(() => {
    if (!ownCall) return
    const id = setInterval(() => {
      if (live.getRemoteLevel() > 0.08) lastTalkRef.current = Date.now()
      const v = Date.now() - lastTalkRef.current < 500
      setJarvisTalking((p) => (p === v ? p : v))
    }, 120)
    return () => {
      clearInterval(id)
      setJarvisTalking(false)
    }
  }, [ownCall, live])

  // Dò mức âm để biết đang "nói"; đồng thời hết hạn trạng thái "đang nghĩ".
  const lastLoudRef = useRef(0)
  useEffect(() => {
    if (!onJarvisCall && !callTabOpen && !lastToolAt) return
    const id = setInterval(() => {
      if (getLevelRef.current() > SPEAK_LEVEL) lastLoudRef.current = Date.now()
      const nowLoud = Date.now() - lastLoudRef.current < 600
      setLoud((p) => (p === nowLoud ? p : nowLoud))
      setTick((n) => (Date.now() - lastToolAt < THINK_MS + 200 ? n + 1 : n))
    }, 150)
    return () => clearInterval(id)
  }, [onJarvisCall, callTabOpen, lastToolAt])

  let orbState: OrbState = 'idle'
  if (statusError) orbState = 'offline'
  else if (live.phase === 'connecting') orbState = 'thinking'
  else if (ownCall && jarvisTalking) orbState = 'speaking'
  else if (ownCall) orbState = Date.now() - lastToolAt < THINK_MS || botWorking ? 'thinking' : 'listening'
  else if (Date.now() - lastToolAt < THINK_MS || (botWorking && !loud)) orbState = 'thinking'
  else if (onJarvisCall) orbState = loud ? 'speaking' : 'listening'
  else if (callTabOpen && loud) orbState = 'speaking'

  const value = useMemo<JarvisCtx>(
    () => ({
      status,
      statusError,
      refetchStatus,
      events,
      call,
      onCall,
      transcript,
      orbState,
      getLevel,
      dockOpen,
      panelTab,
      openDock,
      closeDock,
      toggleDock,
      micFx,
      setMicFx,
      live,
    }),
    [status, statusError, refetchStatus, events, call, onCall, transcript, orbState, getLevel, dockOpen, panelTab, openDock, closeDock, toggleDock, micFx, setMicFx, live],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
