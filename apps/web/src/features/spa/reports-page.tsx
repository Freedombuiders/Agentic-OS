import { todayVn } from './appointment/util'
// Lenxy SMP — Báo cáo doanh thu (docs/06-ui-screens.md, artboard BaoCao-DoanhThu).
// Giữ nguyên 5 phần và đúng thứ tự của báo cáo cũ để kế toán đối chiếu được từng dòng.
import { useMemo, useState } from 'react'
import { Info } from 'lucide-react'
import type { SpaPayMethod, SpaRevenueReport } from '@aios/shared'
import { spaFinanceI18n } from '@/i18n/spa-finance'
import { SpaShell } from './spa-shell'
import { SpaErrorBlock, SpaPanel, SpaRange, SpaStat, SpaTableSkeleton, monthStart, vnd } from './finance/parts'
import { SpaRevenueChart } from './finance/revenue-chart'
import { useSpaRevenue } from './finance/api'

export function SpaReportsPage() {
  const t = spaFinanceI18n.useT()
  const [from, setFrom] = useState(monthStart())
  const [to, setTo] = useState(todayVn())
  const period = useMemo(() => ({ from, to }), [from, to])
  const q = useSpaRevenue(period)
  const r = q.data

  return (
    <SpaShell title={t('rep.title')}>
      <p className="-mt-2 mb-4 text-sm" style={{ color: 'var(--spa-fg-muted)' }}>{t('rep.desc')}</p>
      <SpaRange
        from={from}
        to={to}
        onChange={(f, t2) => {
          setFrom(f)
          setTo(t2)
        }}
      />

      {q.isError ? (
        <div className="mt-4">
          <SpaErrorBlock title={t('common.errorTitle')} message={q.error instanceof Error ? q.error.message : undefined} onRetry={() => void q.refetch()} />
        </div>
      ) : q.isPending || !r ? (
        <div className="mt-4 space-y-3">
          <SpaTableSkeleton rows={4} cols={4} />
          <SpaTableSkeleton rows={3} cols={3} />
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <Section1 r={r} />
          <Section2 r={r} />
          <Section3 r={r} />
          <Section4 r={r} />
          <Section5 r={r} />
          <SpaPanel title={t('rep.chart.title')}>
            <SpaRevenueChart data={r.by_month} />
          </SpaPanel>
        </div>
      )}
    </SpaShell>
  )
}

const th = 'px-3 py-2 text-left text-xs font-medium'
const td = 'px-3 py-2 text-sm'

