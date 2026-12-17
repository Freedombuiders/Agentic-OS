import { VoiceWaves } from './voice-stage'
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Activity, AudioLines, Bot, Clapperboard, FileText, Headphones, MessageCircle, Mic, Phone, Settings2, Sparkles, TrendingUp } from 'lucide-react'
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

const icons: Record<string, typeof Bot> = {
  care: Headphones, sales: TrendingUp, content: FileText, tasks: Bot, studio: Clapperboard,
}
const panel = 'rounded-2xl border border-white/10 bg-white/[0.035] p-4 text-sm leading-relaxed text-slate-200'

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
  const state = t(`orb.${orbState}`)
  return (
    <div className="voice-stage flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto rounded-2xl">
      <header className="voice-header flex items-center justify-between gap-2 px-7 pt-6">
        <div className="flex items-center gap-3">
          <AudioLines className="size-7 text-cyan-300" />
          <h1 className="text-2xl font-semibold tracking-tight">Jarvis</h1>
          <span role="status" className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1 text-xs text-slate-200">
            <span className={cn('size-1.5 rounded-full', orbState === 'offline' ? 'bg-slate-400' : 'bg-emerald-300 shadow-[0_0_8px_#61ffd2]')} />
            {state}
          </span>
        </div>
        <div className="flex items-center gap-4 text-slate-300">
          <time className="voice-time font-mono text-xs tabular-nums">{clock}</time>
          <button onClick={() => setSettingsOpen(true)} aria-label={t('page.settings')} className="flex h-10 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 text-sm hover:bg-white/10">
            <Settings2 className="size-4" /><span className="voice-extra">{t('page.settings')}</span>
          </button>
        </div>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center py-3">
        <div className="voice-sky relative grid w-full place-items-center">
          <VoiceWaves getLevel={getLevel} />
          <div className="relative aspect-square w-[min(88cqw,clamp(280px,42vh,510px))]">
            <JarvisOrb state={orbState} getLevel={getLevel} hideLabel interactive />
          </div>
        </div>
        <div className="relative mt-2 flex items-center justify-center gap-3">
          <button onClick={onCall} className="inline-flex h-12 items-center gap-2.5 rounded-full bg-gradient-to-r from-cyan-200 to-sky-300 px-7 text-sm font-semibold text-slate-950 shadow-[0_4px_32px_#38bdf840] hover:brightness-110">
            <Phone className="size-4" />{t('page.callJarvis')}
          </button>
          <button onClick={() => openDock('chat')} className="inline-flex h-12 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-6 text-sm font-medium hover:bg-white/10">
            <MessageCircle className="size-4" />{t('call.chat')}
          </button>
        </div>
        <label className="mt-4 inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
          <Mic className="size-3.5" />{t('page.voiceReactive')}
          <Switch aria-label={t('page.voiceReactive')} checked={micFx} onCheckedChange={setMicFx} className="data-[state=checked]:bg-sky-500" />
        </label>
      </div>
      <div className="voice-footer mx-auto grid w-full max-w-[1500px] gap-3 p-6">
        {cards.length > 0 && (
          <div className="voice-metrics overflow-hidden rounded-2xl border border-white/10">
            {cards.map(c => {
              const Icon = icons[c.key] ?? Activity
              return (
                <article key={c.key} className="flex flex-col">
                  <div className="flex flex-1 items-start gap-2 text-xs font-medium text-slate-300">
                    <Icon className={cn('size-4 shrink-0', TONE[c.tone])} />{c.label}
                  </div>
                  <div className={cn('my-1.5 text-3xl font-medium tabular-nums', c.tone !== 'ok' && TONE[c.tone])}>{c.value}</div>
                  <div className="text-xs text-slate-400">{c.hint}</div>
                </article>
              )
            })}
          </div>
        )}
        <div className="voice-details">
          {brief.data?.spoken && (
            <div className={panel}>
              <h2 className="mb-1.5 flex items-center gap-2 font-medium text-violet-200"><Sparkles className="size-4" />{t('page.summary')}</h2>
              {brief.data.spoken}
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
            <h2 className="mb-1.5 flex items-center gap-2 font-medium text-sky-200"><Activity className="size-4" />{t('page.activity')}</h2>
            {feed.length === 0 ? (
              <p className="text-xs text-slate-400">{t('page.noActivity')}</p>
            ) : (
              <ul className="max-h-56 space-y-1.5 overflow-y-auto">
                {feed.slice(0, 12).map((e) => (
                  <li key={e.id} className="flex items-baseline justify-between gap-3 text-xs animate-in fade-in duration-500">
                    <span className={cn('truncate text-cyan-100/90', e.type === 'tool' && !e.ok && 'text-rose-300')}>{eventText(e, locale)}</span>
                    <span className="shrink-0 text-slate-400">{rel(e.at, now, locale)}</span>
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
