import type { ReactNode } from 'react'
import { KANE_PLATFORMS, KANE_TIER_LABELS, type KanePlatform, type KaneTier } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { PlatformIcon } from '@/components/social-icons'
import { cn } from '@/lib/utils'
import { TIER_CLASS } from './kane-api'

export function TierChip({ tier, className }: { tier: KaneTier; className?: string }) {
  return <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold', TIER_CLASS[tier], className)}>{KANE_TIER_LABELS[tier]}</span>
}

export function PlatformDots({ platforms }: { platforms: KanePlatform[] }) {
  return (
    <div className="flex flex-wrap gap-1" aria-label={`Nền tảng: ${platforms.join(', ')}`}>
      {KANE_PLATFORMS.filter((p) => platforms.includes(p)).map((p) => (
        <span key={p} title={p} className="inline-flex size-6 items-center justify-center rounded bg-muted"><PlatformIcon platform={p} colored className="size-3.5" /></span>
      ))}
    </div>
  )
}

export function Chip({ children, tone = 'muted', title }: { children: ReactNode; tone?: 'muted' | 'warn' | 'ok' | 'info'; title?: string }) {
  const t = {
    muted: '',
    warn: 'border-transparent bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
    ok: 'border-transparent bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200',
    info: 'border-transparent bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200',
  }[tone]
  return <Badge variant={tone === 'muted' ? 'secondary' : 'outline'} title={title} className={cn('font-normal', t)}>{children}</Badge>
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="space-y-2 rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
      <p className="font-medium text-foreground">{title}</p>
      {children}
    </div>
  )
}

export function scoreClass(total: number, min: number | undefined) {
  if (min !== undefined && total >= min) return 'text-green-700 dark:text-green-400'
  if (total >= 70) return 'text-amber-700 dark:text-amber-400'
  return 'text-red-700 dark:text-red-400'
}

export const ControlClass = 'h-9 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'
