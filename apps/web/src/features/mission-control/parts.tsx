import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight, type LucideIcon } from 'lucide-react'
import { Area, AreaChart } from 'recharts'
import { ChartContainer, type ChartConfig } from '@/components/ui/chart'
import { Skeleton } from '@/components/ui/skeleton'
import { workspaceI18n } from '@/i18n/workspace'
import { getLocale, type Locale } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/** 1280000000 -> "1.28 B ₫" (en) / "1.28 tỷ ₫" (vi), 842000000 -> "842 M ₫" / "842 tr ₫". */
export function vnd(n: number | null | undefined, locale: Locale = getLocale()): string {
  if (n == null) return '—'
  const a = Math.abs(n)
  const s = n < 0 ? '-' : ''
  const f = (v: number) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
  if (a >= 1e9) return `${s}${f(a / 1e9)} ${locale === 'vi' ? 'tỷ' : 'B'} ₫`
  if (a >= 1e6) return `${s}${f(a / 1e6)} ${locale === 'vi' ? 'tr' : 'M'} ₫`
  if (a >= 1e3) return `${s}${f(a / 1e3)} K ₫`
  return `${s}${a} ₫`
}
export function num(n: number | null | undefined): string {
  if (n == null) return '—'
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`
  if (n >= 1e4) return `${(n / 1e3).toFixed(0)}K`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`
  return String(n)
}

export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="mt-7">
      <div className="mb-3 flex items-baseline gap-2">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </div>
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr))]">{children}</div>
    </section>
  )
}

export function Card({ title, to, sub, children, className }: { title: string; to?: string; sub?: string; children: ReactNode; className?: string }) {
  const t = workspaceI18n.useT()
  return (
    <div className={cn('flex min-w-0 flex-col rounded-[14px] border bg-card p-4 shadow-xs', className)}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold">{title}</div>
          {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
        </div>
        {to && (
          <Link to={to} className="inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground">
            {t('mc.open')} <ArrowUpRight className="size-3" />
          </Link>
        )}
      </div>
      <div className="flex-1">{children}</div>
    </div>
  )
}

export function Empty({ text, to, cta }: { text: string; to?: string; cta?: string }) {
  const t = workspaceI18n.useT()
  return (
    <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-1.5 rounded-[10px] border border-dashed bg-inner px-4 py-6 text-center text-xs text-muted-foreground">
      <span>{text}</span>
      {to && <Link to={to} className="font-medium text-primary hover:underline">{cta ?? t('mc.setUp')}</Link>}
    </div>
  )
}

export function CardSkeleton({ h = 180 }: { h?: number }) {
  return <Skeleton className="rounded-[14px]" style={{ height: h }} />
}

const sparkCfg = { v: { label: 'v', color: 'var(--metric-color, var(--chart-1))' } } satisfies ChartConfig

export function Kpi({ icon: Icon, label, value, sub, to, spark, tone, delta }: { icon: LucideIcon; label: string; value: string; sub?: string; to: string; spark?: number[]; tone?: 'warn'; delta?: number | null }) {
  const uid = useId().replace(/:/g, '')
  const gradId = `g-${uid}`
  const data = (spark ?? []).map((v, i) => ({ i, v }))
  const flat = data.length < 2 || data.every((d) => d.v === 0)
  return (
    <Link data-metric data-summary to={to} className={cn('group relative flex min-w-0 flex-col overflow-hidden rounded-[14px] border bg-card p-4 shadow-xs transition hover:border-violet-500/50 hover:shadow-sm', tone === 'warn' && 'border-warn-border bg-warn')}>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="flex min-w-0 items-center gap-2 font-medium">
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-current/10 text-[var(--metric-color)]"><Icon className="size-4" /></span>
          {label}
        </span>
        <ArrowUpRight className="size-3.5 opacity-0 transition group-hover:opacity-100" />
      </div>
      <div className="mt-3 text-[clamp(1.25rem,1.6vw,1.75rem)] font-semibold leading-tight tracking-tight tabular-nums">{value}</div>
      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
        {delta != null && <span className={cn('rounded-full px-1.5 py-px font-medium', delta >= 0 ? 'bg-ok text-ok-foreground' : 'bg-warn text-warn-foreground')}>{delta >= 0 ? '+' : ''}{delta}%</span>}
        {sub}
      </div>
      {!flat && <div className="metric-chart mt-auto h-12 pt-2">
          <ChartContainer config={sparkCfg} className="aspect-auto h-10 w-full">
            <AreaChart data={data} margin={{ top: 2, bottom: 0, left: 0, right: 0 }}>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--metric-color, var(--chart-1))" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="var(--metric-color, var(--chart-1))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area dataKey="v" type="monotone" stroke="var(--metric-color, var(--chart-1))" strokeWidth={2} fill={`url(#${gradId})`} isAnimationActive={false} />
            </AreaChart>
          </ChartContainer>
      </div>}
    </Link>
  )
}

/** Thanh ngang gọn: nhãn - thanh - giá trị. */
export function BarList({ rows, color = 'var(--chart-1)' }: { rows: { label: string; value: number; right?: string }[]; color?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} className="text-xs">
          <div className="mb-1 flex justify-between gap-2"><span className="truncate">{r.label}</span><span className="tabular-nums text-muted-foreground">{r.right ?? r.value}</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="metric-fill h-full rounded-full" style={{ width: `${Math.max(0, (r.value / max) * 100)}%`, background: color }} /></div>
        </li>
      ))}
    </ul>
  )
}

export function Legend({ items }: { items: { label: string; value: number | string; color: string }[] }) {
  return (
    <ul className="space-y-1.5 text-xs">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: i.color }} /><span className="flex-1 truncate">{i.label}</span><span className="tabular-nums text-muted-foreground">{i.value}</span></li>
      ))}
    </ul>
  )
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { id: T; label: string }[] }) {
  return (
    <div className="inline-flex rounded-[10px] border bg-muted p-[3px]">
      {options.map((o) => (
        <button key={o.id} onClick={() => onChange(o.id)} className={cn('rounded-[8px] px-3 py-1 text-xs font-medium text-muted-foreground', value === o.id && 'bg-card text-foreground shadow-xs')}>{o.label}</button>
      ))}
    </div>
  )
}
