// Thành phần hiển thị của Tổng quan kênh: KPI, thanh, lưới giờ vàng, thẻ bài, nhãn kết luận.
import { useId, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, Play } from 'lucide-react'
import type { ChannelDashboard, ChannelKpi, PillarVerdict } from '@aios/shared'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { fmtCompact, fmtInt, fmtDateTime } from './marketing-api'
import { GradeBadge } from './post-ui'

const nf1 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })
export const dec1 = (n: number | null | undefined) => (n === null || n === undefined ? '—' : nf1.format(n))
export const pct1 = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${nf1.format(n)}%`)
export const mult = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `×${nf1.format(n)}`)

export function SectionCard({ title, description, children, className = '', action }: { title: string; description?: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return (
    <Card className={`min-w-0 ${className}`}>
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0"><CardTitle>{title}</CardTitle>{description ? <CardDescription>{description}</CardDescription> : null}</div>
          {action}
        </div>
      </CardHeader>
      <CardContent className="min-w-0">{children}</CardContent>
    </Card>
  )
}

export const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>

// ── KPI ───────────────────────────────────────────────────────────────

export function Sparkline({ data, className = '' }: { data: number[]; className?: string }) {
  const gid = useId()
  if (data.length < 2) return <div className={`h-8 ${className}`} aria-hidden />
  const min = Math.min(...data), max = Math.max(...data)
  const span = max - min || 1
  const pts = data.map((v, i) => [(i / (data.length - 1)) * 100, 28 - ((v - min) / span) * 24 - 2] as const)
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  return (
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" className={`h-8 w-full text-primary ${className}`} aria-hidden>
      <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity="0.25" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
      <polygon points={`0,28 ${line} 100,28`} fill={`url(#${gid})`} />
      <polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  )
}

function kpiValue(k: ChannelKpi): string {
  if (k.value === null) return '—'
  if (k.unit === 'pct') return pct1(k.value)
  if (k.unit === 'permille') return `${dec1(k.value)}‰`
  return k.key === 'commentsPerPost' ? dec1(k.value) : fmtCompact(k.value)
}
function deltaText(k: ChannelKpi): string | null {
  if (k.delta === null) return null
  const a = Math.abs(k.delta)
  if (k.deltaUnit === 'pct') return `${nf1.format(a)}%`
  return `${nf1.format(a)} ${k.unit === 'permille' ? '‰' : 'điểm'}`
}

