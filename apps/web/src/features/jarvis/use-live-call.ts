import { useCallback, useEffect, useRef, useState } from 'react'
import { jarvisI18n } from '@/i18n/jarvis'

type LiveErrKey =
  | 'live.err.autoplay'
  | 'live.err.dropped'
  | 'live.err.prepare'
  | 'live.err.micBlocked'
  | 'live.err.micNotFound'
  | 'live.err.startFailed'

type LiveErr = { key: LiveErrKey } | { raw: string } | null

// Gọi Jarvis bằng nút của AIOS. Trình duyệt tự giữ micro + loa qua WebRTC, AIOS server chuyển lời mời (SDP) sang
// GenBot (/api/jarvis/call/start). Bot làm việc ở phía GenBot qua kênh riêng; kênh dữ liệu "oai-events" chỉ mang phụ đề.
// Chỉ dùng được khi GenBot chạy Live call bằng WebRTC (OpenAI, Azure, endpoint riêng). Gemini... → fallback = khung GenBot.

export type LivePhase = 'idle' | 'connecting' | 'live' | 'ended' | 'error'

export interface LiveCall {
  phase: LivePhase
  /** Lời Jarvis đang nói (phụ đề, tối đa ~240 ký tự gần nhất). */
  caption: string
  /** Lời anh vừa nói (tối đa ~160 ký tự gần nhất, tự xoá sau vài giây im lặng). */
  heard: string
  muted: boolean
  /** Giây đã gọi. */
  seconds: number
  error: string | null
  /** GenBot không gọi được bằng nút này (vd Gemini Live): gọi trong khung chat GenBot. */
  fallback: boolean
  start: () => Promise<void>
  end: () => void
  toggleMute: () => void
  /** Mức âm 0..1 của giọng Jarvis (đọc mỗi khung hình, không gây render). */
  getRemoteLevel: () => number
  /** Mức âm 0..1 của micro. */
  getLocalLevel: () => number
}

const ICE_WAIT_MS = 2500
const HEARD_CLEAR_MS = 4000

