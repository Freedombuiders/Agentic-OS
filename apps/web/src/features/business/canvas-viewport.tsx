import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Maximize2, Minimize2, Minus, Plus } from 'lucide-react'
import { businessI18n } from '@/i18n/business'
import { cn } from '@/lib/utils'

const MIN = 0.3
const MAX = 2.5
const clampS = (v: number) => Math.max(MIN, Math.min(MAX, v))

/**
 * Khung nhìn zoom/pan: vẽ children ở bề rộng thiết kế cố định (width x height) rồi phóng/thu.
 * Cách làm giống sơ đồ ở Hub: vị trí giữ trong ref, ghi thẳng vào style; will-change chỉ bật lúc đang di chuyển.
 */
export function CanvasViewport({ width, height, children, left }: { width: number; height: number; children: ReactNode; left?: ReactNode }) {
  const t = businessI18n.useT()
  const secRef = useRef<HTMLElement>(null)
  const viewRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const pos = useRef({ s: 1, x: 0, y: 0 })
  const fitRef = useRef(true)
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [pct, setPct] = useState(100)
  const [isFit, setIsFit] = useState(true)
  const [full, setFull] = useState(false)
  const [grabbing, setGrabbing] = useState(false)
  const drag = useRef<{ x: number; y: number } | null>(null)

  const apply = useCallback(() => {
    const c = canvasRef.current
    if (c) {
      c.style.transform = `translate(${pos.current.x}px, ${pos.current.y}px) scale(${pos.current.s})`
      c.style.willChange = 'transform'
      if (settle.current) clearTimeout(settle.current)
      // Dừng tay thì tắt will-change để chữ vẽ lại sắc nét ở mức zoom mới.
      settle.current = setTimeout(() => { if (canvasRef.current) canvasRef.current.style.willChange = 'auto' }, 150)
    }
    setPct(Math.round(pos.current.s * 100))
  }, [])
  useEffect(() => () => { if (settle.current) clearTimeout(settle.current) }, [])

  const fitNow = useCallback(() => {
    const el = viewRef.current
    if (!el) return
    const vw = el.clientWidth, vh = el.clientHeight
    const s = clampS(Math.min(vw / width, vh / height) * 0.98)
    pos.current = { s, x: (vw - width * s) / 2, y: Math.max(4, (vh - height * s) / 2) }
    fitRef.current = true
    setIsFit(true)
    apply()
  }, [apply, width, height])

  const zoomAt = useCallback((next: number, px: number, py: number) => {
    const { s, x, y } = pos.current
    const ns = clampS(next)
    pos.current = { s: ns, x: px - ((px - x) / s) * ns, y: py - ((py - y) / s) * ns }
    fitRef.current = false
    setIsFit(false)
    apply()
  }, [apply])

  const panBy = useCallback((dx: number, dy: number) => {
    pos.current = { ...pos.current, x: pos.current.x + dx, y: pos.current.y + dy }
    fitRef.current = false
    setIsFit(false)
    apply()
  }, [apply])

  useLayoutEffect(() => {
    const el = viewRef.current
    if (!el) return
    const ro = new ResizeObserver(() => { if (fitRef.current) fitNow() })
    ro.observe(el)
    fitNow()
    return () => ro.disconnect()
  }, [fitNow])

  // ⌘/Ctrl + cuộn (hoặc pinch) = zoom quanh con trỏ; cuộn thường = di chuyển.
  useEffect(() => {
    const el = viewRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) zoomAt(pos.current.s * Math.exp(-Math.max(-50, Math.min(50, e.deltaY)) * 0.01), e.clientX - r.left, e.clientY - r.top)
      else panBy(-e.deltaX, -e.deltaY)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt, panBy])

  const nativeFs = typeof document !== 'undefined' && !!document.documentElement.requestFullscreen
  useEffect(() => {
    const onFs = () => { setFull(document.fullscreenElement === secRef.current); requestAnimationFrame(fitNow) }
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [fitNow])
  useEffect(() => {
    if (nativeFs || !full) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setFull(false); requestAnimationFrame(fitNow) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [nativeFs, full, fitNow])
  const toggleFull = () => {
    if (nativeFs) {
      if (document.fullscreenElement) void document.exitFullscreen()
      else void secRef.current?.requestFullscreen().catch(() => { setFull(true); requestAnimationFrame(fitNow) })
    } else { setFull((f) => !f); requestAnimationFrame(fitNow) }
  }

  const step = (f: number) => {
    const el = viewRef.current
    if (el) zoomAt(pos.current.s * f, el.clientWidth / 2, el.clientHeight / 2)
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input,textarea')) return
    if (e.key === '+' || e.key === '=') { e.preventDefault(); step(1.2) }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); step(1 / 1.2) }
    else if (e.key === '0') { e.preventDefault(); fitNow() }
  }
  const btn = 'flex size-6 items-center justify-center rounded-[7px] hover:bg-card'

  return (
    <section ref={secRef} className={cn('border bg-card shadow-xs', full ? 'fixed inset-0 z-50 flex flex-col rounded-none bg-background' : 'rounded-[14px]')}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <div className="min-w-0 text-[12px] text-muted-foreground">{left}</div>
        <div className="flex items-center gap-0.5 rounded-[10px] border bg-muted p-[3px] text-[12px]">
          <button type="button" aria-label={t('zoom.out')} onClick={() => step(1 / 1.2)} className={btn}><Minus className="size-3.5" /></button>
          <span className="w-10 text-center tabular-nums text-muted-foreground">{pct}%</span>
          <button type="button" aria-label={t('zoom.in')} onClick={() => step(1.2)} className={btn}><Plus className="size-3.5" /></button>
          <button type="button" onClick={fitNow} className={cn('h-6 rounded-[7px] px-2 font-medium', isFit ? 'bg-card shadow-xs' : 'hover:bg-card')}>{t('zoom.fit')}</button>
          <button type="button" aria-label={full ? t('zoom.exitFull') : t('zoom.full')} onClick={toggleFull} className={btn}>
            {full ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
          </button>
        </div>
      </div>
      <div
        ref={viewRef}
        tabIndex={0}
        onKeyDown={onKeyDown}
        className={cn(full ? 'min-h-0 flex-1' : 'h-[72vh] min-h-[480px]', 'relative touch-none overflow-hidden border-t bg-muted/40 outline-none select-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-inset', grabbing ? 'cursor-grabbing' : 'cursor-grab')}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          if ((e.target as HTMLElement).closest('[data-cell]')) return // bấm ô = mở chi tiết, không kéo canvas
          drag.current = { x: e.clientX, y: e.clientY }
          setGrabbing(true)
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d) return
          panBy(e.clientX - d.x, e.clientY - d.y)
          drag.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerUp={() => { drag.current = null; setGrabbing(false) }}
        onPointerCancel={() => { drag.current = null; setGrabbing(false) }}
      >
        <span className="pointer-events-none absolute bottom-2 left-3 z-10 rounded-md bg-card/80 px-2 py-0.5 text-[11px] text-muted-foreground backdrop-blur">{t('zoom.hint')}</span>
        <div ref={canvasRef} className="absolute top-0 left-0 origin-top-left" style={{ width, height }}>{children}</div>
      </div>
    </section>
  )
}
