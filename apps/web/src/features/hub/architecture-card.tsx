import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Folder, Maximize2, Minimize2, Minus, Pause, Play, Plus, Users } from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { intlLocale, useLocale } from '@/lib/i18n'
import { useSystemSummary } from '@/lib/system-summary'
import { hubI18n } from '@/i18n/hub'
import { TeamFilter } from './team-filter'
import { useBotTeam } from './use-bot-team'
import { FOUNDER, liveDepartments, type DiagramAgent } from './architecture-data'
import { pickVi, type OsTemplate } from './os-template'
import { useGenbotBots, type GenbotBot } from '@/features/genbot/bots-api'
import { useFolders, useTree } from '@/features/brain/brain-api'
import type { McOverview } from '@/features/mission-control/types'
import { Logo } from './brand-logos'
import { BotChatSheet } from '@/features/bot-city/bot-chat-sheet'
import { AgentHoverCard, type HoverAgent } from './agent-hover-card'
import type { BotState } from '@/features/bot-city/model'

// Fixed canvas (px). Every box is placed absolutely; connectors are drawn in one SVG on top of the same grid.
const W = 1280
const TITLE_H = 132 // headline band above the diagram (like the reference shorts)
const COLS = [260, 520, 780]
const CW = 240
const ROW_GAP = 22
const ROW0 = 330
const CX = COLS.map((x) => x + CW / 2) // 380, 640, 900

/** Card height from what it lists: header + one 35px line per agent (+N more line is shorter) + [BW] a row of screen chips. */
const MODULES_H = 34
const cardH = (agents: DiagramAgent[], extra = 0) => Math.max(150, 62 + extra + agents.reduce((h, a) => h + (a.kind === 'more' ? 31 : 35), 0))

/** Grid maths for the departments, 3 per row, each row as tall as its tallest card. The bottom block never rises above
 *  y=850 so the left-side loop (errors box) stays connected. */
function layoutFor(depts: DiagramAgent[][], extra: number[] = []) {
  const n = depts.length
  const rows = Math.max(1, Math.ceil(n / 3))
  const rowH = Array.from({ length: rows }, (_, r) => Math.max(150, ...depts.slice(r * 3, r * 3 + 3).map((d, k) => cardH(d, extra[r * 3 + k] ?? 0))))
  const rowTop = rowH.map((_, r) => ROW0 + rowH.slice(0, r).reduce((a, b) => a + b + ROW_GAP, 0))
  const pos = Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / 3)
    const col = n === 1 ? 1 : n === 2 ? i * 2 : i % 3
    return { x: COLS[col], y: rowTop[row], h: rowH[row], col, row }
  })
  const colBottom = [0, 1, 2].map((c) => {
    const last = pos.filter((p) => p.col === c).pop()
    return last ? last.y + last.h : ROW0 + rowH[0]
  })
  const gridBottom = rowTop[rows - 1] + rowH[rows - 1]
  const B1 = Math.max(gridBottom, 830) + 20
  const B2 = B1 + 130
  const H = B2 + 228
  return { rows, pos, colBottom, B1, B2, H }
}
type Layout = ReturnType<typeof layoutFor>

const Tile = Logo

function Abs({ x, y, w, h, className, children }: { x: number; y: number; w: number; h?: number; className?: string; children: ReactNode }) {
  const style: CSSProperties = { left: x, top: y, width: w, height: h }
  return <div className={cn('absolute', className)} style={style}>{children}</div>
}

const LIGHT = 'rounded-[14px] border bg-card shadow-xs'
const DARK = 'rounded-[14px] bg-ink-tile text-white shadow-sm'
const LABEL = 'font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground'

function IconRow({ icons, size = 20 }: { icons: string[]; size?: number }) {
  return <div className="flex flex-wrap items-center gap-1.5">{icons.map((k, i) => <Tile key={k + i} k={k} size={size} />)}</div>
}

function Cylinder({ tone }: { tone: 'green' | 'purple' }) {
  const body = tone === 'green' ? 'bg-emerald-500' : 'bg-violet-500'
  const top = tone === 'green' ? 'bg-emerald-300' : 'bg-violet-300'
  const mid = tone === 'green' ? 'border-emerald-300/70' : 'border-violet-300/70'
  return (
    <div className="relative h-[66px] w-[82px] flex-none">
      <div className={cn('absolute inset-x-0 top-[10px] bottom-0 rounded-b-[41px] rounded-t-[41px]', body)} />
      <div className={cn('absolute inset-x-0 top-[26px] h-[14px] rounded-[50%] border-b-2', mid)} />
      <div className={cn('absolute inset-x-0 top-[40px] h-[14px] rounded-[50%] border-b-2', mid)} />
      <div className={cn('absolute inset-x-0 top-0 h-[22px] rounded-[50%]', top)} />
    </div>
  )
}

function SqlBox({ sql }: { sql: OsTemplate['sql'] }) {
  return (
    <div className={cn(LIGHT, 'flex h-full flex-col gap-2 p-3')}>
      <div className={LABEL}>SQL · {sql.file}</div>
      <div className="flex items-center gap-3">
        <Cylinder tone="green" />
        <div className="min-w-0 text-[12px] leading-tight">
          <div className="font-mono font-semibold">{sql.file}</div>
          <div className="mt-0.5 flex items-center gap-1 text-muted-foreground"><Tile k="sqlite" size={14} />SQLite</div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-x-1.5 gap-y-1">
        {sql.tables.slice(0, 6).map((t) => (
          <div key={t.name} className="flex items-center justify-between gap-1 rounded-[6px] bg-inner px-1.5 py-[2px] font-mono text-[9px]">
            <span className="truncate">{t.name}</span>{t.n && <span className="text-muted-foreground">{t.n}</span>}
          </div>
        ))}
      </div>
    </div>
  )
}

