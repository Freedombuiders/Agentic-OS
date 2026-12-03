import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, ChevronRight, CircleAlert, CircleCheck } from 'lucide-react'
import type { KtOverview } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { keToanI18n } from '@/i18n/ke-toan'
import { useLocale } from '@/lib/i18n'
import { toast } from 'sonner'
import { CashChart } from './cash-chart'
import { currentMonth, monthLong, shiftMonth } from './format'
import { errMsg, useKtForecast, useKtOverview } from './ke-toan-api'
import { KpiRow } from './kpi-row'
import { CostDonut, MonthlyChart } from './month-charts'
import { BlockSkeleton, EmptyState, Panel } from './parts'
import { RiskRadar } from './risk-radar'
import { TeamCards } from './team-cards'

function SourceStrip({ o }: { o: KtOverview }) {
  const t = keToanI18n.useT()
  return (
    <div className="flex flex-wrap gap-2" aria-label={t('overview.sourcesAria')}>
      {o.sources.map((s) => (
        <span key={s.id} title={s.note} className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs">
          {s.ok ? <CircleCheck className="size-3.5 text-emerald-500" /> : <CircleAlert className="size-3.5 text-amber-500" />}
          <span className="font-medium">{s.label}</span>
          <span className="max-w-56 truncate text-muted-foreground">{s.note}</span>
        </span>
      ))}
    </div>
  )
}

export function OverviewTab() {
  const t = keToanI18n.useT()
  const locale = useLocale()
  const [month, setMonth] = useState(currentMonth())
  const ov = useKtOverview(month)
  const fc = useKtForecast()
  useEffect(() => {
    if (ov.isError) toast.error(errMsg(ov.error))
  }, [ov.isError, ov.error])
  const o = ov.data
  const isNow = month === currentMonth()
  const monthText = monthLong(month, locale)
  return (
    <div className="flex w-full flex-col gap-[22px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{t('overview.heading', { month: monthText })}</h2>
          <p className="text-xs text-muted-foreground">{t('overview.subtitle')}</p>
        </div>
        <div className="flex items-center gap-1" role="group" aria-label={t('overview.chooseMonthAria')}>
          <Button size="icon" variant="outline" className="size-8" aria-label={t('overview.prevMonthAria')} onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft className="size-4" /></Button>
          <span className="min-w-28 text-center text-sm font-medium tabular-nums">{monthText}</span>
          <Button size="icon" variant="outline" className="size-8" aria-label={t('overview.nextMonthAria')} disabled={isNow} onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight className="size-4" /></Button>
        </div>
      </div>

      {ov.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{Array.from({ length: 5 }, (_, i) => <BlockSkeleton key={i} className="h-28" />)}</div>
      ) : o ? (
        <>
          <KpiRow o={o} />
          <SourceStrip o={o} />
          {o.notes.length ? (
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer select-none">{t('overview.howCalculated')}</summary>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-5">{o.notes.map((n) => <li key={n}>{n}</li>)}</ul>
            </details>
          ) : null}
        </>
      ) : (
        <EmptyState title={t('overview.loadError')} body={ov.error ? errMsg(ov.error) : undefined} links={[{ to: '/ke-toan/cai-dat', label: t('tab.cai-dat') }]} />
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">{fc.isLoading ? <BlockSkeleton className="h-80" /> : fc.data ? <CashChart f={fc.data} /> : <Panel title={t('cash.title')}><p className="text-sm text-destructive">{errMsg(fc.error)}</p></Panel>}</div>
        {ov.isLoading ? <BlockSkeleton className="h-80" /> : <RiskRadar risks={o?.risks ?? []} />}
      </div>

      {o ? (
        <div className="grid gap-4 xl:grid-cols-3">
          <div className="xl:col-span-2"><MonthlyChart o={o} /></div>
          <CostDonut o={o} />
        </div>
      ) : null}

      <TeamCards />
      <p className="text-center text-xs text-muted-foreground">
        {t('overview.footerPrefix')} <Link to="/ke-toan/so-thu-chi" className="underline">{t('tab.so-thu-chi')}</Link>{t('overview.footerSuffix')}
      </p>
    </div>
  )
}
