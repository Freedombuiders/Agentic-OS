import { memo, useEffect, useId, useRef } from 'react'
import './voice-stage.css'

export const VoiceWaves = memo(function VoiceWaves({ getLevel }: { getLevel: () => number }) {
  const svg = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const el = svg.current
    if (!el) return
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let previous = -1
    const tick = () => {
      const level = Math.round(getLevel() * 100) / 100
      if (level !== previous) {
        el.style.setProperty('--voice', String(level))
        previous = level
      }
      frame = requestAnimationFrame(tick)
    }
    const sync = () => {
      cancelAnimationFrame(frame)
      if (!motion.matches) tick()
      else el.style.removeProperty('--voice')
    }
    sync()
    motion.addEventListener('change', sync)
    return () => {
      cancelAnimationFrame(frame)
      motion.removeEventListener('change', sync)
    }
  }, [getLevel])

  const id = useId()
  return (
    <svg ref={svg} aria-hidden className="voice-waves" viewBox="0 0 1200 300" preserveAspectRatio="none">
      <defs>
        <linearGradient id={id}>
          <stop stopColor="#6963ff" />
          <stop offset=".27" stopColor="#36ceff" />
          <stop offset=".5" stopColor="#95ebff" stopOpacity="0" />
          <stop offset=".74" stopColor="#977aff" />
          <stop offset="1" stopColor="#ef86ff" />
        </linearGradient>
      </defs>
      {[0, 1].map(side => (
        <g key={side} stroke={`url(#${id})`} fill="none" transform={side ? 'translate(0 300) scale(1 -1)' : undefined}>
          {Array.from({ length: 34 }, (_, i) => (
            <path key={i} opacity={0.1 + i * 0.006} strokeWidth=".9"
              d={`M-10 ${65 + 4*i} C195 ${395 - 9*i} 252 ${-80 + 7*i} 435 150 S675 ${220 - 5*i} 790 150 S990 ${-70 + 10*i} 1210 ${180 - 3*i}`} />
          ))}
        </g>
      ))}
    </svg>
  )
})