const GRAPH_NODES: [number, number][] = [[14, 30], [48, 12], [86, 34], [124, 14], [160, 36], [196, 18], [70, 52], [142, 54]]
const GRAPH_LINKS: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [1, 6], [2, 6], [3, 7], [4, 7], [6, 7]]

function LiveBrainBox() {
  const locale = useLocale()
  const tr = hubI18n.useT()
  const folders = useFolders()
  const vault = folders.data?.find((f) => f.id === 'chinh' && f.isVault) ?? folders.data?.[0]
  const tree = useTree(vault?.id ?? null)
  const dirs = (tree.data ?? []).filter((n) => n.type === 'dir').map((n) => n.name)
  return (
    <BrainBox
      vault={vault?.name ?? tr('arch.brainVaultFallback')}
      notes={vault ? tr('arch.notesCount', { count: vault.docs.toLocaleString(intlLocale(locale)) }) : tr('arch.notesFallback')}
      folders={dirs.length ? dirs : FOUNDER.brain.folders}
    />
  )
}

function LiveKnowledge() {
  const { data } = useFolders()
  return data?.some((f) => f.id === 'chinh' && f.isVault)
    ? '0 COMPASS · 1 INBOX · 2 REFINE · 3 CORE · 4 LAUNCH · 5 EQUIP · 6 BUSINESS BRAIN'
    : data?.map((f) => f.name).join(' · ') || '—'
}

function StatusTerminal({ command, rows }: { command: string; rows: { k: string; v: string; hot?: boolean }[] }) {
  return (
    <div className={cn(DARK, 'h-full p-4 font-mono text-[12px] leading-[1.7]')}>
      <div className="mb-2 flex gap-1.5">
        <span className="size-2 rounded-full bg-red-400" /><span className="size-2 rounded-full bg-amber-400" /><span className="size-2 rounded-full bg-emerald-400" />
      </div>
      <div>{command}</div>
      {rows.slice(0, 6).map((r) => (
        <div key={r.k} className={cn('flex justify-between gap-3', r.hot ? 'text-orange-300' : 'text-white/80')}>
          <span className="truncate">{r.k}</span><span className="shrink-0 tabular-nums">{r.v}</span>
        </div>
      ))}
      <span className="arch-cursor inline-block h-[13px] w-[7px] translate-y-[2px] bg-white/80" />
    </div>
  )
}

function LiveStatusBox({ bots }: { bots: GenbotBot[] }) {
  const locale = useLocale()
  const tr = hubI18n.useT()
  const sys = useSystemSummary()
  const overview = useQuery({
    queryKey: ['mission-control', '7'],
    queryFn: () => api<McOverview>('/mission-control/overview?days=7'),
    refetchInterval: 30_000,
  })
  const d = overview.data
  const loc = intlLocale(locale)
  const fmtNum = (n: number) => n.toLocaleString(loc)
  const fmtVnd = (n: number) => `${Math.round(n).toLocaleString(loc)} ₫`

  const linked = bots.filter((b) => b.linked).length
  const needReply = d ? (d.care.byStatus.find((s) => s.status === 'reply')?.n ?? sys.zalo.needReply) : sys.zalo.needReply
  const threads = d?.care.threads ?? 0
  const socialViews = d?.social.platforms.reduce((a, p) => a + p.views, 0) ?? 0
  const needsReview = (d?.care.needsHuman ?? 0) + sys.tasks.needsApproval
  const overdueVnd = d?.receivables?.overdueVnd ?? 0
  const receivablesVnd = d?.receivables?.totalVnd ?? 0

  const lastRow = overdueVnd > 0
    ? { k: tr('arch.term.receivablesOverdue'), v: fmtVnd(overdueVnd), hot: true }
    : needsReview > 0
      ? { k: tr('arch.term.needsReview'), v: fmtNum(needsReview), hot: true }
      : receivablesVnd > 0
        ? { k: tr('arch.term.receivablesDue'), v: fmtVnd(receivablesVnd) }
        : { k: tr('arch.term.needsReview'), v: d ? '0' : '—' }

  const rows = [
    { k: tr('arch.term.botsLinked'), v: bots.length ? `${fmtNum(linked)} / ${fmtNum(bots.length)}` : '—' },
    { k: tr('arch.term.botRuns7d'), v: d ? fmtNum(d.ai.runsInPeriod) : '—' },
    { k: tr('arch.term.zaloNeedReply'), v: d ? (threads ? `${fmtNum(needReply)} / ${fmtNum(threads)}` : fmtNum(needReply)) : (needReply ? fmtNum(needReply) : '—'), hot: needReply > 0 },
    { k: tr('arch.term.socialViews7d'), v: d ? fmtNum(socialViews) : '—' },
    { k: tr('arch.term.brainNotes'), v: d ? fmtNum(d.brain.notes) : '—' },
    lastRow,
  ]

  return <StatusTerminal command={FOUNDER.status.command} rows={rows} />
}

