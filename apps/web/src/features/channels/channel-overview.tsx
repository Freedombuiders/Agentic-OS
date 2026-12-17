import { revealChannel } from './channel-motion'
import { useState } from 'react'
import { FileText, MousePointerClick, Radio, Users, type LucideIcon } from 'lucide-react'
import type { ChannelOverview } from '@aios/shared'
import { PLATFORM_META, PlatformIcon } from '@/components/social-icons'
import { channelsI18n } from '@/i18n/channels'
import { cn } from '@/lib/utils'
import { HealthBadge } from './channel-ui'

type Metric = 'followers' | 'reach7d' | 'engagement7d' | 'posts30d'
const metrics: [Metric, LucideIcon, string][] = [
  ['followers', Users, 'text-blue-600 dark:text-blue-400'],
  ['reach7d', Radio, 'text-violet-600 dark:text-violet-400'],
  ['engagement7d', MousePointerClick, 'text-emerald-600 dark:text-emerald-400'],
  ['posts30d', FileText, 'text-orange-600 dark:text-orange-400'],
]

export function ChannelMetrics({ rows }: { rows: ChannelOverview[] }) {
  const t = channelsI18n.useT()
  return <div className="grid grid-cols-2 gap-3 @4xl:grid-cols-4">
    {metrics.map(([key, Icon, tone]) => {
      const values = rows.flatMap(c => c.stats[key] == null ? [] : [{ name: c.channel.name, value: c.stats[key] }])
      const total = values.reduce((n, v) => n + v.value, 0)
      const max = Math.max(1, ...values.map(v => v.value))
      return <div ref={revealChannel} key={key} className="relative rounded-2xl border bg-card p-3 shadow-xs sm:p-4">
        <div className="flex min-h-8 items-center gap-2 text-xs font-medium text-muted-foreground">
          <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-lg bg-current/10', tone)}><Icon className="size-4" /></span>
          {t(`ch.metric.${key}`)}
        </div>
        <div className="mt-2 flex items-end justify-between gap-2">
          <strong className="text-2xl leading-tight font-semibold tracking-tight tabular-nums sm:text-[28px]" title={values.length ? String(total) : undefined}>{values.length ? total.toLocaleString(document.documentElement.lang || undefined) : '—'}</strong>
          <div className={cn('hidden h-8 min-w-0 items-end gap-1 @2xl:flex', tone)} aria-hidden>
            {values.slice(0, 12).map(({ name, value }, i) => (
              <span key={i} title={name + ' · ' + value.toLocaleString()} className="channel-bar w-1.5 rounded-sm bg-current opacity-60 hover:opacity-100" style={{ height: value ? Math.max(5, value / max * 100) + '%' : '0px' }} />
            ))}
          </div>
        </div>
        <div className="mt-1 text-[11px] text-muted-foreground">{t('ch.metric.coverage', { n: values.length, total: rows.length })}</div>
      </div>
    })}
  </div>
}

const covers: Record<string, string> = {
  facebook: 'from-blue-500/15 via-sky-500/5 to-blue-500/10',
  youtube: 'from-red-500/15 via-orange-500/5 to-red-500/10',
  instagram: 'from-violet-500/15 via-pink-500/10 to-amber-500/15',
  linkedin: 'from-cyan-500/15 to-blue-500/10',
}

export function ChannelIdentity({ c, compact = false }: { c: ChannelOverview; compact?: boolean }) {
  const { name, avatarUrl, platform } = c.channel
  const meta = PLATFORM_META[platform as keyof typeof PLATFORM_META]
  const [failed, setFailed] = useState<string | null>(null)
  return <div className={cn('flex min-w-0 items-center gap-3', !compact && ['min-h-24 bg-linear-to-r px-4 py-3', covers[platform] ?? 'from-slate-400/15 to-cyan-400/10'])}>
    <div className={cn('relative flex shrink-0 items-center justify-center rounded-full bg-card font-semibold shadow-sm ring-2 ring-card', compact ? 'size-9 text-xs' : 'size-12 text-base')}>
      {avatarUrl && avatarUrl !== failed
        ? <img src={avatarUrl} referrerPolicy="no-referrer" alt="" className="size-full rounded-full object-cover" onError={() => setFailed(avatarUrl)} />
        : <span>{name.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()}</span>}
      {meta && <span className="absolute -right-1 -bottom-0.5 flex size-5 items-center justify-center rounded-full bg-white shadow-xs">
        <PlatformIcon platform={platform} colored className="size-3.5" />
      </span>}
    </div>
    <div className="min-w-0 flex-1">
      <div title={name} className={cn('font-semibold tracking-tight group-hover:text-primary', compact ? 'max-w-60 truncate text-sm' : 'line-clamp-2 text-base leading-5 break-words')}>{name}</div>
      <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
        <span>{meta?.label ?? platform}</span>
        {!compact && <HealthBadge health={c.health} />}
        {compact && c.profile.topic && <span className="max-w-40 truncate">{c.profile.topic}</span>}
      </div>
    </div>
  </div>
}
