import type { ReactNode } from 'react'
import type { DopsStatus } from '@aios/shared'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { dailyOpsI18n } from '@/i18n/daily-ops'
import { intlLocale, useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export const TZ = 'Asia/Ho_Chi_Minh'

/** Giờ:phút theo giờ Việt Nam của một mốc ISO. */
export const hhmm = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso)) : ''

export const todayVn = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function useNum() {
  const locale = useLocale()
  return (n: number | null) => (n === null ? '–' : n.toLocaleString(intlLocale(locale), { maximumFractionDigits: 1 }))
}

export function Panel({ title, hint, action, children, className }: { title: string; hint?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={cn('gap-3 rounded-[14px] border bg-card p-4 shadow-xs', className)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{title}</h2>
          {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
        </div>
        {action}
      </div>
      {children}
    </Card>
  )
}

export const BlockSkeleton = ({ className }: { className?: string }) => <Skeleton className={cn('h-40 w-full rounded-[14px]', className)} />

const STATUS_STYLE: Record<DopsStatus, string> = {
  none: 'bg-muted text-muted-foreground',
  working: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  blocked: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  done: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  off: 'bg-violet-500/12 text-violet-700 dark:text-violet-300',
}

export function StatusBadge({ status }: { status: DopsStatus }) {
  const t = dailyOpsI18n.useT()
  return <span className={cn('inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium', STATUS_STYLE[status])}>{t(`status.${status}`)}</span>
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'good' | 'warn' | 'bad' }) {
  return (
    <Card className="gap-0.5 rounded-[14px] border bg-card px-4 py-3 shadow-xs">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cn('text-xl font-semibold tabular-nums', tone === 'good' && 'text-emerald-600 dark:text-emerald-400', tone === 'warn' && 'text-amber-600 dark:text-amber-400', tone === 'bad' && 'text-rose-600 dark:text-rose-400')}>{value}</span>
      {sub ? <span className="text-[11px] text-muted-foreground">{sub}</span> : null}
    </Card>
  )
}

/** Thanh tiến độ có vạch nhịp kỳ vọng. */
export function PaceBar({ value, target, expected, lowerIsBetter }: { value: number | null; target: number | null; expected: number | null; lowerIsBetter?: boolean }) {
  if (target === null || target <= 0 || lowerIsBetter) return null
  const pct = Math.min(100, ((value ?? 0) / target) * 100)
  const exp = expected !== null ? Math.min(100, (expected / target) * 100) : null
  const behind = expected !== null && (value ?? 0) < expected * 0.8
  return (
    <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div className={cn('h-full rounded-full', behind ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${pct}%` }} />
      {exp !== null ? <div className="absolute top-0 h-full w-px bg-foreground/50" style={{ left: `${exp}%` }} /> : null}
    </div>
  )
}