function BrainBox({ vault, notes, folders }: { vault: string; notes: string; folders: string[] }) {
  const tr = hubI18n.useT()
  const names = folders.slice(0, 11)
  return (
    <div className={cn(LIGHT, 'flex h-full flex-col gap-2 p-3')}>
      <div className={LABEL}>{tr('arch.brainLabel')}</div>
      <div className="flex items-center gap-2.5">
        <Tile k="obsidian" size={30} />
        <div className="min-w-0 text-[12px] leading-tight">
          <div className="truncate font-semibold">{vault}</div>
          <div className="mt-0.5 text-muted-foreground">{notes} · [[wikilinks]]</div>
        </div>
      </div>
      <div className="flex flex-col gap-[3px] rounded-[8px] bg-inner px-2 py-1.5 font-mono text-[10px]">
        {names.map((n) => (
          <div key={n} className="flex items-center gap-1.5"><Folder className="size-3 flex-none text-violet-500" /><span className="truncate">{n}</span></div>
        ))}
      </div>
      {names.length <= 8 && <svg viewBox="0 0 210 66" className="mt-auto h-[56px] w-full" aria-hidden>
        {GRAPH_LINKS.map(([a, b], i) => <line key={i} x1={GRAPH_NODES[a][0]} y1={GRAPH_NODES[a][1]} x2={GRAPH_NODES[b][0]} y2={GRAPH_NODES[b][1]} className="stroke-violet-400/60" strokeWidth={1} />)}
        {GRAPH_NODES.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 4 : 3} className="fill-violet-500" />)}
      </svg>}
    </div>
  )
}

