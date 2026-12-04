import { useMemo, useState } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import type { KtForecast, KtForecastWeek } from '@aios/shared'
import { ChartContainer, type ChartConfig } from '@/components/ui/chart'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { keToanI18n, type KeToanKey } from '@/i18n/ke-toan'
import { useLocale } from '@/lib/i18n'
import { EmptyState, Panel } from './parts'
import { KT_COLOR, vndFull, vndShort } from './format'
import { Link } from 'react-router'
import { LineChart } from 'lucide-react'

type Scenario = 'worst' | 'base' | 'best'
const SCN: { id: Scenario; labelKey: KeToanKey }[] = [
  { id: 'worst', labelKey: 'cash.scenario.worst' },
  { id: 'base', labelKey: 'cash.scenario.base' },
  { id: 'best', labelKey: 'cash.scenario.best' },
]

interface Pt {
  label: string
  actual?: number
  line?: number
  band?: [number, number]
  week?: KtForecastWeek
}

function Tip({ active, payload }: { active?: boolean; payload?: { payload: Pt }[] }) {
  const t = keToanI18n.useT()
  const locale = useLocale()
  const p = active ? payload?.[0]?.payload : undefined
  if (!p) return null
  const w = p.week
  return (
    <div className="max-w-64 rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-semibold">{t('cash.tip.week', { label: p.label })}</p>
      {p.actual !== undefined ? <p>{t('cash.tip.actual')} <b>{vndFull(p.actual, locale)}</b></p> : null}
      {p.line !== undefined && p.actual === undefined ? <p>{t('cash.tip.forecast')} <b>{vndFull(p.line, locale)}</b></p> : null}
      {w ? (
        <>
          <p>{t('cash.tip.range', { worst: vndShort(w.worst, locale), best: vndShort(w.best, locale) })}</p>
          <p className="mt-1 text-emerald-600 dark:text-emerald-400">{t('cash.tip.in', { amount: vndShort(w.inVnd, locale) })}</p>
          <p className="text-rose-600 dark:text-rose-400">{t('cash.tip.out', { amount: vndShort(w.outVnd, locale) })}</p>
          {w.notes.length ? <ul className="mt-1 list-disc pl-4 text-muted-foreground">{w.notes.slice(0, 4).map((n) => <li key={n}>{n}</li>)}</ul> : null}
        </>
      ) : null}
    </div>
  )
}

export function CashChart({ f }: { f: KtForecast }) {
  const t = keToanI18n.useT()
  const locale = useLocale()
  const [scn, setScn] = useState<Scenario>('base')
  const cfg = useMemo<ChartConfig>(
    () => ({
      actual: { label: t('cash.series.actual'), color: KT_COLOR.violet },
      line: { label: t('cash.series.forecast'), color: KT_COLOR.violet },
    }),
    [t],
  )
  const { data, today } = useMemo(() => {
    const d: Pt[] = f.past.map((p) => ({ label: p.label, actual: p.cashVnd }))
    const last = d[d.length - 1]
    if (last) last.line = last.actual
    for (const w of f.weeks) d.push({ label: w.label, line: w[scn], band: [w.worst, w.best], week: w })
    return { data: d, today: last?.label ?? f.weeks[0]?.label }
  }, [f, scn])

  const toggle = (
    <ToggleGroup type="single" size="sm" variant="outline" value={scn} onValueChange={(v) => v && setScn(v as Scenario)} aria-label={t('cash.scenarioAria')}>
      {SCN.map((s) => (
        <ToggleGroupItem key={s.id} value={s.id} className="px-3 text-xs">
          {t(s.labelKey)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )

  if (f.startCashVnd === null || !f.weeks.length)
    return (
      <Panel title={t('cash.title')}>
        <EmptyState
          icon={<LineChart className="size-6" />}
          title={t('cash.emptyTitle')}
          body={f.missing.length ? <ul className="space-y-0.5">{f.missing.map((m) => <li key={m}>{m}</li>)}</ul> : t('cash.emptyBody')}
          links={[{ to: '/accounting/settings', label: t('cash.enterBalance') }, { to: '/accounting/ledger', label: t('cash.importLedger') }]}
        />
      </Panel>
    )

  return (
    <Panel title={t('cash.title')} hint={t('cash.hint')} action={toggle}>
      <ChartContainer config={cfg} className="aspect-auto h-64 w-full sm:h-72">
        <ComposedChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="kt-band" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={KT_COLOR.violet} stopOpacity={0.22} />
              <stop offset="100%" stopColor={KT_COLOR.violet} stopOpacity={0.06} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} interval="preserveStartEnd" minTickGap={16} />
          <YAxis tickFormatter={(v) => vndShort(v, locale)} tickLine={false} axisLine={false} fontSize={11} width={52} />
          <Tooltip content={<Tip />} cursor={{ stroke: KT_COLOR.muted, strokeDasharray: 3 }} />
          <Area dataKey="band" type="monotone" stroke="none" fill="url(#kt-band)" isAnimationActive={false} activeDot={false} />
          {f.safeCashVnd > 0 ? (
            <ReferenceLine y={f.safeCashVnd} stroke={KT_COLOR.bad} strokeDasharray="5 4" label={{ value: t('cash.safeRef', { amount: vndShort(f.safeCashVnd, locale) }), position: 'insideTopRight', fontSize: 10, fill: KT_COLOR.bad }} />
          ) : null}
          {today ? <ReferenceLine x={today} stroke={KT_COLOR.muted} label={{ value: t('cash.todayRef'), position: 'insideTopLeft', fontSize: 10, fill: KT_COLOR.muted }} /> : null}
          <Line dataKey="actual" type="monotone" stroke={KT_COLOR.violet} strokeWidth={2.5} dot={{ r: 2.5 }} connectNulls isAnimationActive={false} />
          <Line dataKey="line" type="monotone" stroke={KT_COLOR.violet} strokeWidth={2} strokeDasharray="6 4" dot={false} connectNulls isAnimationActive={false} />
        </ComposedChart>
      </ChartContainer>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
        <span>{t('cash.expectedIn')} <b className="text-emerald-600 dark:text-emerald-400">{vndShort(f.totalInVnd, locale)}</b></span>
        <span>{t('cash.expectedOut')} <b className="text-rose-600 dark:text-rose-400">{vndShort(f.totalOutVnd, locale)}</b></span>
        {f.minBase ? <span>{t('cash.lowestBase')} <b className="text-foreground">{vndShort(f.minBase.cashVnd, locale)}</b></span> : null}
        {f.minWorst ? <span>{t('cash.lowestWorst')} <b className="text-foreground">{vndShort(f.minWorst.cashVnd, locale)}</b></span> : null}
      </div>
      {f.assumptions.length ? (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">{t('cash.assumptions', { count: f.assumptions.length })}</summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">{f.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
        </details>
      ) : null}
      {f.missing.length ? (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          {t('cash.missing', { items: f.missing.join('; ') })} <Link to="/accounting/settings" className="underline">{t('cash.fillIn')}</Link>
        </p>
      ) : null}
    </Panel>
  )
}
