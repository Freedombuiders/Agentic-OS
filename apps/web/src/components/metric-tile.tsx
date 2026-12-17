import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { intlLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'

type Point = { label: string; value: number }

export function dailyCounts(times: (string | number)[], days = 7) {
  const today = new Date()
  const bins = new Map<string, Point>()
  for (let offset = days - 1; offset >= 0; offset--) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset)
    bins.set(date.toDateString(), {
      label: date.toLocaleDateString(intlLocale(), { day: '2-digit', month: 'short' }),
      value: 0,
    })
  }
  for (const time of times) {
    const date = new Date(typeof time === 'string' && /^\d{4}-\d\d-\d\d /.test(time) ? time.replace(' ', 'T') + 'Z' : time)
    const bin = bins.get(date.toDateString())
    if (bin) bin.value++
  }
  return [...bins.values()]
}

export function MiniBars({ points, label }: { points: Point[]; label: string }) {
  const max = Math.max(0, ...points.map(p => p.value))
  if (!max) return null
  const summary = points.map(p => p.label + ' · ' + p.value.toLocaleString(intlLocale())).join(', ')
  return <div className="metric-chart flex h-9 w-24 max-w-[45%] shrink-0 items-end justify-end gap-1" role="img" aria-label={label + ' · ' + summary}>
    {points.map(({ label: name, value }, i) =>
      <div key={i} className="flex h-full min-w-0 max-w-3 flex-1 items-end" title={label + ' · ' + name + ' · ' + value.toLocaleString(intlLocale())}>
        <span className="w-full rounded-sm bg-current opacity-75 hover:opacity-100" style={{ height: value ? Math.max(8, value / max * 100) + '%' : '2px', opacity: value ? undefined : .18 }} />
      </div>)}
  </div>
}

export function Meter({ value, total }: { value: number; total: number }) {
  if (total <= 0 || value < 0 || value > total) return null
  const percent = value / total * 100
  return <div className="h-1.5 overflow-hidden rounded-full bg-current/10" title={value + ' / ' + total + ' · ' + Math.round(percent) + '%'}>
    <div className="metric-fill h-full rounded-full bg-current" style={{ width: percent + '%' }} />
  </div>
}

const accents = {
  blue: 'text-blue-600 dark:text-blue-400', green: 'text-emerald-600 dark:text-emerald-400',
  purple: 'text-violet-600 dark:text-violet-400', amber: 'text-amber-600 dark:text-amber-400',
  red: 'text-rose-600 dark:text-rose-400',
}

type Props = {
  icon: LucideIcon
  color: keyof typeof accents
  label: string
  value: ReactNode
  sub?: ReactNode
  points?: Point[]
  seriesLabel?: string
  ratio?: [number, number]
  loading?: boolean
}

export function MetricTile({ icon: Icon, color, label, value, sub, points, seriesLabel, ratio, loading }: Props) {
  return <div data-metric className={cn('flex min-w-0 flex-col gap-2 rounded-2xl border bg-card p-3 sm:p-4', accents[color])}>
    <div className="flex items-center gap-2">
      <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-current/10"><Icon className="size-4" /></span>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
    </div>
    <div className="mt-auto flex items-end justify-between gap-2">
      <strong className="min-w-0 text-2xl leading-tight font-semibold tracking-tight break-words text-foreground tabular-nums">{loading ? '—' : value}</strong>
      {!loading && points && <MiniBars points={points} label={seriesLabel || label} />}
    </div>
    {sub && <span className="truncate text-xs text-muted-foreground" title={typeof sub === 'string' ? sub : undefined}>{sub}</span>}
    {!loading && ratio && <Meter value={ratio[0]} total={ratio[1]} />}
  </div>
}
