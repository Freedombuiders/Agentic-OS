// Lenxy SMP — Tổng quan module (docs/06-ui-screens.md, artboard Main).
// Thứ tự vùng: VIỆC CẦN XỬ LÝ trước, KPI sau. Người mở màn này buổi sáng cần biết
// phải làm gì, chứ không phải ngắm số; số để ngay dưới, không phải cuộn tìm.
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, Coins, HandCoins, PackageX, Receipt, Wallet } from 'lucide-react'
import { spaFinanceI18n } from '@/i18n/spa-finance'
import { SpaShell } from './spa-shell'
import { SpaErrorBlock, SpaPanel, SpaRange, SpaStat, SpaTableSkeleton, monthStart, todayIso, vnd } from './finance/parts'
import { SpaRevenueChart } from './finance/revenue-chart'
import { useSpaCardReport, useSpaDebt, useSpaRevenue } from './finance/api'
import { useSpaStock, useSpaStockDocs } from './stock/api'

interface Task {
  key: string
  label: string
  detail?: string
  severity: 'cao' | 'vua'
  href: string
  cta: string
  icon: typeof AlertTriangle
}

export function SpaOverviewPage() {
  const t = spaFinanceI18n.useT()
  const [from, setFrom] = useState(monthStart())
  const [to, setTo] = useState(todayIso())
  const period = useMemo(() => ({ from, to }), [from, to])

  const revenue = useSpaRevenue(period)
  const debt = useSpaDebt(period)
  const cards = useSpaCardReport(period)
  const stock = useSpaStock(useMemo(() => ({ negative_only: true }), []))
  const docs = useSpaStockDocs()

  const loading = revenue.isPending || debt.isPending || cards.isPending
  const failed = revenue.isError && debt.isError && cards.isError

  const tasks: Task[] = []
  if (debt.data && debt.data.total.count > 0)
    tasks.push({
      key: 'debt',
      label: t('ov.todo.debt', { n: debt.data.total.count }),
      detail: vnd(debt.data.total.debt),
      severity: 'cao',
      href: '/spa/reports',
      cta: t('ov.todo.debtDo'),
      icon: HandCoins,
    })
  if (stock.data && stock.data.summary.negative_count > 0)
    tasks.push({
      key: 'stock',
      label: t('ov.todo.negative', { n: stock.data.summary.negative_count }),
      severity: 'cao',
      href: '/spa/stock',
      cta: t('ov.todo.negativeDo'),
      icon: PackageX,
    })
  if (revenue.data && revenue.data.summary.expense_count === 0)
    tasks.push({
      key: 'expense',
      label: t('ov.todo.noExpense'),
      detail: revenue.data.summary.profit_note ?? undefined,
      severity: 'cao',
      href: '/spa/cash',
      cta: t('ov.todo.noExpenseDo'),
      icon: Receipt,
    })
  const drafts = (docs.data ?? []).filter((d) => d.status === 'draft').length
  if (drafts > 0)
    tasks.push({
      key: 'drafts',
      label: t('ov.todo.draftDocs', { n: drafts }),
      severity: 'vua',
      href: '/spa/stock',
      cta: t('ov.todo.draftDocsDo'),
      icon: Clock,
    })

  const profitUnknown = !revenue.data || revenue.data.summary.profit === null

  return (
    <SpaShell title={t('ov.title')}>
      <p className="-mt-2 mb-4 text-sm" style={{ color: 'var(--spa-fg-muted)' }}>{t('ov.desc')}</p>
      <SpaRange
        from={from}
        to={to}
        onChange={(f, t2) => {
          setFrom(f)
          setTo(t2)
        }}
      />

      {failed ? (
        <div className="mt-4">
          <SpaErrorBlock
            title={t('common.errorTitle')}
            message={revenue.error instanceof Error ? revenue.error.message : undefined}
            onRetry={() => {
              void revenue.refetch()
              void debt.refetch()
              void cards.refetch()
            }}
          />
        </div>
      ) : null}

      {/* 1. Việc cần xử lý — đặt trên KPI một cách có chủ ý. */}
      <div className="mt-4">
        <SpaPanel title={t('ov.todo')} desc={t('ov.tasksFirst')}>
          {loading ? (
            <SpaTableSkeleton rows={3} cols={3} />
          ) : tasks.length === 0 ? (
            <p className="flex items-center gap-2 text-sm" style={{ color: 'var(--spa-ok)' }}>
              <CheckCircle2 className="size-4" aria-hidden />
              {t('ov.todo.allClear')}
            </p>
          ) : (
            <ul className="space-y-2">
              {tasks.map((task) => {
                const color = task.severity === 'cao' ? 'var(--spa-danger)' : 'var(--spa-warn)'
                return (
                  <li
                    key={task.key}
                    className="flex flex-wrap items-center gap-3 rounded-md border p-3"
                    style={{ borderColor: 'var(--spa-border-sub)', background: 'var(--spa-surface-2)' }}
                  >
                    <task.icon className="size-4 shrink-0" aria-hidden style={{ color }} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium" style={{ color: 'var(--spa-fg)' }}>{task.label}</p>
                      {task.detail ? <p className="mt-0.5 text-xs leading-snug" style={{ color: 'var(--spa-fg-muted)' }}>{task.detail}</p> : null}
                    </div>
                    <Link to={task.href} className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: 'var(--spa-gold)' }}>
                      {task.cta} <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </SpaPanel>
      </div>

      {/* 2. KPI — bốn con số tách bạch, không trộn doanh thu với lợi nhuận. */}
      <h2 className="mt-5 mb-2 text-sm font-semibold" style={{ color: 'var(--spa-fg)' }}>{t('ov.kpi')}</h2>
      {loading ? (
        <SpaTableSkeleton rows={2} cols={4} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SpaStat
            label={t('ov.kpi.paid')}
            value={vnd(revenue.data?.total.paid ?? 0)}
            hint={t('ov.kpi.paidHint')}
            tone="gold"
            icon={<Coins className="size-3.5" aria-hidden />}
            big
          />
          <SpaStat
            label={t('ov.kpi.profit')}
            value={profitUnknown ? t('common.notCalculable') : vnd(revenue.data?.summary.profit)}
            hint={revenue.data?.summary.profit_note ?? undefined}
            tone={profitUnknown ? 'muted' : (revenue.data?.summary.profit ?? 0) >= 0 ? 'ok' : 'danger'}
            icon={<Wallet className="size-3.5" aria-hidden />}
            big
          />
          <SpaStat
            label={t('ov.kpi.debt')}
            value={vnd(debt.data?.total.debt ?? 0)}
            hint={t('ov.kpi.debtHint', { n: debt.data?.total.count ?? 0 })}
            tone={(debt.data?.total.debt ?? 0) > 0 ? 'warn' : 'muted'}
            icon={<HandCoins className="size-3.5" aria-hidden />}
            big
          />
          <SpaStat
            label={t('ov.kpi.liability')}
            value={vnd(cards.data?.total.liability ?? 0)}
            hint={t('ov.kpi.liabilityHint', { n: cards.data?.total.sessions_left ?? 0 })}
            tone="muted"
            icon={<Receipt className="size-3.5" aria-hidden />}
            big
          />
        </div>
      )}

      {/* 3. Xu hướng + danh sách việc chi tiết. */}
      <div className="mt-4 grid gap-4 lg:grid-cols-[2fr_1fr]">
        <SpaPanel title={t('ov.trend')}>
          {revenue.isPending ? <SpaTableSkeleton rows={4} cols={4} /> : <SpaRevenueChart data={revenue.data?.by_month ?? []} />}
        </SpaPanel>
        <SpaPanel title={t('rep.s1.debt')}>
          {debt.isPending ? (
            <SpaTableSkeleton rows={4} cols={2} />
          ) : (debt.data?.items.length ?? 0) === 0 ? (
            <p className="text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{t('ov.todo.allClear')}</p>
          ) : (
            <ul className="space-y-1.5">
              {(debt.data?.items ?? []).slice(0, 8).map((d) => (
                <li key={d.order_id} className="flex items-center justify-between gap-2 border-b pb-1.5 last:border-0" style={{ borderColor: 'var(--spa-border-sub)' }}>
                  <span className="min-w-0 truncate text-sm" style={{ color: 'var(--spa-fg-body)' }}>{d.customer_name ?? d.order_code}</span>
                  <span className="spa-num shrink-0 text-sm font-medium" style={{ color: 'var(--spa-warn)' }}>{vnd(d.debt)}</span>
                </li>
              ))}
            </ul>
          )}
        </SpaPanel>
      </div>
    </SpaShell>
  )
}
