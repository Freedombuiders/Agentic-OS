import { useId, useState } from 'react'
import type { ChannelTrend } from '@aios/shared'
import { channelsI18n } from '@/i18n/channels'
import { cn } from '@/lib/utils'

const colors: Record<string, string> = {
  facebook: 'text-blue-500 dark:text-blue-400',
  instagram: 'text-pink-500 dark:text-pink-400',
  youtube: 'text-red-500 dark:text-red-400',
}

export function ChannelSparkline({ trend, platform }: { trend: ChannelTrend; platform: string }) {
  const t = channelsI18n.useT()
  const id = useId()
  const [hover, setHover] = useState<number | null>(null)
  const { metric, points } = trend
  const max = Math.max(1, ...points.map(p => p.value ?? 0))
  const bars = metric === 'posts'
  const active = hover == null ? null : points[hover]
  const x = (i: number) => 5 + 10 * i
  const y = (n: number) => 48 - n / max * 42
  // Keep gaps in the line when a day has no measurement.
  const runs: { x: number; y: number }[][] = []
  points.forEach(({ value }, i) => {
    if (value == null) return
    if (points[i - 1]?.value == null) runs.push([])
    runs[runs.length - 1]!.push({ x: x(i), y: y(value) })
  })
  const label = t(`ch.trend.${metric}`)
  return (
    <div className={cn('min-w-0', colors[platform] ?? 'text-teal-500')}>
      <div className="flex items-center justify-between gap-1 text-[11px] font-medium">
        <span className="text-muted-foreground">{label}</span>
        <span className="tabular-nums">{active
          ? `${active.day.slice(5).split('-').reverse().join('/')} · ${active.value?.toLocaleString() ?? '—'}`
          : t('ch.trend.period')}</span>
      </div>
      <svg viewBox="0 0 300 52" preserveAspectRatio="none" className="channel-chart mt-1 h-14 w-full" role="img" aria-label={label + ' · ' + t('ch.trend.period')}
        onPointerLeave={() => setHover(null)}
        onPointerMove={e => {
          const rect = e.currentTarget.getBoundingClientRect()
          setHover(Math.max(0, Math.min(points.length - 1, Math.floor((e.clientX - rect.left) / rect.width * points.length))))
        }}>
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".26" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".02" />
          </linearGradient>
        </defs>
        <path d="M0 48H300 M0 27H300 M0 6H300" stroke="currentColor" strokeOpacity=".13" strokeDasharray="3 4" />
        {bars ? points.map(({ value }, i) => (
          <rect key={i} x={x(i) - 3.2} y={value ? y(value) : 46} width="6.4" height={value ? 48 - y(value) : 2} rx="2"
            fill="currentColor" opacity={value ? (hover === i ? 1 : .75) : .18} />
        )) : runs.map((run, i) => {
          const start = run[0]!
          const end = run.at(-1)!
          const line = 'M' + run.map(p => `${p.x},${p.y}`).join(' L')
          return <g key={i}>
            <path d={`${line} L${end.x},48 L${start.x},48 Z`} fill={`url(#${id})`} />
            <path d={line} fill="none" stroke="currentColor" strokeLinejoin="round" strokeLinecap="round" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            <circle cx={end.x} cy={end.y} r="2.6" fill="currentColor" />
          </g>
        })}
        {hover != null && <g>
          <path d={`M${x(hover)} 2V50`} stroke="currentColor" strokeOpacity=".55" />
          {!bars && active?.value != null && <circle cx={x(hover)} cy={y(active.value)} r="3.5" fill="currentColor" className="stroke-card" strokeWidth="1.5" />}
        </g>}
      </svg>
    </div>
  )
}
