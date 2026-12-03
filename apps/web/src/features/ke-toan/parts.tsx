import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useLocale } from '@/lib/i18n'
import { cn } from 'cn'
import { numFmt } from './format'

/** Thẻ có tiêu đề nhỏ + hành động bên phải. */
export function Panel({ title, hint, action, children, className }: { title: string; hint?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={cn('gap-3 rounded-[14px] border bg-card p-5 shadow-xs', className)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </Card>
  )
}

/** Trạng thái trống: nói thiếu gì và đưa tới chỗ bổ sung. */
export function EmptyState({ icon, title, body, links }: { icon?: ReactNode; title: string; body?: ReactNode; links?: { to: string; label: string }[] }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[14px] border border-dashed bg-card px-4 py-8 text-center">
      {icon ? <div className="text-muted-foreground">{icon}</div> : null}
      <p className="text-sm font-medium">{title}</p>
      {body ? <div className="max-w-md text-xs text-muted-foreground">{body}</div> : null}
      {links?.length ? (
        <div className="mt-1 flex flex-wrap justify-center gap-3 text-xs">
          {links.map((l) => (
            <Link key={l.to} to={l.to} className="font-medium text-primary underline-offset-2 hover:underline">
              {l.label}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function BlockSkeleton({ className }: { className?: string }) {
  return <Skeleton className={cn('h-40 w-full rounded-[14px]', className)} />
}

export function Chip({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium', className)}>{children}</span>
}

export function DeltaChip({ value, invert }: { value: number | null; invert?: boolean }) {
  const locale = useLocale()
  if (value === null) return null
  const good = invert ? value <= 0 : value >= 0
  return (
    <Chip className={good ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'}>
      {value >= 0 ? '▲' : '▼'} {numFmt(Math.abs(value), 1, locale)}%
    </Chip>
  )
}
