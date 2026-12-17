// Lenxy SMP — biểu đồ 12 tháng: cột doanh số + đường thực thu.
// Một trục y duy nhất vì hai loạt số liệu cùng đơn vị (đồng VND); khoảng cách giữa
// hai đường cho thấy phần đã bán mà chưa thu được tiền.
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { spaFinanceI18n } from '@/i18n/spa-finance'
import { monthShort, useSpaChartColors, vnd, vndShort } from './parts'

export interface SpaMonthPoint {
  month: string
  gross: number
  paid: number
}

export function SpaRevenueChart({ data, height = 288 }: { data: SpaMonthPoint[]; height?: number }) {
  const t = spaFinanceI18n.useT()
  const SPA_CHART = useSpaChartColors()
  if (!data.length || data.every((d) => d.gross === 0 && d.paid === 0)) {
    return <p className="py-8 text-center text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{t('rep.chart.empty')}</p>
  }
  const rows = data.map((d) => ({ ...d, label: monthShort(d.month) }))
  const names: Record<string, string> = { gross: t('rep.chart.gross'), paid: t('rep.chart.paid') }

  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height }}>
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
          <CartesianGrid strokeDasharray="3 5" stroke={SPA_CHART.grid} vertical={false} />
          <XAxis dataKey="label" tick={{ fill: SPA_CHART.axis, fontSize: 11 }} tickLine={false} axisLine={{ stroke: SPA_CHART.grid }} />
          <YAxis
            tick={{ fill: SPA_CHART.axis, fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={56}
            tickFormatter={(v) => vndShort(Number(v))}
          />
          <Tooltip
            cursor={{ fill: SPA_CHART.cursor }}
            contentStyle={{ background: SPA_CHART.tooltipBg, border: `1px solid ${SPA_CHART.grid}`, borderRadius: 10, fontSize: 12 }}
            labelStyle={{ color: SPA_CHART.tooltipFg }}
            formatter={(v, n) => [vnd(Number(v)), names[String(n)] ?? String(n)]}
          />
          <Legend wrapperStyle={{ fontSize: 12, color: SPA_CHART.axis }} formatter={(v) => names[String(v)] ?? String(v)} />
          <Bar dataKey="gross" name={names.gross} fill={SPA_CHART.gross} radius={[7, 7, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          <Line dataKey="paid" name={names.paid} type="monotone" stroke={SPA_CHART.paid} strokeWidth={2.5} dot={{ r: 2.5, strokeWidth: 0, fill: SPA_CHART.paid }} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
