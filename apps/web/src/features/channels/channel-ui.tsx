import type { ChannelHealth } from '@aios/shared'
import { channelsI18n } from '@/i18n/channels'
import { cn } from '@/lib/utils'

const PLATFORM: Record<string, { label: string; cls: string }> = {
  facebook: { label: 'Facebook', cls: 'bg-blue-500/10 text-blue-700 dark:text-blue-300' },
  instagram: { label: 'Instagram', cls: 'bg-pink-500/10 text-pink-700 dark:text-pink-300' },
  youtube: { label: 'YouTube', cls: 'bg-red-500/10 text-red-700 dark:text-red-300' },
  tiktok: { label: 'TikTok', cls: 'bg-foreground/10 text-foreground' },
  threads: { label: 'Threads', cls: 'bg-foreground/10 text-foreground' },
  zalo: { label: 'Zalo', cls: 'bg-sky-500/10 text-sky-700 dark:text-sky-300' },
  other: { label: 'Other', cls: 'bg-muted text-muted-foreground' },
}

export function PlatformChip({ platform }: { platform: string }) {
  const p = PLATFORM[platform] ?? PLATFORM.other!
  return <span className={cn('inline-flex h-5 shrink-0 items-center rounded-md px-1.5 text-[11px] font-medium', p.cls)}>{p.label}</span>
}

export function HealthBadge({ health }: { health: ChannelHealth }) {
  const t = channelsI18n.useT()
  const cls = health === 'ok' ? 'bg-ok/15 text-ok-foreground' : health === 'expiring' ? 'bg-warn/15 text-warn-foreground' : 'bg-destructive/10 text-destructive'
  return <span className={cn('inline-flex h-5 items-center gap-1 rounded-full px-2 text-xs font-medium whitespace-nowrap', cls)}>
    <span className="size-1.5 rounded-full bg-current" />{t(`ch.health.${health}`)}
  </span>
}

export const fmtNum = (n: number | null) => (n == null ? '-' : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n))
