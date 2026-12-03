import { useEffect, useRef } from 'react'
import { jarvisI18n } from '@/i18n/jarvis'
import { createOrbEngine, type OrbEngine, type OrbState } from './orb-engine'

export type { OrbState }

export const ORB_STATE_LABEL: Record<OrbState, string> = {
  offline: 'Offline',
  idle: 'Ready',
  listening: 'Listening',
  thinking: 'Working',
  speaking: 'Speaking',
}

export interface JarvisOrbProps {
  state: OrbState
  /** Read every frame (does not cause React re-renders): audio level 0..1. */
  getLevel?: () => number
  /** Small floating version: fewer particles, no text, cheap. */
  compact?: boolean
  /** Hide the built-in bottom state caption (e.g. when parent renders its own HUD badge). */
  hideLabel?: boolean
  /** Subtle 3D tilt following cursor over the orb stage. */
  interactive?: boolean
  className?: string
}

export function JarvisOrb({ state, getLevel, compact = false, hideLabel = false, interactive = false, className }: JarvisOrbProps) {
  const t = jarvisI18n.useT()
  const stateLabel = t(`orb.${state}`)
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<OrbEngine | null>(null)
  const stateRef = useRef(state)
  const levelRef = useRef(getLevel)

  useEffect(() => {
    stateRef.current = state
    engineRef.current?.setState(state)
  }, [state])
  useEffect(() => {
    levelRef.current = getLevel
  }, [getLevel])

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    const engine = createOrbEngine(canvas, { compact, getLevel: () => levelRef.current?.() ?? 0 })
    engineRef.current = engine
    engine.setState(stateRef.current)

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onMq = () => engine.setReducedMotion(mq.matches)
    onMq()
    mq.addEventListener('change', onMq)

    let raf = 0
    let onscreen = true
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      engine.frame(now)
    }
    const sync = () => {
      const run = onscreen && !document.hidden
      if (run && !raf) raf = requestAnimationFrame(loop)
      else if (!run && raf) {
        cancelAnimationFrame(raf)
        raf = 0
        engine.frame(0) // reset dt baseline so resuming doesn't jump
      }
    }
    const resize = () => {
      const r = wrap.getBoundingClientRect()
      engine.resize(r.width, r.height, Math.min(window.devicePixelRatio || 1, 2))
    }
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)
    resize()
    const io = new IntersectionObserver((e) => {
      onscreen = e[e.length - 1]?.isIntersecting ?? true
      sync()
    })
    io.observe(wrap)
    document.addEventListener('visibilitychange', sync)
    sync()

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      mq.removeEventListener('change', onMq)
      document.removeEventListener('visibilitychange', sync)
      engineRef.current = null
    }
  }, [compact])

  return (
    <div
      ref={wrapRef}
      onPointerMove={
        interactive
          ? (e) => {
              const r = e.currentTarget.getBoundingClientRect()
              if (!r.width || !r.height) return
              const nx = ((e.clientX - r.left) / r.width) * 2 - 1
              const ny = ((e.clientY - r.top) / r.height) * 2 - 1
              engineRef.current?.setPointer(nx, ny)
            }
          : undefined
      }
      onPointerLeave={interactive ? () => engineRef.current?.setPointer(0, 0) : undefined}
      className={`relative size-full ${className ?? ''}`}
      role="img"
      aria-label={t('orb.aria', { state: stateLabel })}
    >
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
      {!compact && !hideLabel && (
        <div className="pointer-events-none absolute inset-x-0 -bottom-2 flex justify-center">
          <span className="rounded-full border border-cyan-400/25 bg-[#030612]/75 px-3 py-0.5 font-mono text-[10.5px] uppercase tracking-[0.32em] text-cyan-100/85 shadow-[0_0_16px_-4px_rgba(34,211,238,0.55)] backdrop-blur-sm">
            {stateLabel}
          </span>
        </div>
      )}
    </div>
  )
}