function Server({ title, rows }: { title: string; rows: string[] }) {
  return (
    <div className="h-full">
      <div className={cn(LABEL, 'mb-1.5')}>{title}</div>
      <div className="flex flex-col gap-1.5">
        {rows.map((r) => (
          <div key={r} className={cn(DARK, 'flex h-[34px] items-center gap-2 rounded-[8px] px-2.5')}>
            <span className="arch-blink size-1.5 rounded-full bg-emerald-400" />
            <span className="arch-blink size-1.5 rounded-full bg-amber-400 [animation-delay:.5s]" />
            <span className="arch-blink size-1.5 rounded-full bg-violet-400 [animation-delay:1s]" />
            <span className="ml-1 truncate font-mono text-[10.5px] text-white/70">{r}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// Connectors. Solid = ink, purple dashed = data/observability loop, orange dashed = servers + human handoff loop.
function Wires({ svgRef, lay, platforms }: { svgRef: React.RefObject<SVGSVGElement | null>; lay: Layout; platforms: number }) {
  const { B1, B2, H, pos, colBottom } = lay
  const activeColumns = pos.filter((p) => !p.row).map((p) => CX[p.col])
  const platX = Array.from({ length: platforms }, (_, i) => 290 + i * ((990 - 290) / Math.max(1, platforms - 1)))
  const ink = 'text-foreground/70'
  const vio = 'text-violet-400'
  const org = 'text-orange-400'
  const len = (d: string) => {
    let x = 0, y = 0, t = 0
    for (const m of d.matchAll(/([MHV])\s*(-?\d+(?:\.\d+)?)(?:[ ,]+(-?\d+(?:\.\d+)?))?/g)) {
      const v = +m[2]
      if (m[1] === 'M') { x = v; y = +m[3]; continue }
      if (m[1] === 'H') { t += Math.abs(v - x); x = v } else { t += Math.abs(v - y); y = v }
    }
    return Math.max(t, 30)
  }
  // Dots travel from the path start to its end (the real flow direction); rev adds one going back.
  const L = (cls: string, d: string, extra?: { dash?: boolean; arrow?: boolean; dot?: boolean; n?: number; rev?: boolean; still?: boolean }) => {
    const id = `arch-p-${d.replace(/\s+/g, '-')}`
    const kind = cls.includes('violet') ? 'v' : cls.includes('orange') ? 'o' : 'i'
    const dotCls = cls === 'text-wire' ? 'text-blue-500' : cls
    const l = len(d)
    const dur = Math.min(8, 2.5 + l / 90)
    const n = extra?.still ? 0 : extra?.n ?? (l > 200 ? 2 : 1)
    return (
      <g key={id}>
        <path
          id={id}
          d={d}
          className={cls}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.4}
          vectorEffect="non-scaling-stroke"
          strokeDasharray={extra?.dash ? '5 4' : undefined}
          markerEnd={extra?.arrow ? `url(#arr-${kind})` : undefined}
          markerStart={extra?.dot ? `url(#dot-${kind})` : undefined}
        />
        {Array.from({ length: n }, (_, i) => (
          <circle key={i} r={3.2} className={dotCls} fill="currentColor">
            <animateMotion dur={`${dur}s`} begin={`-${((i + (l % 3) / 3) * dur) / n}s`} repeatCount="indefinite" rotate="auto">
              <mpath href={`#${id}`} />
            </animateMotion>
          </circle>
        ))}
        {extra?.rev && (
          <circle r={3.2} className={dotCls} fill="currentColor">
            <animateMotion dur={`${dur}s`} begin={`-${dur / 3}s`} repeatCount="indefinite" keyPoints="1;0" keyTimes="0;1" calcMode="linear">
              <mpath href={`#${id}`} />
            </animateMotion>
          </circle>
        )}
      </g>
    )
  }
  const arrowMarker = (id: string, cls: string) => (
    <marker id={`arr-${id}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse" className={cls}>
      <path d="M1 1 L9 5 L1 9 z" fill="currentColor" />
    </marker>
  )
  const dotMarker = (id: string, cls: string) => (
    <marker id={`dot-${id}`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" className={cls}>
      <circle cx="5" cy="5" r="3.5" fill="currentColor" />
    </marker>
  )
  const srvMid = [96 + 70, 270 + 70, 440 + 70, 610 + 70]
  return (
    <svg ref={svgRef} width={W} height={H} className="pointer-events-none absolute top-0 left-0" aria-hidden>
      <defs>
        {arrowMarker('i', ink)}{arrowMarker('v', vio)}{arrowMarker('o', org)}
        {dotMarker('i', ink)}{dotMarker('v', vio)}{dotMarker('o', org)}
      </defs>
      {/* top bus + edge drops */}
      {L('text-wire', 'M126 12 H1154')}
      {L('text-wire', 'M126 12 V96', { arrow: true })}
      {L('text-wire', 'M1154 12 V96', { arrow: true })}
      {platX.map((x) => L('text-wire', `M${x} 12 V30`, { still: true }))}
      {/* icons → three boxes */}
      {L(ink, 'M640 66 V82')}
      {L(ink, `M${CX[0]} 82 H${CX[2]}`)}
      {CX.map((x) => L(ink, `M${x} 82 V96`, { arrow: true }))}
      {/* three boxes → team box */}
      {L(ink, 'M380 176 V198 H540 V222', { arrow: true, dot: true })}
      {L(ink, 'M640 176 V222', { arrow: true, dot: true })}
      {L(ink, 'M900 176 V198 H740 V222', { arrow: true, dot: true })}
      {/* team box → cards */}
      {!!pos.length && L(ink, 'M640 292 V312')}
      {pos.length > 1 && L(ink, `M${CX[0]} 312 H${CX[2]}`)}
      {activeColumns.map((x) => L(ink, `M${x} 312 V${ROW0}`, { arrow: true }))}
      {/* row → next row (only where a card sits below) */}
      {pos.filter((p) => p.row > 0).map((p) => L(ink, `M${CX[p.col]} ${p.y - ROW_GAP} V${p.y}`, { arrow: true, dot: true }))}
      {/* last cards → bottom */}
      {pos.length > 1 && L(ink, `M445 ${colBottom[0]} V${B1}`, { arrow: true, dot: true })}
      {pos.length > 1 && L(ink, `M835 ${colBottom[2]} V${B1}`, { arrow: true, dot: true })}
      {pos.length === 1 && L(ink, `M640 ${colBottom[1]} V${B1 - 10} H445 V${B1}`, { arrow: true })}
      {pos.length === 1 && L(ink, `M640 ${B1 - 10} H835 V${B1}`, { arrow: true })}
      {L(vio, `M445 ${B2} V${B1 + 100}`, { arrow: true, dash: true })}
      {L(org, `M835 ${B2} V${B1 + 100}`, { arrow: true, dash: true })}
      {/* purple loop: data & observability → left column → top */}
      {L(vio, `M260 ${B1 + 50} H248 V135 H260`, { dash: true, arrow: true })}
      {L(vio, 'M236 196 H248', { dash: true, dot: true })}
      {L(vio, 'M236 480 H248', { dash: true, dot: true })}
      {L(vio, 'M236 745 H248', { dash: true, dot: true })}
      {/* SQL + Brain → knowledge layer */}
      {L(vio, 'M248 196 V88 H1000 V96', { dash: true, arrow: true, n: 2 })}
      {/* orange loop: servers ↔ teams ↔ human handoff */}
      {L(org, `M1020 ${B1 + 50} H1032 V135`, { dash: true, n: 3, rev: true })}
      {L(org, `M860 257 H1032`, { dash: true, dot: true, rev: true })}
      {pos.filter((p) => p.col === 2).map((p) => L(org, `M1020 ${p.y + Math.min(100, p.h / 2)} H1032`, { dash: true, dot: true }))}
      {srvMid.map((y) => L(org, `M1032 ${y} H1044`, { dash: true, arrow: true, rev: true, n: 1 }))}
    </svg>
  )
}

const STYLE = `
@keyframes archPulse{0%,100%{box-shadow:0 0 0 0 rgba(167,139,250,.0)}50%{box-shadow:0 0 0 6px rgba(167,139,250,.28)}}
@keyframes archBlink{0%,100%{opacity:1}50%{opacity:.25}}
@keyframes archCursor{0%,49%{opacity:1}50%,100%{opacity:0}}
.arch-pulse{animation:archPulse 2.6s ease-in-out infinite}
.arch-blink{animation:archBlink 1.8s ease-in-out infinite}
.arch-cursor{animation:archCursor 1s steps(1) infinite}
.arch-paused .arch-pulse,.arch-paused .arch-blink,.arch-paused .arch-cursor{animation-play-state:paused}
`
const MIN = 0.2
const MAX = 3
const clampS = (v: number) => Math.max(MIN, Math.min(MAX, v))

/** Canvas kiểu Figma: kéo / cuộn hai ngón để di chuyển, pinch hoặc ⌘/Ctrl + cuộn để phóng to quanh con trỏ. */
export function ArchitectureCard({ template = FOUNDER, actions, bare }: { template?: OsTemplate; actions?: ReactNode; bare?: boolean }) {
  const locale = useLocale()
  const tr = hubI18n.useT()
  const live = !!template.live
  const botsQ = useGenbotBots(live ? 30_000 : false)
  const team = useBotTeam(live ? botsQ.data : undefined)
  const { selected, bots } = team
  const depts = live ? liveDepartments(bots) : []
  const drivers = new Set(bots.map((b) => b.driverKind))
  const tpl = live ? {
    ...template, depts,
    platforms: [...template.platforms, ...(drivers.has('codex') ? ['openai'] : []), ...(drivers.has('claudeAgent') ? ['claude'] : [])],
  } : template
  const message = botsQ.isError ? tr('arch.loadError') : botsQ.isPending ? tr('arch.loading') : !bots.length ? tr('arch.noBots') : null
  // Bấm một bot GenBot thật trên sơ đồ → mở khung chat với bot đó (dùng chung khung chat của Bot City).
  const [chatId, setChatId] = useState<string | null>(null)
  const chatBot = (botsQ.data ?? []).find((b) => b.id === chatId)
  const chatState: BotState | null = chatBot ? { bot: chatBot, status: 'idle', current: null, tasks: [], thread: null, activity: null } : null
  // Thẻ hover: bot làm gì, skills, kết nối. Trễ một nhịp để lướt chuột qua không bật lung tung.
  const [hover, setHover] = useState<{ agent: HoverAgent; rect: DOMRect } | null>(null)
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showHover = (agent: HoverAgent, el: HTMLElement) => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current)
    if (drag.current) return
    hoverTimer.current = setTimeout(() => setHover({ agent, rect: el.getBoundingClientRect() }), 180)
  }
  const hideHover = () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current)
    setHover(null)
  }
  useEffect(() => () => { if (hoverTimer.current) clearTimeout(hoverTimer.current) }, [])
  const openChat = (id: string) => {
    hideHover()
    // Khung chat nằm ngoài vùng full screen nên phải thoát full screen trước, không thì không thấy.
    if (document.fullscreenElement) void document.exitFullscreen()
    setChatId(id)
  }
  const deptAgents: DiagramAgent[][] = live ? depts.map((d) => d.members) : template.depts.map((d) => {
    const shown: DiagramAgent[] = d.agents.slice(0, 6).map((a) => ({ kind: 'mock', ...a }))
    const extra = Math.max(d.count, d.agents.length) - shown.length
    return extra > 0 ? [...shown, { kind: 'more', n: extra }] : shown
  })
  const lay = layoutFor(deptAgents, tpl.depts.map((d) => (d.modules?.length ? MODULES_H : 0)))
  const H = TITLE_H + lay.H
  const total = deptAgents.flat().reduce((n, a) => n + (a.kind === 'more' ? a.n : 1), 0)
  const tplName = live && selected ? selected.label : pickVi(locale, tpl.name, tpl.nameVi)
  const headline = live && message && !bots.length ? message : pickVi(locale, tpl.headline, tpl.headlineVi).replace('{n}', String(total))
  const viewRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const secRef = useRef<HTMLElement>(null)
  const [full, setFull] = useState(false) // real fullscreen or overlay fallback
  const [pct, setPct] = useState(100)
  const [isFit, setIsFit] = useState(true)
  const [focusTeam, setFocusTeam] = useState(!!selected && live)
  const [paused, setPaused] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  // Vị trí canvas giữ trong ref, ghi thẳng vào style để kéo/zoom không render lại cả sơ đồ.
  const t = useRef({ s: 1, x: 0, y: 0 })
  const fitRef = useRef(true)

  // will-change chỉ bật lúc đang kéo/zoom cho mượt; dừng tay thì tắt để trình duyệt vẽ lại chữ sắc nét ở mức zoom mới
  // (để nguyên will-change thì chữ bị phóng từ ảnh 100% nên mờ).
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null)
  const apply = useCallback(() => {
    const c = canvasRef.current
    if (c) {
      c.style.transform = `translate(${t.current.x}px, ${t.current.y}px) scale(${t.current.s})`
      c.style.willChange = 'transform'
      if (settle.current) clearTimeout(settle.current)
      settle.current = setTimeout(() => { if (canvasRef.current) canvasRef.current.style.willChange = 'auto' }, 150)
    }
    setPct(Math.round(t.current.s * 100))
  }, [])
  useEffect(() => () => { if (settle.current) clearTimeout(settle.current) }, [])

  const teamWidth = CW + (Math.min(3, lay.pos.length) - 1) * (COLS[1] - COLS[0])
  const teamHeight = lay.pos.length ? Math.max(...lay.colBottom) - ROW0 : 0
  const fitNow = useCallback(() => {
    const el = viewRef.current
    if (!el) return
    const vw = el.clientWidth, vh = el.clientHeight
    const focus = focusTeam && teamHeight > 0
    const width = focus ? teamWidth : W
    const height = focus ? teamHeight : H
    const s = clampS(Math.min(vw / width, (focus ? vh - 48 : vh) / height, focus ? 1.6 : MAX) * 0.96)
    const y = (vh - height * s) / 2 - (focus ? (TITLE_H + ROW0) * s : 0)
    t.current = { s, x: (vw - W * s) / 2, y }
    fitRef.current = true
    setIsFit(true)
    apply()
  }, [apply, H, focusTeam, teamHeight, teamWidth])

  /** Phóng to/thu nhỏ quanh điểm (px, py) tính trong khung nhìn. */
  const zoomAt = useCallback((next: number, px: number, py: number) => {
    const { s, x, y } = t.current
    const ns = clampS(next)
    t.current = { s: ns, x: px - ((px - x) / s) * ns, y: py - ((py - y) / s) * ns }
    fitRef.current = false
    setIsFit(false)
    apply()
  }, [apply])

  const panBy = useCallback((dx: number, dy: number) => {
    t.current = { ...t.current, x: t.current.x + dx, y: t.current.y + dy }
    fitRef.current = false
    setIsFit(false)
    apply()
  }, [apply])

  // Vừa khung lúc đầu và khi khung đổi cỡ (nếu đang ở chế độ Fit).
  useLayoutEffect(() => {
    const el = viewRef.current
    if (!el) return
    const ro = new ResizeObserver(() => { if (fitRef.current) fitNow() })
    ro.observe(el)
    fitNow()
    return () => ro.disconnect()
  }, [fitNow])

  // Cuộn: pinch / ⌘ / Ctrl = zoom quanh con trỏ; còn lại = di chuyển canvas.
  useEffect(() => {
    const el = viewRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      setHover(null)
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) zoomAt(t.current.s * Math.exp(-Math.max(-50, Math.min(50, e.deltaY)) * 0.01), e.clientX - r.left, e.clientY - r.top)
      else panBy(-e.deltaX, -e.deltaY)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt, panBy])

  // Kéo để di chuyển
  const drag = useRef<{ x: number; y: number } | null>(null)
  const [grabbing, setGrabbing] = useState(false)

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    if (paused) svg.pauseAnimations(); else svg.unpauseAnimations()
  }, [paused])

  // Fullscreen: native API on the whole card (toolbar included); fixed overlay when unavailable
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
    if (!el) return
    zoomAt(t.current.s * f, el.clientWidth / 2, el.clientHeight / 2)
  }
  const zoom = !isFit ? 'free' : focusTeam && teamHeight ? 'team' : 'fit'
  function fitView(team: boolean) {
    if (focusTeam === team) fitNow()
    else setFocusTeam(team)
  }
  const scale = pct / 100

  return (
    <section ref={secRef} className={cn('border bg-card shadow-xs', full ? 'fixed inset-0 z-50 flex flex-col rounded-none bg-background' : 'rounded-[14px]', paused && 'arch-paused')}>
      <style>{STYLE}</style>
      <div className="flex flex-wrap items-start justify-between gap-2 p-4 pb-3">
        <div className={cn(bare && !full && 'hidden')}>
          {live ? (
            <TeamFilter team={team} onChange={(id) => { fitView(!!id); hideHover() }} />
          ) : (
            <>
              <h2 className="text-[15px] font-semibold">{tplName}</h2>
              <p className="mt-0.5 text-[13px] text-muted-foreground">{pickVi(locale, tpl.pitch, tpl.pitchVi)}</p>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {actions}
          <span className="rounded-full border border-tint-border bg-tint px-2.5 py-0.5 text-[11px] font-medium text-tint-foreground">
            {live ? message ?? tr('arch.badgeLive', { linked: bots.filter((b) => b.linked).length, total }) : tr('arch.badgeTemplate')}
          </span>
          <div className="flex items-center gap-0.5 rounded-[10px] border bg-muted p-[3px] text-[12px]">
            <button type="button" aria-label={tr('arch.zoomOut')} onClick={() => step(1 / 1.2)} className="flex size-6 items-center justify-center rounded-[7px] hover:bg-card"><Minus className="size-3.5" /></button>
            <span className="w-10 text-center tabular-nums text-muted-foreground">{Math.round(scale * 100)}%</span>
            <button type="button" aria-label={tr('arch.zoomIn')} onClick={() => step(1.2)} className="flex size-6 items-center justify-center rounded-[7px] hover:bg-card"><Plus className="size-3.5" /></button>
            {live && !!bots.length && (
              <button type="button" aria-label={tr('arch.focusTeam')} title={tr('arch.focusTeam')} aria-pressed={zoom === 'team'} onClick={() => fitView(true)}
                className={cn('flex size-6 items-center justify-center rounded-[7px]', zoom === 'team' ? 'bg-card shadow-xs' : 'hover:bg-card')}>
                <Users className="size-3.5" />
              </button>
            )}
            <button type="button" onClick={() => fitView(false)} className={cn('h-6 rounded-[7px] px-2 font-medium', zoom === 'fit' ? 'bg-card shadow-xs' : 'hover:bg-card')}>{tr('arch.fit')}</button>
            <button type="button" aria-label={paused ? tr('arch.playMotion') : tr('arch.pauseMotion')} onClick={() => setPaused((p) => !p)} className="flex size-6 items-center justify-center rounded-[7px] hover:bg-card">
              {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
            </button>
            <button type="button" aria-label={full ? tr('arch.exitFull') : tr('arch.fullScreen')} onClick={toggleFull} className="flex size-6 items-center justify-center rounded-[7px] hover:bg-card">
              {full ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
            </button>
          </div>
        </div>
      </div>
      <div
        ref={viewRef}
        className={cn(
          full ? 'min-h-0 flex-1' : 'h-[78vh] min-h-[520px]',
          'relative touch-none overflow-hidden border-t bg-muted/40 select-none',
          grabbing ? 'cursor-grabbing' : 'cursor-grab',
        )}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          if ((e.target as HTMLElement).closest('[data-bot]')) return // bấm bot = mở chat, không kéo canvas
          hideHover()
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
        onDoubleClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          zoomAt(t.current.s * (e.shiftKey ? 1 / 1.6 : 1.6), e.clientX - r.left, e.clientY - r.top)
        }}
      >
        <span className="pointer-events-none absolute bottom-2 left-3 z-10 rounded-md bg-card/80 px-2 py-0.5 text-[11px] text-muted-foreground backdrop-blur">
          {tr('arch.hint')}
        </span>
        <div ref={canvasRef} className={cn('absolute top-0 left-0 origin-top-left', zoom === 'team' && 'invisible')} style={{ width: W, height: H }}>
          {/* headline band, like the reference shorts */}
          <div className="absolute top-0 left-0 flex items-start justify-between gap-6 px-6 pt-7" style={{ width: W, height: TITLE_H }}>
            <h3 className="max-w-[1000px] text-[46px] leading-[1.05] font-extrabold tracking-[-0.02em] uppercase">{headline}</h3>
            <div className="flex flex-none items-center gap-2 pt-1 text-[13px] font-semibold text-muted-foreground">
              <span className="flex size-6 items-center justify-center rounded-[7px] bg-brand-tile text-[10px] font-bold text-brand-tile-foreground">MA</span>
              MyAgenticOS
            </div>
          </div>
          <div className="absolute left-0" style={{ top: TITLE_H, width: W, height: lay.H }}>
          <Wires svgRef={svgRef} lay={lay} platforms={tpl.platforms.length} />

          {/* platforms */}
          {tpl.platforms.map((k, i) => (
            <div key={k + i} className="absolute" style={{ left: 290 + i * (700 / Math.max(1, tpl.platforms.length - 1)) - 18, top: 30 }}>
              <div className="rounded-[10px] border bg-card p-[3px] shadow-xs"><Tile k={k} size={30} /></div>
            </div>
          ))}

          {/* left column: DATA = SQL + Brain */}
          <Abs x={16} y={96} w={220} h={200}><SqlBox sql={tpl.sql} /></Abs>
          <Abs x={16} y={316} w={220} h={330}>
            {live ? (
              <LiveBrainBox />
            ) : (
              <BrainBox
                vault={pickVi(locale, tpl.brain.vault, tpl.brain.vaultVi)}
                notes={pickVi(locale, tpl.brain.notes, tpl.brain.notesVi)}
                folders={tpl.brain.folders}
              />
            )}
          </Abs>
          <Abs x={16} y={670} w={220} h={150} className={cn(LIGHT, 'p-3')}>
            <div className={LABEL}>{tr('arch.errors')}</div>
            <div className="mt-2 flex flex-col gap-1.5">
              {tpl.errors.map((e) => (
                <div key={e.label} className={cn(DARK, 'flex h-[30px] items-center justify-between rounded-full px-3')}>
                  <span className="font-mono text-[11px]">{pickVi(locale, e.label, e.labelVi)}</span>
                  <Tile k={e.icon} size={18} />
                </div>
              ))}
            </div>
          </Abs>

          {/* right column servers */}
          {tpl.servers.slice(0, 4).map((sv, i) => {
            const srvTitle = pickVi(locale, sv.title, sv.titleVi)
            return (
              <Abs key={sv.title} x={1044} y={96 + i * 170} w={220} h={150}>
                <Server title={live && i === 0 && bots.length ? tr('arch.serverBots', { title: srvTitle, count: bots.length }) : srvTitle} rows={sv.rows} />
              </Abs>
            )
          })}

          {/* middle top */}
          <Abs x={260} y={96} w={240} h={80} className={cn(LIGHT, 'p-3')}>
            <div className={LABEL}>{tr('arch.systemOfRecord')}</div>
            <div className="mt-2.5"><IconRow icons={tpl.systemOfRecord} /></div>
          </Abs>
          <Abs x={520} y={96} w={240} h={80} className={cn(LIGHT, 'p-3')}>
            <div className={LABEL}>{tr('arch.ownerInput')}</div>
            <div className="mt-2.5"><IconRow icons={tpl.ownerInput} /></div>
          </Abs>
          <Abs x={780} y={96} w={240} h={80} className={cn(DARK, 'p-3')}>
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-white/60">{tr('arch.knowledgeLayer')}</div>
            <div className="mt-1 font-mono text-[9.5px] leading-[1.5] text-violet-200">{live ? <LiveKnowledge /> : tpl.knowledgePaths.join(' ')}</div>
          </Abs>

          {/* team box */}
          <Abs x={420} y={222} w={440} h={70} className={cn(DARK, 'arch-pulse flex flex-col items-center justify-center gap-2 rounded-[18px]')}>
            <div className="max-w-[400px] truncate text-[12px] font-bold uppercase tracking-[0.1em]">{tplName}</div>
            <div className="flex gap-2">{tpl.centerApps.map((k) => <Tile key={k} k={k} size={22} />)}</div>
          </Abs>

          {/* department cards */}
          {tpl.depts.map((d, i) => {
            const p = lay.pos[i]
            const agents = deptAgents[i]
            const deptTitle = pickVi(locale, d.title, d.vi)
            const deptSub = locale === 'vi'
              ? [d.group ? pickVi(locale, d.group, d.groupVi) : undefined, pickVi(locale, d.tagline, d.taglineVi)].filter(Boolean).join(' · ')
              : [d.group, !live && d.vi, d.tagline].filter(Boolean).join(' · ')
            return (
              <Abs key={d.id} x={zoom === 'team' && tpl.depts.length === 2 ? 390 + i * 260 : p.x} y={p.y} w={CW} h={p.h} className={cn(LIGHT, 'flex flex-col p-3', zoom === 'team' && 'visible')}>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="truncate text-[14px] font-bold">{deptTitle}</h3>
                  <span className="whitespace-nowrap text-[10px] text-muted-foreground">
                    {tr('arch.agentsCount', { n: agents.reduce((n, a) => n + (a.kind === 'more' ? a.n : 1), 0) })}
                  </span>
                </div>
                <p className="mb-1.5 truncate text-[10px] text-muted-foreground">{deptSub}</p>
                <div className="flex flex-col gap-[3px]">
                  {agents.map((a, k) => {
                    if (a.kind === 'more') {
                      return (
                        <div key={k} className="rounded-[8px] border border-dashed px-2 py-[7px] text-[10.5px] font-medium text-muted-foreground">
                          {tr('arch.moreAgents', { n: a.n })}
                        </div>
                      )
                    }
                    if (a.kind === 'real') {
                      return (
                        <button
                          key={a.id}
                          type="button"
                          data-bot={a.id}
                          title={tr('arch.chatWith', { name: a.name })}
                          onClick={() => openChat(a.id)}
                          onMouseEnter={(e) => showHover(a, e.currentTarget)}
                          onMouseLeave={hideHover}
                          onDoubleClick={(e) => e.stopPropagation()}
                          className="flex w-full cursor-pointer items-center gap-2 rounded-[8px] bg-inner px-1.5 py-[3px] text-left ring-violet-500 transition-shadow hover:ring-1"
                        >
                          <span className="flex size-[15px] flex-none items-center justify-center rounded-[5px] text-[8px] font-bold text-white" style={{ background: a.color || '#8E5060' }}>{a.name.charAt(0).toUpperCase()}</span>
                          <div className="min-w-0 flex-1 leading-[1.2]">
                            <div className="flex items-center gap-1 text-[11px] font-bold">
                              <span className="truncate">{a.name}</span>
                              <span className={cn('size-1.5 flex-none rounded-full', a.linked ? 'bg-emerald-500' : 'bg-muted-foreground/40')} title={a.linked ? tr('arch.linked') : tr('arch.statusNotLinked')} />
                              <span className={a.linked ? 'sr-only' : 'flex-none text-[8px] font-semibold text-muted-foreground'}>
                                {a.linked ? tr('arch.linked') : tr('arch.statusNotLinked')}
                              </span>
                              {a.manager && (
                                <span className="ml-auto truncate text-[9px] font-medium text-muted-foreground">
                                  ↑ {a.manager === 'Chủ doanh nghiệp' ? tr('arch.owner') : a.manager}
                                </span>
                              )}
                            </div>
                            <div className="truncate text-[9.5px] text-muted-foreground">{a.title || a.desc || tr('hover.genbotAgent')}</div>
                          </div>
                        </button>
                      )
                    }
                    return (
                      <div
                        key={a.name + k}
                        onMouseEnter={(e) => showHover(a, e.currentTarget)}
                        onMouseLeave={hideHover}
                        className="flex cursor-help items-center gap-2 rounded-[8px] bg-inner px-1.5 py-[3px] ring-violet-400 transition-shadow hover:ring-1"
                      >
                        <span className="flex flex-none -space-x-1">
                          <Tile k={a.icons[0]} size={15} />
                          <Tile k={a.icons[1]} size={15} />
                        </span>
                        <div className="min-w-0 leading-[1.2]">
                          <div className="flex items-center gap-1 text-[11px] font-bold">
                            <span className="truncate">{pickVi(locale, a.name, a.nameVi)}</span>
                          </div>
                          <div className="truncate text-[9.5px] text-muted-foreground">{pickVi(locale, a.desc, a.descVi)}</div>
                        </div>
                      </div>
                    )
                  })}
                </div>
                {!!d.modules?.length && (
                  // [BW] Màn hình thật của phòng: bấm là mở đúng trang trong hệ thống.
                  <div className="mt-auto flex flex-wrap gap-1 border-t border-dashed pt-1.5">
                    {d.modules.map((m) => (
                      <Link
                        key={m.to}
                        to={m.to}
                        data-bot
                        onDoubleClick={(e) => e.stopPropagation()}
                        className="rounded-full border bg-card px-2 py-[2px] text-[9.5px] font-semibold text-violet-700 transition-colors hover:border-violet-400 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-950/40"
                      >
                        {pickVi(locale, m.label, m.labelVi)} →
                      </Link>
                    ))}
                  </div>
                )}
              </Abs>
            )
          })}

          {/* bottom left */}
          <Abs x={260} y={lay.B1} w={370} h={100} className={cn(LIGHT, 'p-3')}>
            <div className={LABEL}>{tr('arch.observability')}</div>
            <div className="mt-2.5"><IconRow icons={tpl.observability} size={24} /></div>
          </Abs>
          <Abs x={260} y={lay.B2} w={370} h={205}>
            {live ? (
              <LiveStatusBox bots={bots} />
            ) : (
              <StatusTerminal
                command={tpl.status.command}
                rows={tpl.status.rows.slice(0, 6).map((r) => ({
                  k: pickVi(locale, r.k, r.kVi),
                  v: pickVi(locale, r.v, r.vVi),
                  hot: r.hot,
                }))}
              />
            )}
          </Abs>

          {/* bottom right */}
          <Abs x={650} y={lay.B1} w={370} h={100} className={cn(LIGHT, 'p-3')}>
            <div className={LABEL}>{tr('arch.handoff')}</div>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {tpl.handoff.slice(0, 3).map((c, i) => {
                const cTitle = pickVi(locale, c.title, c.titleVi)
                const cSub = c.sub ? pickVi(locale, c.sub, c.subVi) : ''
                return (
                  <div key={c.title}>
                    <div className={cn('text-[11px] font-bold', i === 0 ? 'text-orange-500' : i === 1 ? 'text-violet-600 dark:text-violet-300' : 'text-emerald-600 dark:text-emerald-400')}>
                      {cTitle}{cSub && <span className="font-medium"> ({cSub})</span>}
                    </div>
                    <div className="mt-1.5"><IconRow icons={c.icons} size={24} /></div>
                  </div>
                )
              })}
            </div>
          </Abs>
          <Abs x={650} y={lay.B2} w={370} h={205} className={cn(LIGHT, 'p-3')}>
            <div className={LABEL}>{tr('arch.interrupts')}</div>
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
              {tpl.interrupts.slice(0, 8).map((it) => (
                <div key={it.label} className="flex items-center justify-between gap-1.5 rounded-[8px] bg-inner px-2 py-1.5">
                  <div className="min-w-0 text-[10px] font-bold leading-tight">{pickVi(locale, it.label, it.labelVi)}</div>
                  <div className="flex flex-none gap-1"><Tile k={it.icons[0]} size={14} /><Tile k={it.icons[1]} size={14} /></div>
                </div>
              ))}
            </div>
          </Abs>
          </div>
        </div>
      </div>
      {hover && <AgentHoverCard agent={hover.agent} rect={hover.rect} />}
      {live && <BotChatSheet state={chatState} onClose={() => setChatId(null)} />}
    </section>
  )
}
