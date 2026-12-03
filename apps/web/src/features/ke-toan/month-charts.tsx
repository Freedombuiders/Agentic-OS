import { useMemo } from 'react'
import { Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, Tooltip, XAxis, YAxis } from 'recharts'
import type { KtOverview } from '@aios/shared'
import { ChartContainer, type ChartConfig } from '@/components/ui/chart'
import { keToanI18n } from '@/i18n/ke-toan'
import { useLocale } from '@/lib/i18n'
import { EmptyState, Panel } from './parts'
import { DONUT_COLORS, KT_COLOR, monthLabel, pct, vndFull, vndShort } from './format'
import { useKtLabels } from './labels'

export function MonthlyChart({ o }: { o: KtOverview }) {
  const t = keToanI18n.useT()
  const locale = useLocale()
  const { cfg, names } = useMemo(() => {
    const n: Record<string, string> = {
      revenueVnd: t('charts.revenue'),
      costVnd: t('charts.costs'),
      profitVnd: t('charts.profit'),
    }
    const c: ChartConfig = {
      revenueVnd: { label: n.revenueVnd, color: KT_COLOR.good },
      costVnd: { label: n.costVnd, color: KT_COLOR.warn },
      profitVnd: { label: n.profitVnd, color: KT_COLOR.violet },
    }
    return { cfg: c, names: n }
  }, [t])
  const has = o.monthly.some((m) => m.revenueVnd || m.costVnd)
  const sum = (k: 'revenueVnd' | 'costVnd' | 'profitVnd') => o.monthly.reduce((a, m) => a + m[k], 0)
  const rev = sum('revenueVnd')
  return (
    <Panel title={t('charts.monthlyTitle')}>
      {!has ? (
        <EmptyState title={t('charts.monthlyEmptyTitle')} body={t('charts.monthlyEmptyBody')} links={[{ to: '/ke-toan/so-thu-chi', label: t('tab.so-thu-chi') }]} />
      ) : (
        <>
          <ChartContainer config={cfg} className="aspect-auto h-60 w-full">
            <ComposedChart data={o.monthly.map((m) => ({ ...m, name: monthLabel(m.month, locale) }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} />
              <YAxis tickFormatter={(v) => vndShort(v, locale)} tickLine={false} axisLine={false} fontSize={11} width={48} />
              <Tooltip formatter={(v, n) => [vndFull(Number(v), locale), names[String(n)] ?? String(n)]} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
              <Legend formatter={(v) => names[String(v)] ?? v} iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="revenueVnd" fill={KT_COLOR.good} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
              <Bar dataKey="costVnd" fill={KT_COLOR.warn} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
              <Line dataKey="profitVnd" type="monotone" stroke={KT_COLOR.violet} strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />
            </ComposedChart>
          </ChartContainer>
          <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-3 text-center text-xs">
            <div><p className="text-muted-foreground">{t('charts.revenue12m')}</p><p className="text-sm font-semibold tabular-nums">{vndShort(rev, locale)}</p></div>
            <div><p className="text-muted-foreground">{t('charts.costs')}</p><p className="text-sm font-semibold tabular-nums">{vndShort(sum('costVnd'), locale)}</p></div>
            <div><p className="text-muted-foreground">{t('charts.profit')}{rev > 0 ? ` · ${pct((sum('profitVnd') / rev) * 100, 1, locale)}` : ''}</p><p className="text-sm font-semibold tabular-nums">{vndShort(sum('profitVnd'), locale)}</p></div>
          </div>
        </>
      )}
    </Panel>
  )
}

export function CostDonut({ o }: { o: KtOverview }) {
  const t = keToanI18n.useT()
  const locale = useLocale()
  const labels = useKtLabels()
  const cfg = useMemo<ChartConfig>(
    () => ({
      revenueVnd: { label: t('charts.revenue'), color: KT_COLOR.good },
      costVnd: { label: t('charts.costs'), color: KT_COLOR.warn },
      profitVnd: { label: t('charts.profit'), color: KT_COLOR.violet },
    }),
    [t],
  )
  const items = o.costBreakdown
    .filter((c) => c.amountVnd > 0)
    .map((c) => ({ ...c, displayLabel: labels.category[c.category] ?? c.label }))
  const total = items.reduce((a, c) => a + c.amountVnd, 0)
  return (
    <Panel title={t('charts.costBreakdownTitle')} hint={t('charts.costBreakdownHint')}>
      {!total ? (
        <EmptyState title={t('charts.noCostsThisMonth')} />
      ) : (
        <div className="flex flex-col items-center gap-3 sm:flex-row">
          <div className="relative size-40 shrink-0">
            <ChartContainer config={cfg} className="aspect-square size-40">
              <PieChart>
                <Pie data={items} dataKey="amountVnd" nameKey="displayLabel" innerRadius={50} outerRadius={74} paddingAngle={2} stroke="none" isAnimationActive={false}>
                  {items.map((c, i) => <Cell key={c.category} fill={DONUT_COLORS[i % DONUT_COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v) => vndFull(Number(v), locale)} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
              </PieChart>
            </ChartContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-base font-semibold tabular-nums">{vndShort(total, locale)}</span>
              <span className="text-[10px] text-muted-foreground">{t('charts.totalCosts')}</span>
            </div>
          </div>
          <ul className="w-full space-y-1.5 text-xs">
            {items.map((c, i) => (
              <li key={c.category} className="flex items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: DONUT_COLORS[i % DONUT_COLORS.length] }} />
                <span className="min-w-0 flex-1 truncate">{c.displayLabel}</span>
                <span className="tabular-nums text-muted-foreground">{pct((c.amountVnd / total) * 100, 0, locale)}</span>
                <span className="w-14 text-right font-medium tabular-nums">{vndShort(c.amountVnd, locale)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {o.adsToRevenuePct !== null ? <p className="text-xs text-muted-foreground">{t('charts.adsToRevenue')} <b className="text-foreground">{pct(o.adsToRevenuePct, 1, locale)}</b></p> : null}
    </Panel>
  )
}
