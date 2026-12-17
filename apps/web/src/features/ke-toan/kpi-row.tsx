import { Link } from 'react-router'
import type { KtOverview } from '@aios/shared'
import { Card } from '@/components/ui/card'
import { keToanI18n } from '@/i18n/ke-toan'
import { useLocale } from '@/lib/i18n'
import { Area, AreaChart, ResponsiveContainer } from 'recharts'
import { cn } from 'cn'
import { DeltaChip } from './parts'
import { KT_COLOR, deltaPct, dm, numFmt, pct, vndFull, vndShort } from './format'

function Kpi({ label, value, title, sub, chip, tone, children }: { label: string; value: string; title?: string; sub?: string; chip?: React.ReactNode; tone?: string; children?: React.ReactNode }) {
  return (
    <Card className="relative gap-1 overflow-hidden rounded-[14px] border bg-card p-5 shadow-xs">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className={cn('text-2xl font-semibold tabular-nums tracking-tight', tone)} title={title}>
        {value}
      </p>
      <div className="flex min-h-5 flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        {chip}
        {sub ? <span>{sub}</span> : null}
      </div>
      {children}
    </Card>
  )
}

function Spark({ data, color }: { data: number[]; color: string }) {
  const pts = data.map((v, i) => ({ i, v }))
  const id = `sp-${color.replace(/\W/g, '')}`
  return (
    <div className="metric-chart pointer-events-none absolute inset-x-0 bottom-0 h-10 opacity-80" aria-hidden>
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 200, height: 40 }}>
        <AreaChart data={pts} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area dataKey="v" type="monotone" stroke={color} strokeWidth={1.6} fill={`url(#${id})`} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

function RunwayRing({ months }: { months: number }) {
  const max = 12
  const frac = Math.min(months / max, 1)
  const r = 26
  const c = 2 * Math.PI * r
  const color = months < 3 ? KT_COLOR.bad : months < 6 ? KT_COLOR.warn : KT_COLOR.good
  return (
    <svg viewBox="0 0 64 64" className="absolute right-3 top-3 size-14 -rotate-90" aria-hidden>
      <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-muted" />
      <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" strokeLinecap="round" stroke={color} strokeDasharray={`${c * frac} ${c}`} />
    </svg>
  )
}

export function KpiRow({ o }: { o: KtOverview }) {
  const t = keToanI18n.useT()
  const locale = useLocale()
  const noCash = o.cashVnd === null
  const monthly = o.monthly
  const lastN = (f: (m: (typeof monthly)[number]) => number) => monthly.map(f)
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {noCash ? (
        <Card className="gap-1 rounded-[14px] border bg-card p-5 shadow-xs">
          <p className="text-xs font-medium text-muted-foreground">{t('kpi.cashOnHand')}</p>
          <p className="text-sm font-medium">{t('kpi.noOpeningBalance')}</p>
          <Link to="/accounting/settings" className="text-xs font-medium text-primary underline-offset-2 hover:underline">
            {t('kpi.enterBalanceInSettings')}
          </Link>
        </Card>
      ) : (
        <Kpi
          label={t('kpi.cashOnHand')}
          value={vndShort(o.cashVnd, locale)}
          title={vndFull(o.cashVnd, locale)}
          chip={o.cashChangePct !== null ? <DeltaChip value={o.cashChangePct} /> : undefined}
          sub={o.cashAsOf ? t('kpi.asOf', { date: dm(o.cashAsOf, locale) }) : undefined}
        >
          <div className="h-8" />
          <Spark data={lastN((m) => m.profitVnd)} color={KT_COLOR.violet} />
        </Kpi>
      )}
      <Kpi label={t('kpi.monthlyRevenue')} value={vndShort(o.revenueVnd, locale)} title={vndFull(o.revenueVnd, locale)} chip={<DeltaChip value={deltaPct(o.revenueVnd, o.revenuePrevVnd)} />} sub={t('kpi.vsLastMonth')}>
        <div className="h-8" />
        <Spark data={lastN((m) => m.revenueVnd)} color={KT_COLOR.good} />
      </Kpi>
      <Kpi label={t('kpi.monthlyCosts')} value={vndShort(o.costVnd, locale)} title={vndFull(o.costVnd, locale)} chip={<DeltaChip value={deltaPct(o.costVnd, o.costPrevVnd)} invert />} sub={t('kpi.vsLastMonth')}>
        <div className="h-8" />
        <Spark data={lastN((m) => m.costVnd)} color={KT_COLOR.warn} />
      </Kpi>
      <Kpi
        label={t('kpi.profit')}
        value={vndShort(o.profitVnd, locale)}
        title={vndFull(o.profitVnd, locale)}
        tone={o.profitVnd < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}
        sub={o.marginPct !== null ? t('kpi.margin', { pct: pct(o.marginPct, 1, locale) }) : t('kpi.marginUnavailable')}
      >
        <div className="h-8" />
        <Spark data={lastN((m) => m.profitVnd)} color={o.profitVnd < 0 ? KT_COLOR.bad : KT_COLOR.good} />
      </Kpi>
      <Card className="relative gap-1 rounded-[14px] border bg-card p-5 shadow-xs">
        <p className="text-xs font-medium text-muted-foreground">{t('kpi.runway')}</p>
        {o.runwayMonths !== null ? (
          <>
            <RunwayRing months={o.runwayMonths} />
            <p className="text-2xl font-semibold tabular-nums tracking-tight">
              {numFmt(o.runwayMonths, 1, locale)} <span className="text-sm font-normal text-muted-foreground">{t('kpi.months')}</span>
            </p>
            <p className="text-xs text-muted-foreground">{t('kpi.runwayHint')}</p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{noCash ? t('kpi.needsCashBalance') : t('kpi.noCostsYet')}</p>
        )}
      </Card>
    </div>
  )
}
