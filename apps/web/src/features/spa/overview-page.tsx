import { todayVn } from './appointment/util'
// Lenxy SMP — Tổng quan module (docs/06-ui-screens.md, artboard Main).
// Nguyên tắc: một màn nhìn được toàn cảnh. Việc cần xử lý vẫn đứng đầu nhưng chỉ là
// một dải chip (chi tiết ở tooltip); ngay dưới là 6 KPI một hàng, rồi lưới biểu đồ
// 4 cột mật độ cao. Mỗi ô một câu hỏi; không có khối nào cao hơn biểu đồ xu hướng.
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, Coins, HandCoins, PackageX, Receipt, ShoppingBag, Users, Wallet } from 'lucide-react'
import { spaFinanceI18n } from '@/i18n/spa-finance'
import { SpaShell } from './spa-shell'
import { SpaErrorBlock, SpaPanel, SpaRange, SpaStat, SpaTableSkeleton, monthStart, useSpaChartColors, vnd } from './finance/parts'
import { SpaRevenueChart } from './finance/revenue-chart'
import {
  useSpaCardReport,
  useSpaCommissionReport,
  useSpaCustomerReport,
  useSpaDebt,
  useSpaProductReport,
  useSpaRevenue,
  useSpaServiceReport,
} from './finance/api'
import { SpaRankBars, SpaRing, SpaSplitMeter, SpaStepColumns } from './finance/dashboard-charts'
import { useSpaStock, useSpaStockDocs } from './stock/api'
import { SpaMarketingSection } from './finance/marketing-section'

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
  const [to, setTo] = useState(todayVn())
  const period = useMemo(() => ({ from, to }), [from, to])

  const revenue = useSpaRevenue(period)
  const debt = useSpaDebt(period)
  const cards = useSpaCardReport(period)
  const stock = useSpaStock(useMemo(() => ({ negative_only: true }), []))
  const docs = useSpaStockDocs()
  // Báo cáo phụ cho biểu đồ: nhân viên thiếu quyền xem báo cáo nào thì ô đó tự ẩn (isError).
  const services = useSpaServiceReport(period)
  const products = useSpaProductReport(period)
  const commission = useSpaCommissionReport(period)
  const customers = useSpaCustomerReport(period)
  const C = useSpaChartColors()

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
  const cardsTotal = cards.data?.total

  return (
    <SpaShell title={t('ov.title')}>
      {/* Hàng 1: kỳ + việc cần xử lý dạng chip một dòng. Cảnh báo phải thấy ngay nhưng
          không được chiếm chỗ của số liệu; chi tiết dài để ở tooltip. */}
      <SpaRange
        from={from}
        to={to}
        onChange={(f, t2) => {
          setFrom(f)
          setTo(t2)
        }}
      />

      {failed ? (
        <div className="mt-3">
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

      <div className="mt-3 flex flex-wrap items-center gap-2" aria-label={t('ov.todo')}>
        <span className="text-xs font-semibold" style={{ color: 'var(--spa-fg-label)' }}>{t('ov.todo')}:</span>
        {loading ? (
          <span className="h-7 w-64 animate-pulse rounded-full" style={{ background: 'var(--spa-surface-2)' }} />
        ) : tasks.length === 0 ? (
          <span className="inline-flex items-center gap-1.5 text-xs" style={{ color: 'var(--spa-ok)' }}>
            <CheckCircle2 className="size-3.5" aria-hidden />
            {t('ov.todo.allClear')}
          </span>
        ) : (
          tasks.map((task) => {
            const color = task.severity === 'cao' ? 'var(--spa-danger)' : 'var(--spa-warn)'
            return (
              <Link
                key={task.key}
                to={task.href}
                title={[task.detail, task.cta].filter(Boolean).join(' — ')}
                className="inline-flex items-center gap-1.5 rounded-full border py-1 pr-2.5 pl-2 text-xs transition-colors hover:bg-[var(--spa-hover)]"
                style={{ borderColor: `color-mix(in oklab, ${color} 45%, transparent)`, background: `color-mix(in oklab, ${color} 7%, transparent)`, color: 'var(--spa-fg)' }}
              >
                <task.icon className="size-3.5 shrink-0" aria-hidden style={{ color }} />
                <span className="font-medium">{task.label}</span>
                {task.key === 'debt' && task.detail ? <span className="spa-num" style={{ color }}>{task.detail}</span> : null}
                <ArrowRight className="size-3" aria-hidden style={{ color: 'var(--spa-fg-muted)' }} />
              </Link>
            )
          })
        )}
      </div>

      {/* Hàng 2: sáu chỉ số trên một hàng — đọc lướt trái → phải là đủ bức tranh tiền. */}
      <div className="mt-3 grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
        {loading ? (
          Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-[86px] animate-pulse rounded-[var(--spa-radius)]" style={{ background: 'var(--spa-surface-2)' }} />)
        ) : (
          <>
            <SpaStat dense points={revenue.data?.by_month.map(m => ({ label: m.month, value: m.paid }))} label={t('ov.kpi.paid')} value={vnd(revenue.data?.total.paid ?? 0)} hint={t('ov.kpi.paidHint')} tone="gold" icon={<Coins className="size-3.5" aria-hidden />} />
            <SpaStat
              dense
              label={t('ov.kpi.profit')}
              value={profitUnknown ? t('common.notCalculable') : vnd(revenue.data?.summary.profit)}
              hint={profitUnknown ? t('ov.kpi.profitNone') : undefined}
              title={revenue.data?.summary.profit_note ?? undefined}
              tone={profitUnknown ? 'muted' : (revenue.data?.summary.profit ?? 0) >= 0 ? 'ok' : 'danger'}
              icon={<Wallet className="size-3.5" aria-hidden />}
            />
            <SpaStat
              dense
              label={t('ov.kpi.debt')}
              value={vnd(debt.data?.total.debt ?? 0)}
              hint={t('ov.kpi.debtHint', { n: debt.data?.total.count ?? 0 })}
              tone={(debt.data?.total.debt ?? 0) > 0 ? 'warn' : 'muted'}
              icon={<HandCoins className="size-3.5" aria-hidden />}
            />
            <SpaStat
              dense
              label={t('ov.kpi.liability')}
              value={vnd(cardsTotal?.liability ?? 0)}
              hint={t('ov.kpi.liabilityHint', { n: cardsTotal?.sessions_left ?? 0 })}
              tone="muted"
              icon={<Receipt className="size-3.5" aria-hidden />}
            />
            <SpaStat
              dense
              label={t('ov.kpi.orders')}
              value={revenue.data?.total.count ?? 0}
              hint={t('ov.kpi.ordersHint', { o: revenue.data?.orders.count ?? 0, c: revenue.data?.cards.count ?? 0 })}
              icon={<ShoppingBag className="size-3.5" aria-hidden />}
            />
            <SpaStat
              dense
              label={t('ov.kpi.buyers')}
              value={customers.isError ? '—' : (customers.data?.total.customers ?? 0)}
              hint={customers.data ? t('ov.kpi.buyersHint', { n: customers.data.total.new_customers }) : undefined}
              icon={<Users className="size-3.5" aria-hidden />}
            />
          </>
        )}
      </div>

      {/* Hàng 3: xu hướng (rộng) + công nợ + phương thức. */}
      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-4">
        <SpaPanel dense title={t('ov.trend')} className="lg:col-span-2">
          {revenue.isPending ? <SpaTableSkeleton rows={4} cols={4} /> : <SpaRevenueChart data={revenue.data?.by_month ?? []} height={232} />}
        </SpaPanel>
        <SpaPanel dense title={t('ov.ch.aging')} desc={t('ov.ch.agingDesc')}>
          {debt.isPending ? (
            <SpaTableSkeleton rows={4} cols={4} />
          ) : (
            <>
              <SpaStepColumns
                empty={t('ov.todo.allClear')}
                color="var(--spa-warn)"
                cols={(debt.data?.aging ?? []).map((a) => ({
                  key: a.bucket,
                  label: a.bucket === 'tren-90' ? t('ov.ch.agingOver') : a.bucket.replace('-', '–'),
                  value: a.debt,
                  sub: t('ov.ch.orders', { n: a.count }),
                }))}
              />
              {(debt.data?.items.length ?? 0) > 0 ? (
                <ul className="mt-2 space-y-1 border-t pt-2" style={{ borderColor: 'var(--spa-border-sub)' }}>
                  {(debt.data?.items ?? []).slice(0, 3).map((d) => (
                    <li key={d.order_id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 truncate" style={{ color: 'var(--spa-fg-body)' }}>{d.customer_name ?? d.order_code}</span>
                      <span className="spa-num shrink-0 font-medium" style={{ color: 'var(--spa-warn)' }}>{vnd(d.debt)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          )}
        </SpaPanel>
        <SpaPanel dense title={t('ov.ch.methods')}>
          {revenue.isPending ? (
            <SpaTableSkeleton rows={4} cols={2} />
          ) : (
            <SpaRankBars
              empty={t('ov.ch.empty')}
              limit={5}
              otherLabel={t('ov.ch.other')}
              rows={Object.entries(revenue.data?.by_method ?? {}).map(([k, v]) => ({
                key: k,
                label: t(`pm.${k}` as Parameters<typeof t>[0]),
                value: Number(v),
              }))}
            />
          )}
        </SpaPanel>
      </div>

      {/* Hàng 4: bán gì, ai bán, ai mua — bốn bảng xếp hạng cùng một kiểu để so nhanh. */}
      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {services.isError ? null : (
          <SpaPanel dense title={t('ov.ch.services')}>
            {services.isPending ? (
              <SpaTableSkeleton rows={5} cols={2} />
            ) : (
              <SpaRankBars
                empty={t('ov.ch.empty')}
                limit={5}
                otherLabel={t('ov.ch.other')}
                rows={(services.data?.items ?? []).map((sv, i) => ({ key: sv.service_id ?? `s${i}`, label: sv.name, value: sv.revenue, sub: t('ov.ch.qty', { n: sv.qty }) }))}
              />
            )}
          </SpaPanel>
        )}
        {products.isError ? null : (
          <SpaPanel dense title={t('ov.ch.products')}>
            {products.isPending ? (
              <SpaTableSkeleton rows={5} cols={2} />
            ) : (
              <SpaRankBars
                empty={t('ov.ch.empty')}
                limit={5}
                otherLabel={t('ov.ch.other')}
                color={C.paid}
                rows={(products.data?.items ?? []).map((p, i) => ({ key: p.product_id ?? `p${i}`, label: p.name, value: p.revenue, sub: t('ov.ch.qty', { n: p.qty }) }))}
              />
            )}
          </SpaPanel>
        )}
        {commission.isError ? null : (
          <SpaPanel dense title={t('ov.ch.staff')}>
            {commission.isPending ? (
              <SpaTableSkeleton rows={5} cols={2} />
            ) : (
              <SpaRankBars
                empty={t('ov.ch.empty')}
                limit={5}
                otherLabel={t('ov.ch.other')}
                rows={mergeStaff(commission.data?.items ?? []).map((st) => ({
                  key: st.staff_id,
                  label: st.staff_name ?? st.staff_id,
                  value: st.revenue,
                  sub: st.amount > 0 ? t('ov.ch.commission', { v: vnd(st.amount) }) : undefined,
                }))}
              />
            )}
          </SpaPanel>
        )}
        {customers.isError ? null : (
          <SpaPanel dense title={t('ov.ch.topCustomers')}>
            {customers.isPending ? (
              <SpaTableSkeleton rows={5} cols={2} />
            ) : (
              <SpaRankBars
                empty={t('ov.ch.empty')}
                limit={5}
                rows={(customers.data?.items ?? []).map((c) => ({ key: c.customer_id, label: c.name ?? c.phone ?? c.customer_id, value: c.paid }))}
              />
            )}
          </SpaPanel>
        )}
      </div>

      {/* Hàng 5: cơ cấu — các thanh chia phần, mỗi ô thấp để cả hàng gọn trong một dải. */}
      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <SpaPanel dense title={t('ov.ch.mix')} desc={t('ov.ch.mixDesc')}>
          {revenue.isPending ? (
            <SpaTableSkeleton rows={3} cols={2} />
          ) : (
            <>
              <SpaSplitMeter
                empty={t('ov.ch.empty')}
                parts={[
                  { key: 'orders', label: t('ov.ch.mixOrders'), value: revenue.data?.orders.paid ?? 0, color: C.gross },
                  { key: 'cards', label: t('ov.ch.mixCards'), value: revenue.data?.cards.paid ?? 0, color: C.paid },
                ]}
              />
              {(revenue.data?.tip.amount ?? 0) > 0 ? (
                <p className="mt-2 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
                  {t('ov.ch.tip', { v: vnd(revenue.data?.tip.amount), n: revenue.data?.tip.count ?? 0 })}
                </p>
              ) : null}
            </>
          )}
        </SpaPanel>
        <SpaPanel dense title={t('ov.ch.cash')}>
          {revenue.isPending ? (
            <SpaTableSkeleton rows={3} cols={2} />
          ) : (
            <SpaSplitMeter
              empty={t('ov.ch.empty')}
              parts={[
                { key: 'in', label: t('ov.ch.cashIn'), value: revenue.data?.summary.in ?? 0, color: C.paid },
                { key: 'out', label: t('ov.ch.cashOut'), value: revenue.data?.summary.out ?? 0, color: C.gross },
              ]}
            />
          )}
        </SpaPanel>
        <SpaPanel dense title={t('ov.ch.cardPay')}>
          {cards.isPending ? (
            <SpaTableSkeleton rows={3} cols={2} />
          ) : (
            <SpaSplitMeter
              empty={t('ov.ch.empty')}
              parts={[
                { key: 'paid', label: t('ov.ch.cardPaid'), value: cardsTotal?.paid ?? 0, color: C.paid },
                { key: 'debt', label: t('ov.ch.cardDebt'), value: cardsTotal?.debt ?? 0, color: C.gross },
              ]}
            />
          )}
        </SpaPanel>
        <SpaPanel dense title={t('ov.ch.sessions')}>
          {cards.isPending ? (
            <SpaTableSkeleton rows={2} cols={2} />
          ) : (
            <SpaRing
              color={C.paid}
              value={cardsTotal?.sessions_used ?? 0}
              total={cardsTotal?.sessions_total ?? 0}
              label={t('ov.ch.sessionsUsed', { u: cardsTotal?.sessions_used ?? 0, t: cardsTotal?.sessions_total ?? 0, l: cardsTotal?.sessions_left ?? 0 })}
            />
          )}
        </SpaPanel>
      </div>

      {/* Hàng 6: sale & marketing — tiền quảng cáo đổi ra khách và doanh thu, bài nào kéo được tương tác. */}
      <SpaMarketingSection from={from} to={to} />
    </SpaShell>
  )
}

/** Báo cáo hoa hồng trả một dòng cho mỗi (nhân viên, vai trò); gộp về một dòng mỗi người. */
function mergeStaff<T extends { staff_id: string; staff_name: string | null; revenue: number; amount: number }>(items: T[]) {
  const m = new Map<string, { staff_id: string; staff_name: string | null; revenue: number; amount: number }>()
  for (const i of items) {
    const cur = m.get(i.staff_id) ?? { staff_id: i.staff_id, staff_name: i.staff_name, revenue: 0, amount: 0 }
    cur.revenue += i.revenue
    cur.amount += i.amount
    m.set(i.staff_id, cur)
  }
  return [...m.values()]
}
