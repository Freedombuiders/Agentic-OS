import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ChevronDown, Loader2, MessageSquare, Mic, MicOff, Phone, PhoneOff, Radio, Sparkles } from 'lucide-react'
import type { JarvisBrief } from '@aios/shared'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { jarvisI18n } from '@/i18n/jarvis'
import { JarvisOrb, type OrbState } from './orb/jarvis-orb'
import { useJarvis } from './jarvis-context'

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

const STATE_ACCENT: Record<OrbState, { aura: string; badge: string; dot: string; bar: string }> = {
  offline: {
    aura: 'rgba(100,116,139,0.14)',
    badge: 'border-slate-400/25 bg-slate-500/10 text-slate-300',
    dot: 'bg-slate-400',
    bar: 'bg-slate-400/70',
  },
  idle: {
    aura: 'rgba(34,211,238,0.2)',
    badge: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-200 shadow-[0_0_18px_-4px_rgba(34,211,238,0.45)]',
    dot: 'bg-cyan-300',
    bar: 'bg-cyan-300',
  },
  listening: {
    aura: 'rgba(45,212,191,0.26)',
    badge: 'border-teal-300/40 bg-teal-400/15 text-teal-100 shadow-[0_0_22px_-4px_rgba(45,212,191,0.6)]',
    dot: 'bg-emerald-300',
    bar: 'bg-teal-300',
  },
  thinking: {
    aura: 'rgba(245,158,11,0.24)',
    badge: 'border-amber-400/40 bg-amber-400/15 text-amber-100 shadow-[0_0_22px_-4px_rgba(245,158,11,0.55)]',
    dot: 'bg-amber-300',
    bar: 'bg-amber-300',
  },
  speaking: {
    aura: 'rgba(168,85,247,0.28)',
    badge: 'border-fuchsia-400/40 bg-violet-500/15 text-cyan-100 shadow-[0_0_24px_-4px_rgba(168,85,247,0.65)]',
    dot: 'bg-fuchsia-300',
    bar: 'bg-gradient-to-t from-cyan-300 to-fuchsia-400',
  },
}

const EQ_DELAYS = ['0ms', '160ms', '320ms', '110ms', '260ms'] as const
const EQ_HEIGHTS = ['h-2', 'h-3', 'h-3.5', 'h-2.5', 'h-2'] as const

function MiniWaveform({ active, barClass }: { active: boolean; barClass: string }) {
  return (
    <span aria-hidden className="inline-flex h-3.5 items-end gap-[2px]">
      {EQ_DELAYS.map((delay, i) => (
        <span
          key={delay}
          style={{ animationDelay: delay }}
          className={cn(
            'w-[2px] rounded-full transition-opacity duration-300',
            EQ_HEIGHTS[i],
            barClass,
            active ? 'jarvis-eq-bar opacity-95' : 'scale-y-50 opacity-45',
          )}
        />
      ))}
    </span>
  )
}

function HudCornerBrackets() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-2.5 z-0">
      <span className="absolute top-0 left-0 h-4 w-4 border-t border-l border-cyan-400/35" />
      <span className="absolute top-0 right-0 h-4 w-4 border-t border-r border-cyan-400/35" />
      <span className="absolute bottom-0 left-0 h-4 w-4 border-b border-l border-cyan-400/35" />
      <span className="absolute right-0 bottom-0 h-4 w-4 border-r border-b border-cyan-400/35" />
    </div>
  )
}

function RoundBtn({ onClick, label, children, className, disabled }: { onClick: () => void; label: string; children: React.ReactNode; className?: string; disabled?: boolean }) {
  return (
    <div className="flex w-16 flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        className={cn(
          'grid size-12 place-items-center rounded-full border border-cyan-300/20 bg-white/[0.06] text-cyan-50/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-md transition duration-200 hover:scale-105 hover:border-cyan-300/45 hover:bg-cyan-400/15 hover:shadow-[0_0_20px_-4px_rgba(34,211,238,0.45)] active:scale-95 disabled:opacity-40 disabled:hover:scale-100',
          className,
        )}
      >
        {children}
      </button>
      <span className="text-[10.5px] font-medium tracking-wide text-cyan-100/55">{label}</span>
    </div>
  )
}

