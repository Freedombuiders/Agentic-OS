import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Mic, Phone, Settings2 } from 'lucide-react'
import type { JarvisBrief, JarvisEvent, JarvisStatus } from '@aios/shared'
import { api } from '@/lib/api'
import { intlLocale, useLocale, type Locale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Switch } from '@/components/ui/switch'
import { jarvisI18n } from '@/i18n/jarvis'
import { JarvisOrb } from './orb/jarvis-orb'
import { useJarvis } from './jarvis-context'
import { JarvisSettings } from './jarvis-settings'

const TONE = {
  ok: 'text-cyan-300 border-cyan-400/30',
  warn: 'text-amber-300 border-amber-400/40',
  alert: 'text-rose-300 border-rose-400/50',
} as const

function useNow(ms: number) {
  const [n, setN] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setN(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return n
}

function rel(at: string, now: number, locale: Locale) {
  const s = Math.max(0, Math.round((now - new Date(at).getTime()) / 1000))
  if (s < 10) return jarvisI18n.t('time.justNow', undefined, locale)
  if (s < 60) return jarvisI18n.t('time.secAgo', { n: s }, locale)
  if (s < 3600) return jarvisI18n.t('time.minAgo', { n: Math.floor(s / 60) }, locale)
  return jarvisI18n.t('time.hourAgo', { n: Math.floor(s / 3600) }, locale)
}

function eventText(e: JarvisEvent, locale: Locale) {
  if (e.type === 'tool') return e.summary ? `${e.label} · ${e.summary}` : e.label
  if (e.type === 'navigate') return jarvisI18n.t('event.opened', { label: e.label }, locale)
  if (e.type === 'screen_request') return ''
  return jarvisI18n.t(e.call ? 'event.callStarted' : 'event.callEnded', undefined, locale)
}

function Typewriter({ text }: { text: string }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    setN(0)
    const id = setInterval(() => setN((v) => (v >= text.length ? v : v + 1)), 22)
    return () => clearInterval(id)
  }, [text])
  return (
    <p className="min-h-12 text-sm leading-relaxed text-cyan-100/80">
      {text.slice(0, n)}
      <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse bg-cyan-300/80" />
    </p>
  )
}

const panel =
  'relative overflow-hidden rounded-[14px] border border-cyan-400/25 bg-gradient-to-b from-cyan-950/30 to-[#060d1d]/75 p-3.5 backdrop-blur-md shadow-[0_0_28px_-12px_rgba(34,211,238,0.55),inset_0_1px_0_rgba(103,232,249,0.18)]'

