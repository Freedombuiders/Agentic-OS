import { useCallback, useEffect, useRef, useState } from 'react'
import { jarvisI18n } from '@/i18n/jarvis'

type MicErrorKey = 'mic.unsupported' | 'mic.blocked' | 'mic.notFound' | 'mic.failed'

/**
 * Microphone level meter. Echo cancellation is deliberately OFF so the
 * assistant's own voice coming out of the speakers is picked up too and the
 * orb can react to it.
 */
export function useMicLevel(enabled: boolean): {
  getLevel: () => number
  active: boolean
  error: string | null
} {
  const t = jarvisI18n.useT()
  const levelRef = useRef(0)
  const [active, setActive] = useState(false)
  const [errorKey, setErrorKey] = useState<MicErrorKey | null>(null)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    let raf = 0
    let stream: MediaStream | null = null
    let ctx: AudioContext | null = null
    let last = performance.now()

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorKey('mic.unsupported')
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        ctx = new AudioContext()
        if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
        const src = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 1024
        analyser.smoothingTimeConstant = 0
        src.connect(analyser)
        const buf = new Float32Array(analyser.fftSize)
        setErrorKey(null)
        setActive(true)

        const tick = () => {
          raf = requestAnimationFrame(tick)
          const now = performance.now()
          const dt = Math.min(0.1, (now - last) / 1000)
          last = now
          analyser.getFloatTimeDomainData(buf)
          let sum = 0
          for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
          const rms = Math.sqrt(sum / buf.length)
          // ~-50dB..-8dB mapped to 0..1
          const db = 20 * Math.log10(rms + 1e-6)
          const target = Math.min(1, Math.max(0, (db + 50) / 42))
          const rate = target > levelRef.current ? 28 : 5 // fast attack, slow release
          levelRef.current += (target - levelRef.current) * (1 - Math.exp(-rate * dt))
        }
        tick()
      } catch (e) {
        const name = e instanceof DOMException ? e.name : ''
        setErrorKey(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'mic.blocked'
            : name === 'NotFoundError'
              ? 'mic.notFound'
              : 'mic.failed',
        )
      }
    }
    void start()

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach((t) => t.stop())
      if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {})
      levelRef.current = 0
      setActive(false)
    }
  }, [enabled])

  const getLevel = useCallback(() => (enabled ? levelRef.current : 0), [enabled])
  return { getLevel, active: enabled && active, error: enabled && errorKey ? t(errorKey) : null }
}