/**
 * Tab Call của thanh Jarvis: sân khấu hologram toàn phần với quả cầu 3D đầy đủ chi tiết,
 * vòng hào quang HUD, đường quét laser, thẻ phụ đề kính mờ và nút gọi phát sáng đa lớp.
 */
export function JarvisCallScreen({ callSrc, emptyText, dragging }: { callSrc: string; emptyText: string; dragging: boolean }) {
  const t = jarvisI18n.useT()
  const { status, statusError, call, onCall, transcript, orbState, getLevel, events, live } = useJarvis()
  const [drawer, setDrawer] = useState(false)
  const [drawerEver, setDrawerEver] = useState(false)
  const openDrawer = () => {
    setDrawer(true)
    setDrawerEver(true)
  }

  const ownCall = live.phase === 'connecting' || live.phase === 'live'
  const genbotCall = onCall && !ownCall
  const wrongBot = genbotCall && !!call && !call.isJarvis
  const brief = useQuery({ queryKey: ['jarvis-brief'], queryFn: () => api<JarvisBrief>('/jarvis/brief'), staleTime: 60_000, enabled: !ownCall })

  const lastTool = events.find((e) => e.type === 'tool')
  const recentTool = lastTool?.type === 'tool' && Date.now() - Date.parse(lastTool.at) < 12_000 ? lastTool : null
  const lastUser = [...transcript].reverse().find((l) => l.role === 'user')
  const lastBot = [...transcript].reverse().find((l) => l.role !== 'user')

  const provider = status?.live.provider
  const providerLabel = provider === 'gemini' ? 'Gemini Live' : provider === 'openai' ? 'GPT-Live' : 'Live'
  const ready = !!status?.bot.id && !!status?.live.configured && !statusError
  const accent = STATE_ACCENT[orbState]
  const liveWave = orbState === 'speaking' || orbState === 'listening' || orbState === 'thinking' || ownCall || genbotCall

  const statusText =
    live.phase === 'connecting'
      ? t('call.status.connecting')
      : live.phase === 'live'
        ? t('call.status.live', { time: mmss(live.seconds) })
        : genbotCall
          ? t('call.status.genbotCall')
          : statusError
            ? t('call.status.offline')
            : t('call.status.ready')

  const onCallClick = () => {
    if (provider === 'gemini') return openDrawer()
    void live.start()
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#030612] text-white">
      {/* 1. Nền không gian hologram đa tầng: aurora theo trạng thái + lưới tọa độ + scanline */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 transition-opacity duration-700"
        style={{
          background: `radial-gradient(ellipse 85% 60% at 50% 38%, ${accent.aura}, transparent 68%), radial-gradient(ellipse 65% 45% at 20% 85%, rgba(99,102,241,0.14), transparent 70%), radial-gradient(ellipse 60% 40% at 85% 15%, rgba(6,182,212,0.12), transparent 65%)`,
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-65"
        style={{
          backgroundImage:
            'linear-gradient(rgba(34,211,238,0.065) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.065) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
          maskImage: 'radial-gradient(ellipse at 50% 40%, #000 28%, transparent 78%)',
        }}
      />
      {/* Đường vân CRT siêu mảnh */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{ backgroundImage: 'repeating-linear-gradient(0deg, rgba(165,243,252,0.06) 0 1px, transparent 1px 4px)' }}
      />
      {/* Tia quét laser ngang chạy mượt */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="jarvis-scanline h-28 w-full bg-gradient-to-b from-transparent via-cyan-400/[0.08] to-transparent" />
      </div>
      <HudCornerBrackets />

      {/* 2. Dòng telemetry trên cùng */}
      <div className="relative z-10 flex shrink-0 items-center justify-between gap-2 px-4 pt-3.5 text-[11px]">
        <span className="inline-flex min-w-0 items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-950/40 px-2.5 py-1 font-mono tracking-wider text-cyan-100/90 backdrop-blur-md">
          <span className="relative flex size-2 shrink-0">
            {(ownCall || genbotCall || !statusError) && (
              <span className={cn('absolute inset-0 animate-ping rounded-full opacity-60', ownCall || genbotCall ? 'bg-emerald-400' : 'bg-cyan-400')} />
            )}
            <span className={cn('relative size-2 rounded-full', ownCall || genbotCall ? 'bg-emerald-400' : statusError ? 'bg-slate-500' : 'bg-cyan-300')} />
          </span>
          <span className="truncate">{statusText}</span>
        </span>

        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-cyan-300/20 bg-white/[0.04] px-2.5 py-1 font-mono text-[10.5px] text-cyan-100/70 backdrop-blur-md">
          <Radio className="size-3 text-cyan-300/80" />
          {providerLabel}
        </span>
      </div>

      {wrongBot && (
        <div className="relative z-10 mx-4 mt-2 rounded-xl border border-amber-400/30 bg-amber-500/15 px-3 py-1.5 text-xs text-amber-100 backdrop-blur-md">
          {t('call.wrongBotPrefix')}
          <b>{call?.botName ?? t('call.anotherBot')}</b>
          {t('call.wrongBotSuffix')}
        </div>
      )}

      {/* 3. Sân khấu trung tâm: quả cầu hologram toàn phần + vòng ngoài SVG quay ngược chiều */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-4 py-1">
        <div className="relative flex aspect-square w-full max-w-[330px] shrink items-center justify-center">
          {/* Vòng SVG HUD tinh xảo bao quanh canvas */}
          <svg aria-hidden viewBox="0 0 400 400" className="jarvis-spin-slow pointer-events-none absolute -inset-3 size-[calc(100%+1.5rem)] opacity-45">
            <circle cx="200" cy="200" r="192" fill="none" stroke="rgba(34,211,238,0.22)" strokeWidth="1" strokeDasharray="3 9" />
            <path d="M 200 6 A 194 194 0 0 1 258 15" fill="none" stroke="rgba(103,232,249,0.75)" strokeWidth="2" strokeLinecap="round" />
            <path d="M 200 394 A 194 194 0 0 1 142 385" fill="none" stroke="rgba(168,85,247,0.7)" strokeWidth="2" strokeLinecap="round" />
            <circle cx="258" cy="15" r="2.5" fill="#67e8f9" />
            <circle cx="142" cy="385" r="2.5" fill="#c084fc" />
          </svg>
          <svg aria-hidden viewBox="0 0 400 400" className="jarvis-spin-rev pointer-events-none absolute -inset-1 size-[calc(100%+0.5rem)] opacity-35">
            <circle cx="200" cy="200" r="184" fill="none" stroke="rgba(56,189,248,0.2)" strokeWidth="1" strokeDasharray="24 14 4 14" />
          </svg>

          <JarvisOrb state={orbState} getLevel={getLevel} hideLabel interactive />
        </div>

        {/* Tên & nhãn trạng thái hologram */}
        <div className="mt-1 flex flex-col items-center">
          <div className="bg-gradient-to-b from-white via-cyan-100 to-cyan-300/90 bg-clip-text text-[22px] font-semibold tracking-[0.38em] text-transparent drop-shadow-[0_0_16px_rgba(34,211,238,0.5)]">
            JARVIS
          </div>
          <div className={cn('mt-1.5 inline-flex items-center gap-2 rounded-full border px-3 py-0.5 font-mono text-[10px] tracking-[0.26em] uppercase backdrop-blur-md transition-colors duration-500', accent.badge)}>
            <span className={cn('size-1.5 rounded-full', accent.dot, liveWave && 'animate-pulse')} />
            <span>{t(`orb.${orbState}`)}</span>
            <MiniWaveform active={liveWave} barClass={accent.bar} />
          </div>
        </div>

        {/* Bước tool đang chạy */}
        <div className="mt-2.5 h-7">
          {(recentTool || live.phase === 'connecting') && (
            <div
              key={recentTool?.id ?? 'connecting'}
              className="relative flex max-w-[330px] items-center gap-2 overflow-hidden truncate rounded-full border border-amber-400/35 bg-amber-400/10 px-3 py-1 text-[11px] text-amber-100 shadow-[0_0_20px_-6px_rgba(245,158,11,0.6)] backdrop-blur-md animate-in fade-in slide-in-from-bottom-1 duration-300"
            >
              <span aria-hidden className="jarvis-shimmer-beam pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-amber-200/20 to-transparent" />
              <Loader2 className="relative size-3 shrink-0 animate-spin text-amber-300" />
              <span className="relative truncate">{recentTool ? `${recentTool.label}${recentTool.summary ? ` · ${recentTool.summary}` : ''}` : t('call.openingLine')}</span>
            </div>
          )}
        </div>
      </div>

      {/* 4. Khung kính mờ phụ đề / tóm tắt nhanh */}
      <div className="relative z-10 mx-3.5 mb-3 shrink-0">
        <div className="relative min-h-[84px] overflow-hidden rounded-2xl border border-cyan-400/20 bg-gradient-to-b from-cyan-950/35 to-[#060d1c]/80 px-4 py-3 text-[13px] leading-relaxed shadow-[0_8px_32px_-12px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(103,232,249,0.2)] backdrop-blur-md">
          <span aria-hidden className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/60 to-transparent" />
          <div className="space-y-1.5">
            {ownCall ? (
              <>
                {live.heard && (
                  <p className="text-white/65 animate-in fade-in duration-200">
                    <span className="mr-1.5 font-mono text-[9.5px] tracking-[0.2em] text-white/45 uppercase">{t('call.speakerYou')}</span>
                    {live.heard}
                  </p>
                )}
                {live.caption ? (
                  <p className="text-cyan-50">
                    <span className="mr-1.5 font-mono text-[9.5px] tracking-[0.2em] text-cyan-300 uppercase">JARVIS</span>
                    {live.caption}
                  </p>
                ) : (
                  !live.heard && live.phase === 'live' && <p className="text-cyan-100/50">{t('call.listeningHint')}</p>
                )}
              </>
            ) : genbotCall && (lastUser || lastBot) ? (
              <>
                {lastUser && (
                  <p className="text-white/65">
                    <span className="mr-1.5 font-mono text-[9.5px] tracking-[0.2em] text-white/45 uppercase">{t('call.speakerYou')}</span>
                    {lastUser.text}
                  </p>
                )}
                {lastBot && (!lastUser || lastBot.at >= lastUser.at) && (
                  <p className="line-clamp-4 text-cyan-50">
                    <span className="mr-1.5 font-mono text-[9.5px] tracking-[0.2em] text-cyan-300 uppercase">JARVIS</span>
                    {lastBot.text}
                  </p>
                )}
              </>
            ) : live.error ? (
              <div className="space-y-1.5">
                <p className="text-rose-200">{live.error}</p>
                {live.fallback && (
                  <button type="button" onClick={openDrawer} className="text-xs text-cyan-300 underline-offset-2 hover:underline">
                    {t('call.fallbackBtn')}
                  </button>
                )}
              </div>
            ) : !ready ? (
              <p className="text-white/65">
                {statusError ? t('call.genbotNotRunning') : t('call.needsVoiceKey')}{' '}
                <Link to="/jarvis" className="text-cyan-300 underline-offset-2 hover:underline">
                  {t('call.openSettings')}
                </Link>
              </p>
            ) : (
              <>
                {brief.data?.spoken && (
                  <p className="text-cyan-50/90">
                    <Sparkles className="mr-1.5 inline size-3.5 -translate-y-px text-cyan-300 drop-shadow-[0_0_6px_rgba(34,211,238,0.8)]" />
                    {brief.data.spoken}
                  </p>
                )}
                <p className="text-[11.5px] text-cyan-100/45">{t('call.readyHint')}</p>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 5. Dock điều khiển phát sáng đa lớp */}
      <div className="relative z-10 flex shrink-0 items-start justify-center gap-6 border-t border-cyan-400/15 bg-gradient-to-t from-[#02050d] via-[#040917]/90 to-transparent px-4 pt-3.5 pb-4">
        {ownCall ? (
          <>
            <RoundBtn
              onClick={live.toggleMute}
              label={live.muted ? t('call.unmute') : t('call.mute')}
              disabled={live.phase !== 'live'}
              className={live.muted ? 'border-white/70 bg-white text-[#05070d] hover:bg-white/90' : undefined}
            >
              {live.muted ? <MicOff className="size-5" /> : <Mic className="size-5" />}
            </RoundBtn>
            <div className="flex w-20 flex-col items-center gap-1.5">
              <div className="relative">
                <span aria-hidden className="jarvis-sonar pointer-events-none absolute inset-0 rounded-full border border-rose-400/50" />
                <button
                  type="button"
                  onClick={live.end}
                  aria-label={t('call.endCallAria')}
                  className="relative grid size-16 place-items-center rounded-full bg-gradient-to-br from-rose-400 via-rose-500 to-red-600 text-white shadow-[0_0_36px_rgba(244,63,94,0.6),inset_0_1px_1px_rgba(255,255,255,0.4)] transition hover:scale-105 active:scale-95"
                >
                  {live.phase === 'connecting' ? <Loader2 className="size-6 animate-spin" /> : <PhoneOff className="size-6" />}
                </button>
              </div>
              <span className="text-[10.5px] font-medium text-rose-200/80">{live.phase === 'connecting' ? t('call.cancel') : t('call.end')}</span>
            </div>
            <RoundBtn onClick={openDrawer} label={t('call.chat')}>
              <MessageSquare className="size-5" />
            </RoundBtn>
          </>
        ) : (
          <>
            <RoundBtn onClick={openDrawer} label={t('call.chat')}>
              <MessageSquare className="size-5" />
            </RoundBtn>
            <div className="flex w-24 flex-col items-center gap-1.5">
              <div className="relative flex items-center justify-center">
                {ready && !genbotCall && (
                  <>
                    <span aria-hidden className="jarvis-sonar pointer-events-none absolute inset-0 rounded-full border border-cyan-300/60" />
                    <span aria-hidden className="jarvis-sonar-delay pointer-events-none absolute inset-0 rounded-full border border-sky-400/45" />
                    <span
                      aria-hidden
                      className="jarvis-spin-slow pointer-events-none absolute -inset-1.5 rounded-full opacity-85 blur-[1px]"
                      style={{ background: 'conic-gradient(from 0deg, rgba(34,211,238,0.85), rgba(168,85,247,0.65), transparent 55%, rgba(56,189,248,0.85))' }}
                    />
                  </>
                )}
                <button
                  type="button"
                  onClick={onCallClick}
                  disabled={!ready || genbotCall}
                  aria-label={t('call.callJarvis')}
                  className="group relative grid size-16 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-cyan-200 via-cyan-400 to-sky-500 text-[#030712] shadow-[0_0_40px_rgba(34,211,238,0.65),inset_0_2px_2px_rgba(255,255,255,0.65)] transition duration-200 hover:scale-105 hover:shadow-[0_0_52px_rgba(34,211,238,0.85)] active:scale-95 disabled:opacity-40 disabled:hover:scale-100"
                >
                  <span aria-hidden className="jarvis-shimmer-beam pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
                  <Phone className="relative size-6 transition-transform duration-200 group-hover:rotate-[-10deg]" />
                </button>
              </div>
              <span className="text-[10.5px] font-medium tracking-wide text-cyan-100/85">{t('call.callJarvis')}</span>
            </div>
            <div className="w-16" />
          </>
        )}
      </div>

      {/* Ngăn kéo: chat GenBot của Jarvis (lịch sử, gõ chữ, gọi Gemini Live) */}
      {drawerEver && (
        <div
          className={cn(
            'absolute inset-x-0 bottom-0 top-[18%] z-20 flex flex-col overflow-hidden rounded-t-2xl border-t bg-background text-foreground shadow-2xl transition-transform duration-300',
            drawer ? 'translate-y-0' : 'pointer-events-none translate-y-full',
          )}
        >
          <button type="button" onClick={() => setDrawer(false)} className="flex shrink-0 items-center justify-between border-b px-4 py-2 text-left text-sm font-medium hover:bg-muted/50">
            <span>
              {t('call.genbotChat')} <span className="font-normal text-muted-foreground">· Jarvis</span>
            </span>
            <ChevronDown className="size-4 text-muted-foreground" />
          </button>
          <div className="min-h-0 flex-1">
            {callSrc ? (
              <iframe title={t('call.iframeTitle')} src={callSrc} className={cn('size-full border-0', dragging && 'pointer-events-none')} allow="microphone; autoplay; clipboard-read; clipboard-write" />
            ) : (
              <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">{emptyText}</div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