async function api<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`/api/jarvis${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = (await res.json().catch(() => null)) as (T & { error?: string; fallback?: boolean }) | null
  if (!res.ok) {
    const err = new Error(data?.error ?? `HTTP ${res.status}`) as Error & { fallback?: boolean }
    err.fallback = !!data?.fallback
    throw err
  }
  return data as T
}

/** RMS của một AnalyserNode, đổi sang 0..1 (dB -60 → 0). */
function meter(an: AnalyserNode, buf: Float32Array<ArrayBuffer>, prev: number): number {
  an.getFloatTimeDomainData(buf)
  let sum = 0
  for (let i = 0; i < buf.length; i++) sum += buf[i]! * buf[i]!
  const rms = Math.sqrt(sum / buf.length)
  const db = 20 * Math.log10(rms + 1e-8)
  const v = Math.min(1, Math.max(0, (db + 60) / 50))
  return v > prev ? prev + (v - prev) * 0.6 : prev + (v - prev) * 0.12
}

function waitIce(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve()
  return new Promise((resolve) => {
    const done = () => {
      pc.removeEventListener('icegatheringstatechange', check)
      clearTimeout(t)
      resolve()
    }
    const check = () => pc.iceGatheringState === 'complete' && done()
    const t = setTimeout(done, ICE_WAIT_MS)
    pc.addEventListener('icegatheringstatechange', check)
  })
}

export function useLiveCall(): LiveCall {
  const t = jarvisI18n.useT()
  const [phase, setPhase] = useState<LivePhase>('idle')
  const [caption, setCaption] = useState('')
  const [heard, setHeard] = useState('')
  const [muted, setMuted] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [errState, setErrState] = useState<LiveErr>(null)
  const [fallback, setFallback] = useState(false)

  const r = useRef<{
    pc: RTCPeerConnection | null
    mic: MediaStream | null
    audio: HTMLAudioElement | null
    ac: AudioContext | null
    local: { an: AnalyserNode; buf: Float32Array<ArrayBuffer>; v: number } | null
    remote: { an: AnalyserNode; buf: Float32Array<ArrayBuffer>; v: number } | null
    callId: string | null
    startedAt: number
    heardTimer: ReturnType<typeof setTimeout> | null
    gen: number
  }>({ pc: null, mic: null, audio: null, ac: null, local: null, remote: null, callId: null, startedAt: 0, heardTimer: null, gen: 0 })

  const cleanup = useCallback(() => {
    const s = r.current
    s.gen += 1
    try {
      s.pc?.getSenders().forEach((x) => x.track?.stop())
      s.pc?.close()
    } catch {
      /* đã đóng */
    }
    s.mic?.getTracks().forEach((t) => t.stop())
    if (s.audio) {
      s.audio.pause()
      s.audio.srcObject = null
    }
    void s.ac?.close().catch(() => {})
    if (s.heardTimer) clearTimeout(s.heardTimer)
    Object.assign(s, { pc: null, mic: null, audio: null, ac: null, local: null, remote: null, heardTimer: null })
  }, [])

  const end = useCallback(() => {
    const id = r.current.callId
    r.current.callId = null
    cleanup()
    setPhase((p) => (p === 'idle' ? p : 'ended'))
    setHeard('')
    if (id) void api('/call/end', { callId: id }).catch(() => {})
  }, [cleanup])

  const start = useCallback(async () => {
    if (r.current.pc) return
    cleanup()
    const gen = r.current.gen
    setErrState(null)
    setFallback(false)
    setCaption('')
    setHeard('')
    setMuted(false)
    setSeconds(0)
    setPhase('connecting')
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      if (gen !== r.current.gen) return void mic.getTracks().forEach((t) => t.stop())
      const ac = new AudioContext()
      void ac.resume().catch(() => {})
      const localAn = ac.createAnalyser()
      localAn.fftSize = 1024
      ac.createMediaStreamSource(mic).connect(localAn)

      const pc = new RTCPeerConnection()
      const audio = new Audio()
      audio.autoplay = true
      Object.assign(r.current, { pc, mic, audio, ac, local: { an: localAn, buf: new Float32Array(localAn.fftSize), v: 0 } })
      pc.ontrack = (ev) => {
        const stream = ev.streams[0] ?? new MediaStream([ev.track])
        audio.srcObject = stream
        void audio.play().catch(() => setErrState({ key: 'live.err.autoplay' }))
        const an = ac.createAnalyser()
        an.fftSize = 1024
        ac.createMediaStreamSource(stream).connect(an)
        r.current.remote = { an, buf: new Float32Array(an.fftSize), v: 0 }
      }
      pc.onconnectionstatechange = () => {
        if (gen !== r.current.gen) return
        if (pc.connectionState === 'connected') {
          r.current.startedAt = Date.now()
          setPhase('live')
        } else if (pc.connectionState === 'failed') {
          setErrState({ key: 'live.err.dropped' })
          end()
        }
      }
      for (const t of mic.getAudioTracks()) pc.addTrack(t, mic)
      const dc = pc.createDataChannel('oai-events')
      dc.onmessage = (m) => {
        let ev: { type?: string; delta?: unknown }
        try {
          ev = JSON.parse(String(m.data))
        } catch {
          return
        }
        if (ev.type === 'session.closed') return end()
        const d = typeof ev.delta === 'string' ? ev.delta : ''
        if (!d) return
        if (ev.type === 'session.output_transcript.delta') {
          setCaption((c) => (c + d).slice(-240))
          setHeard('')
        } else if (ev.type === 'session.input_transcript.delta') {
          setHeard((h) => (h + d).slice(-160))
          setCaption('')
          if (r.current.heardTimer) clearTimeout(r.current.heardTimer)
          r.current.heardTimer = setTimeout(() => setHeard(''), HEARD_CLEAR_MS)
        }
      }
      await pc.setLocalDescription(await pc.createOffer())
      await waitIce(pc)
      if (gen !== r.current.gen) return
      const offer = pc.localDescription?.sdp
      if (!offer) {
        const prepareErr = new Error('prepare') as Error & { errKey?: LiveErrKey }
        prepareErr.errKey = 'live.err.prepare'
        throw prepareErr
      }
      const res = await api<{ callId: string; sdp: string }>('/call/start', { sdp: offer })
      if (gen !== r.current.gen) return void api('/call/end', { callId: res.callId }).catch(() => {})
      r.current.callId = res.callId
      await pc.setRemoteDescription({ type: 'answer', sdp: res.sdp })
    } catch (e) {
      if (gen !== r.current.gen) return
      const err = e as Error & { fallback?: boolean; name?: string; errKey?: LiveErrKey }
      const nextErr: LiveErr =
        err.errKey
          ? { key: err.errKey }
          : err.name === 'NotAllowedError'
            ? { key: 'live.err.micBlocked' }
            : err.name === 'NotFoundError'
              ? { key: 'live.err.micNotFound' }
              : err.message
                ? { raw: err.message }
                : { key: 'live.err.startFailed' }
      const id = r.current.callId
      r.current.callId = null
      cleanup()
      if (id) void api('/call/end', { callId: id }).catch(() => {})
      setFallback(!!err.fallback)
      setErrState(nextErr)
      setPhase('error')
    }
  }, [cleanup, end])

  const toggleMute = useCallback(() => {
    const mic = r.current.mic
    if (!mic) return
    const next = !mic.getAudioTracks()[0]?.enabled
    mic.getAudioTracks().forEach((t) => (t.enabled = next))
    setMuted(!next)
  }, [])

  // Đồng hồ cuộc gọi.
  useEffect(() => {
    if (phase !== 'live') return
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - r.current.startedAt) / 1000)), 1000)
    return () => clearInterval(id)
  }, [phase])

  // Rời trang (đóng tab) thì cúp máy.
  useEffect(() => {
    const bye = () => {
      const id = r.current.callId
      if (id) navigator.sendBeacon?.('/api/jarvis/call/end', new Blob([JSON.stringify({ callId: id })], { type: 'application/json' }))
    }
    window.addEventListener('pagehide', bye)
    return () => {
      window.removeEventListener('pagehide', bye)
      cleanup()
    }
  }, [cleanup])

  const getRemoteLevel = useCallback(() => {
    const x = r.current.remote
    if (!x) return 0
    x.v = meter(x.an, x.buf, x.v)
    return x.v
  }, [])
  const getLocalLevel = useCallback(() => {
    const x = r.current.local
    if (!x || muted) return 0
    x.v = meter(x.an, x.buf, x.v)
    return x.v
  }, [muted])

  const error = errState ? ('key' in errState ? t(errState.key) : errState.raw) : null
  return { phase, caption, heard, muted, seconds, error, fallback, start, end, toggleMute, getRemoteLevel, getLocalLevel }
}