export function KpiCard({ k, hint }: { k: ChannelKpi; hint?: string }) {
  const dt = deltaText(k)
  const up = (k.delta ?? 0) >= 0
  const flat = k.delta !== null && Math.abs(k.delta) < 0.05
  const net = k.key === 'followers' && k.extra !== null ? `${k.extra >= 0 ? '+' : '−'}${fmtInt(Math.abs(k.extra))} ròng` : null
  return (
    <Card size="sm" className="min-w-0">
      <CardContent className="space-y-1.5">
        <div className="truncate text-xs text-muted-foreground">{k.label}</div>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-2xl font-semibold tabular-nums leading-tight">{kpiValue(k)}</span>
          {net ? <span className="text-xs font-medium text-muted-foreground">{net}</span> : null}
        </div>
        <div className="min-h-4 text-xs">
          {dt === null ? <span className="text-muted-foreground" title="Kỳ trước chưa đủ số để so sánh">{k.value === null ? 'Chưa có số' : 'Chưa đủ số để so kỳ trước'}</span> : flat ? <span className="text-muted-foreground">Không đổi so kỳ trước</span> : (
            <span className={`inline-flex items-center gap-0.5 font-medium ${up ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
              {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
              <span className="sr-only">{up ? 'Tăng' : 'Giảm'}</span>{dt}
              <span className="ml-1 font-normal text-muted-foreground">so kỳ trước</span>
            </span>
          )}
        </div>
        {hint ? <div className="text-[11px] text-muted-foreground">{hint}</div> : null}
        <Sparkline data={k.spark} />
      </CardContent>
    </Card>
  )
}

// ── thanh ngang ───────────────────────────────────────────────────────

export function BarRow({ label, value, valueText, ratio, faded, note, strong }: { label: string; value?: number | null; valueText: string; ratio: number; faded?: boolean; note?: string; strong?: boolean }) {
  return (
    <li className={`grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 text-sm sm:grid-cols-[7rem_minmax(0,1fr)_auto] ${faded ? 'opacity-55' : ''}`} aria-label={`${label}: ${valueText}${note ? `, ${note}` : ''}`} data-value={value ?? undefined}>
      <span className={`truncate ${strong ? 'font-medium' : ''}`} title={label}>{label}</span>
      <span className="h-2.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(1, ratio)) * 100}%` }} /></span>
      <span className="text-right tabular-nums">{valueText}</span>
      {note ? <span className="col-span-3 -mt-0.5 text-[11px] text-muted-foreground">{note}</span> : null}
    </li>
  )
}

// ── phễu ──────────────────────────────────────────────────────────────

export function Funnel({ steps }: { steps: ChannelDashboard['funnel'] }) {
  const top = steps[0]?.value ?? null
  const max = Math.max(...steps.map((s) => s.value ?? 0))
  if (steps.every((s) => s.value === null)) return <Empty>Chưa có số.</Empty>
  return (
    <ol className="space-y-2.5">
      {steps.map((s, i) => {
        const prev = i > 0 ? steps[i - 1].value : null
        const rel = s.value !== null && prev ? (s.value / prev) * 100 : null
        return (
          <li key={s.key} aria-label={`${s.label}: ${s.value === null ? 'chưa có số' : fmtInt(s.value)}`}>
            <div className="mb-0.5 flex items-baseline justify-between gap-2 text-sm">
              <span className="min-w-0 truncate">{s.label}</span>
              <span className="shrink-0 tabular-nums"><b className="font-semibold">{s.value === null ? '—' : fmtCompact(s.value)}</b>
                {rel !== null ? <span className="ml-1.5 text-xs text-muted-foreground">{nf1.format(rel)}% bước trước</span> : null}</span>
            </div>
            <div className="h-5 rounded bg-muted"><div className="h-full rounded bg-primary/85" style={{ width: `${s.value !== null && (top || max) ? Math.max(s.value > 0 ? 1.5 : 0, (s.value / (top || max)) * 100) : 0}%`, opacity: 1 - i * 0.14, maxWidth: '100%' }} /></div>
          </li>
        )
      })}
    </ol>
  )
}

// ── cơ cấu tương tác ──────────────────────────────────────────────────

const MIX = { reaction: ['Cảm xúc', 'bg-primary'], comment: ['Bình luận', 'bg-sky-500'], share: ['Chia sẻ', 'bg-emerald-500'], click: ['Click', 'bg-amber-500'] } as const
export function Mix({ mix }: { mix: ChannelDashboard['mix'] }) {
  const [on, setOn] = useState<string | null>(null)
  const items = mix.filter((m) => m.value !== null && m.value > 0)
  const total = items.reduce((a, b) => a + (b.value ?? 0), 0)
  if (!total) return <Empty>Chưa có số.</Empty>
  const cur = items.find((m) => m.key === on)
  return (
    <div className="space-y-3">
      <div className="flex h-7 w-full overflow-hidden rounded-md bg-muted" role="list">
        {items.map((m) => (
          <button key={m.key} type="button" role="listitem" aria-label={`${MIX[m.key][0]}: ${fmtInt(m.value)} (${nf1.format((m.value! / total) * 100)}%)`}
            onMouseEnter={() => setOn(m.key)} onMouseLeave={() => setOn(null)} onFocus={() => setOn(m.key)} onBlur={() => setOn(null)}
            className={`${MIX[m.key][1]} h-full min-w-[3px] border-r border-card outline-none transition-opacity last:border-r-0 focus-visible:ring-2 focus-visible:ring-ring ${on && on !== m.key ? 'opacity-40' : ''}`} style={{ width: `${(m.value! / total) * 100}%` }} />
        ))}
      </div>
      <div className="min-h-5 text-sm" aria-live="polite">
        {cur ? <span><b className="font-semibold">{MIX[cur.key][0]}</b> {fmtInt(cur.value)} · {nf1.format((cur.value! / total) * 100)}%</span> : <span className="text-muted-foreground">Rê chuột vào thanh để xem chi tiết.</span>}
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
        {mix.map((m) => (
          <li key={m.key} className="flex items-center gap-1.5"><span className={`size-2.5 rounded-sm ${MIX[m.key][1]}`} /><span className="min-w-0 flex-1 truncate text-muted-foreground">{MIX[m.key][0]}</span><span className="tabular-nums">{m.value === null ? '—' : fmtCompact(m.value)}</span></li>
        ))}
      </ul>
    </div>
  )
}

// ── trụ ───────────────────────────────────────────────────────────────

export const VERDICT: Record<PillarVerdict, [string, string]> = {
  thang: ['Thắng', 'bg-emerald-600 text-white'],
  'hua-hen': ['Hứa hẹn', 'bg-sky-500/20 text-sky-700 dark:text-sky-300'],
  tot: ['Tốt', 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'],
  giu: ['Giữ', 'bg-muted text-foreground'],
  sua: ['Sửa', 'bg-amber-500/20 text-amber-800 dark:text-amber-300'],
  cat: ['Cắt', 'bg-red-600/15 text-red-700 dark:text-red-300'],
}
export const VerdictTag = ({ v }: { v: PillarVerdict }) => <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${VERDICT[v][1]}`}>{VERDICT[v][0]}</span>

// ── giờ vàng ──────────────────────────────────────────────────────────

const DAYS_VI = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const SLOTS = ['06–09', '09–12', '12–14', '14–18', '18–21', '21–24']
export function HeatGrid({ heat }: { heat: ChannelDashboard['heat'] }) {
  const [on, setOn] = useState<{ w: number; s: number } | null>(null)
  const vals = heat.map((h) => h.erMedian).filter((x): x is number => x !== null)
  const max = Math.max(0, ...vals)
  if (!vals.length) return <Empty>Chưa có bài đo trong khung giờ nào.</Empty>
  const at = (w: number, s: number) => heat.find((h) => h.weekday === w && h.slot === s)
  const sel = on ? at(on.w, on.s) : null
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[26rem] border-separate border-spacing-1 text-center text-[11px]">
          <thead><tr><th className="w-8" /><>{SLOTS.map((s) => <th key={s} scope="col" className="pb-0.5 font-normal text-muted-foreground">{s}</th>)}</></tr></thead>
          <tbody>
            {DAYS_VI.map((d, w) => (
              <tr key={d}>
                <th scope="row" className="pr-1 text-right font-normal text-muted-foreground">{d}</th>
                {SLOTS.map((sl, s) => {
                  const c = at(w, s)
                  const has = c && c.erMedian !== null
                  const a = has && max > 0 ? 0.18 + 0.82 * (c.erMedian! / max) : 0
                  return (
                    <td key={sl} className="p-0">
                      <button type="button" aria-label={`${d} ${sl} giờ: ${c?.posts ?? 0} bài${has ? `, ER trung vị ${pct1(c.erMedian)}` : ', chưa có số'}`}
                        onMouseEnter={() => setOn({ w, s })} onMouseLeave={() => setOn(null)} onFocus={() => setOn({ w, s })} onBlur={() => setOn(null)}
                        className="relative flex h-8 w-full items-center justify-center rounded outline-none ring-offset-1 focus-visible:ring-2 focus-visible:ring-ring"
                        style={{ background: has ? `color-mix(in oklab, var(--primary) ${Math.round(a * 100)}%, transparent)` : 'var(--muted)', opacity: c && c.posts && !has ? 0.7 : 1 }}>
                        <span className={`tabular-nums ${has && a > 0.6 ? 'font-medium text-white' : 'text-foreground/70'}`}>{has ? nf1.format(c.erMedian!) : c?.posts ? '·' : ''}</span>
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="min-h-5 text-xs text-muted-foreground" aria-live="polite">
        {on && sel ? <span><b className="font-semibold text-foreground">{DAYS_VI[on.w]} {SLOTS[on.s]}h</b> · {sel.posts} bài · ER trung vị {pct1(sel.erMedian)}{sel.posts < 3 ? ' (ít bài, chưa chắc)' : ''}</span> : 'Màu càng đậm là ER trung vị càng cao. Giờ Việt Nam; bài đăng 00–06 giờ không tính.'}
      </div>
    </div>
  )
}

// ── thẻ bài ───────────────────────────────────────────────────────────

export function PostMini({ c, onOpen }: { c: ChannelDashboard['top'][number]; onOpen: (id: string) => void }) {
  return (
    <li>
      <button type="button" onClick={() => onOpen(c.postId)} className="flex w-full min-w-0 items-center gap-3 rounded-lg p-1.5 text-left hover:bg-muted/60">
        <span className="relative block aspect-[9/16] w-11 shrink-0 overflow-hidden rounded-md bg-muted">
          {c.thumbnailUrl ? <img src={c.thumbnailUrl} alt="" loading="lazy" className="size-full object-cover" /> : <Play className="absolute inset-0 m-auto size-4 text-muted-foreground" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 break-words text-sm font-medium leading-snug">{c.title || '(không có nội dung)'}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">{fmtDateTime(c.publishedAt)}</span>
          <span className="mt-0.5 flex flex-wrap gap-x-2 text-xs tabular-nums text-muted-foreground">
            <span>ER <b className="font-semibold text-foreground">{pct1(c.er)}</b></span><span>Reach {fmtCompact(c.reach)}</span><span>Xem {fmtCompact(c.views)}</span>
          </span>
        </span>
        <GradeBadge grade={c.grade} />
      </button>
    </li>
  )
}