export function JarvisPage() {
  const locale = useLocale()
  const t = jarvisI18n.useT()
  const { status, events, orbState, getLevel, openDock, micFx, setMicFx, refetchStatus, transcript, call } = useJarvis()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const now = useNow(1000)
  const lastToolId = events.find((e) => e.type === 'tool')?.id
  // Lệnh mở trang đã có dòng của công cụ ui_open_page, bỏ dòng 'navigate' cho khỏi lặp.
  const feed = events.filter((e) => e.type !== 'navigate')

  const brief = useQuery({
    queryKey: ['jarvis-brief', lastToolId ?? ''],
    queryFn: () => api<JarvisBrief>('/jarvis/brief'),
    refetchInterval: 30_000,
    retry: false,
  })

  const onCall = async () => {
    try {
      let s: JarvisStatus | undefined = status
      if (!s?.bot.exists) {
        s = await api<JarvisStatus>('/jarvis/setup', { method: 'POST' })
        refetchStatus()
      }
      if (!s.live.configured) {
        toast(t('page.addVoiceKeyFirst'))
        setSettingsOpen(true)
        return
      }
      openDock('call')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('page.couldNotCall'))
    }
  }

  const clock = new Date(now).toLocaleTimeString(intlLocale(locale), { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  const cards = brief.data?.cards ?? []
  const half = Math.ceil(cards.length / 2)

  const cardEls = (list: typeof cards) =>
    list.map((c) => (
      <div key={c.key} className={cn(panel, 'animate-in fade-in slide-in-from-bottom-2 duration-500', TONE[c.tone])}>
        <div className="text-[11px] tracking-widest text-white/50 uppercase">{c.label}</div>
        <div className="text-4xl leading-tight font-light tabular-nums">{c.value}</div>
        <div className="text-xs text-white/60">{c.hint}</div>
      </div>
    ))

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col overflow-y-auto rounded-[14px] bg-[#030612] text-white"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 65% 55% at 50% 42%, rgba(34,211,238,0.16), transparent 68%), radial-gradient(ellipse 50% 45% at 15% 85%, rgba(139,92,246,0.14), transparent 70%), linear-gradient(rgba(34,211,238,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.05) 1px, transparent 1px)',
        backgroundSize: '100% 100%, 100% 100%, 36px 36px, 36px 36px',
      }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{ backgroundImage: 'repeating-linear-gradient(0deg, rgba(165,243,252,0.05) 0 1px, transparent 1px 4px)' }}
      />
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="jarvis-scanline h-36 w-full bg-gradient-to-b from-transparent via-cyan-400/[0.07] to-transparent" />
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-3">
        <span className="absolute top-0 left-0 h-5 w-5 border-t border-l border-cyan-400/35" />
        <span className="absolute top-0 right-0 h-5 w-5 border-t border-r border-cyan-400/35" />
        <span className="absolute bottom-0 left-0 h-5 w-5 border-b border-l border-cyan-400/35" />
        <span className="absolute right-0 bottom-0 h-5 w-5 border-r border-b border-cyan-400/35" />
      </div>
      <div className="relative grid flex-1 grid-cols-1 items-center gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)] lg:p-6">
        <div className="order-2 space-y-3 lg:order-1">{cardEls(cards.slice(0, half))}</div>

        <div className="order-1 flex flex-col items-center gap-3 lg:order-2">
          <div className="relative aspect-square" style={{ width: 'min(66vh, 600px, 100%)' }}>
            <svg aria-hidden viewBox="0 0 400 400" className="jarvis-spin-slow pointer-events-none absolute -inset-3 size-[calc(100%+1.5rem)] opacity-40">
              <circle cx="200" cy="200" r="192" fill="none" stroke="rgba(34,211,238,0.22)" strokeWidth="1" strokeDasharray="3 9" />
              <path d="M 200 6 A 194 194 0 0 1 258 15" fill="none" stroke="rgba(103,232,249,0.8)" strokeWidth="2" strokeLinecap="round" />
              <path d="M 200 394 A 194 194 0 0 1 142 385" fill="none" stroke="rgba(168,85,247,0.75)" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <JarvisOrb state={orbState} getLevel={getLevel} interactive />
          </div>
          <div className="bg-gradient-to-b from-white via-cyan-100 to-cyan-300/80 bg-clip-text font-mono text-2xl font-light tracking-[0.22em] text-transparent tabular-nums drop-shadow-[0_0_12px_rgba(34,211,238,0.45)]">{clock}</div>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onCall}
              className="group relative inline-flex items-center gap-2 overflow-hidden rounded-full bg-gradient-to-r from-cyan-300 via-cyan-400 to-sky-400 px-6 py-2.5 text-sm font-semibold text-[#030712] shadow-[0_0_34px_rgba(34,211,238,0.6)] transition hover:scale-105 hover:shadow-[0_0_46px_rgba(34,211,238,0.85)]"
            >
              <span aria-hidden className="jarvis-shimmer-beam pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
              <Phone className="relative size-4" /> <span className="relative">{t('page.callJarvis')}</span>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-2 rounded-full border border-cyan-300/25 bg-white/[0.04] px-4 py-2.5 text-sm text-cyan-50/90 backdrop-blur-md transition hover:border-cyan-300/50 hover:bg-cyan-400/15"
            >
              <Settings2 className="size-4" /> {t('page.settings')}
            </button>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-cyan-100/75">
              <Mic className="size-3.5 text-cyan-300" /> {t('page.voiceReactive')}
              <Switch checked={micFx} onCheckedChange={setMicFx} />
            </label>
          </div>
        </div>

        <div className="order-3 space-y-3">
          {cardEls(cards.slice(half))}
          {brief.data?.spoken && (
            <div className={panel}>
              <div className="mb-1 text-[11px] tracking-widest text-white/50 uppercase">{t('page.summary')}</div>
              <Typewriter text={brief.data.spoken} />
            </div>
          )}
          {transcript.length > 0 && (
            <div className={panel}>
              <div className="mb-2 text-[11px] tracking-widest text-white/50 uppercase">
                {call ? t('page.conversationOnCall') : t('page.conversation')}
              </div>
              <ul className="max-h-64 space-y-1.5 overflow-y-auto text-xs leading-snug">
                {transcript.slice(-12).map((l) => (
                  <li key={l.id} className={cn('animate-in fade-in duration-500', l.role === 'user' ? 'text-white/60' : 'text-cyan-50')}>
                    <span className="mr-1 text-[10px] tracking-widest uppercase opacity-60">{l.role === 'user' ? t('page.you') : 'Jarvis'}</span>
                    {l.text.length > 220 ? `${l.text.slice(0, 220)}…` : l.text}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className={panel}>
            <div className="mb-2 text-[11px] tracking-widest text-white/50 uppercase">{t('page.activity')}</div>
            {feed.length === 0 ? (
              <p className="text-xs text-white/40">{t('page.noActivity')}</p>
            ) : (
              <ul className="max-h-56 space-y-1.5 overflow-y-auto">
                {feed.slice(0, 12).map((e) => (
                  <li key={e.id} className="flex items-baseline justify-between gap-3 text-xs animate-in fade-in duration-500">
                    <span className={cn('truncate text-cyan-100/90', e.type === 'tool' && !e.ok && 'text-rose-300')}>{eventText(e, locale)}</span>
                    <span className="shrink-0 text-white/40">{rel(e.at, now, locale)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
      <JarvisSettings open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  )
}