/** 1. Doanh thu bán hàng thực thu — đơn hàng, thẻ liệu trình, tổng. */
function Section1({ r }: { r: SpaRevenueReport }) {
  const t = spaFinanceI18n.useT()
  const rows: Array<[string, { count: number; paid: number; debt: number }]> = [
    [t('rep.s1.orders'), r.orders],
    [t('rep.s1.cards'), r.cards],
    [t('rep.s1.total'), r.total],
  ]
  return (
    <SpaPanel title={t('rep.s1.title')} desc={t('common.period', { from: r.period.from, to: r.period.to })}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr style={{ background: 'var(--spa-surface-2)', color: 'var(--spa-fg-label)' }}>
              <th className={th} scope="col"> </th>
              <th className={`${th} text-right`} scope="col">{t('rep.s1.count')}</th>
              <th className={`${th} text-right`} scope="col">{t('rep.s1.paid')}</th>
              <th className={`${th} text-right`} scope="col">{t('rep.s1.debt')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, v], i) => (
              <tr key={label} className="border-t" style={{ borderColor: 'var(--spa-border-sub)' }}>
                <td className={td} style={{ color: i === rows.length - 1 ? 'var(--spa-fg)' : 'var(--spa-fg-body)', fontWeight: i === rows.length - 1 ? 600 : 400 }}>{label}</td>
                <td className={`${td} spa-num text-right`} style={{ color: 'var(--spa-fg-body)' }}>{v.count}</td>
                <td className={`${td} spa-num text-right font-medium`} style={{ color: 'var(--spa-gold)' }}>{vnd(v.paid)}</td>
                <td className={`${td} spa-num text-right`} style={{ color: v.debt > 0 ? 'var(--spa-warn)' : 'var(--spa-fg-muted)' }}>{vnd(v.debt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SpaPanel>
  )
}

/** 2. Theo phương thức thanh toán — phương thức không phát sinh gộp một dòng. */
function Section2({ r }: { r: SpaRevenueReport }) {
  const t = spaFinanceI18n.useT()
  const entries = Object.entries(r.by_method) as Array<[SpaPayMethod, number]>
  const used = entries.filter(([, v]) => v !== 0).sort((a, b) => b[1] - a[1])
  const zero = entries.filter(([, v]) => v === 0)
  return (
    <SpaPanel title={t('rep.s2.title')}>
      {used.length === 0 ? (
        <p className="text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{t('rep.s2.zeroRow', { n: zero.length })}</p>
      ) : (
        <ul className="space-y-1">
          {used.map(([m, v]) => (
            <li key={m} className="flex items-center justify-between gap-3 border-b py-1.5 last:border-0" style={{ borderColor: 'var(--spa-border-sub)' }}>
              <span className="text-sm" style={{ color: 'var(--spa-fg-body)' }}>{t(`pm.${m}`)}</span>
              <span className="spa-num text-sm font-medium" style={{ color: 'var(--spa-fg)' }}>{vnd(v)}</span>
            </li>
          ))}
        </ul>
      )}
      {zero.length > 0 ? (
        <p className="mt-2 flex items-start gap-1.5 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            {t('rep.s2.zeroRow', { n: zero.length })} — {t('rep.s2.zeroList', { list: zero.map(([m]) => t(`pm.${m}`)).join(', ') })}
          </span>
        </p>
      ) : null}
    </SpaPanel>
  )
}

/** 3. Tiền hàng — tiền thật vào/ra quỹ trong kỳ. */
function Section3({ r }: { r: SpaRevenueReport }) {
  const t = spaFinanceI18n.useT()
  return (
    <SpaPanel title={t('rep.s3.title')}>
      <div className="grid gap-3 sm:grid-cols-2">
        <SpaStat label={t('rep.s3.cashIn')} value={vnd(r.cash.in)} tone="ok" />
        <SpaStat label={t('rep.s3.cashOut')} value={vnd(r.cash.out)} tone={r.cash.out > 0 ? 'danger' : 'muted'} />
      </div>
    </SpaPanel>
  )
}

/** 4. Tiền tip. */
function Section4({ r }: { r: SpaRevenueReport }) {
  const t = spaFinanceI18n.useT()
  return (
    <SpaPanel title={t('rep.s4.title')}>
      {r.tip.count === 0 ? (
        <p className="text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{t('rep.s4.none')}</p>
      ) : (
        <SpaStat label={t('rep.s4.count', { n: r.tip.count })} value={vnd(r.tip.amount)} tone="gold" />
      )}
    </SpaPanel>
  )
}

/** 5. Tổng hợp — lợi nhuận để trống có lý do khi kỳ chưa có phiếu chi nào. */
function Section5({ r }: { r: SpaRevenueReport }) {
  const t = spaFinanceI18n.useT()
  const unknown = r.summary.profit === null
  return (
    <SpaPanel title={t('rep.s5.title')}>
      <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))]">
        <SpaStat label={t('rep.s5.in')} value={vnd(r.summary.in)} tone="ok" big />
        <SpaStat label={t('rep.s5.out')} value={vnd(r.summary.out)} tone={r.summary.out > 0 ? 'danger' : 'muted'} big />
        <SpaStat
          label={t('rep.s5.profit')}
          value={unknown ? t('common.notCalculable') : vnd(r.summary.profit)}
          tone={unknown ? 'muted' : (r.summary.profit ?? 0) >= 0 ? 'gold' : 'danger'}
          hint={r.summary.profit_note ?? undefined}
          big
        />
      </div>
    </SpaPanel>
  )
}
