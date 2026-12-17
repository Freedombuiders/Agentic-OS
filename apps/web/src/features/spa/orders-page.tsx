// Danh sách đơn hàng. Cột đầu tiên là "Còn nợ + nợ bao lâu" và bảng xếp theo đó:
// thứ cần xử lý trước nằm ngay đầu màn, không phải đi tìm.
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Receipt } from 'lucide-react'
import type { SpaOrder, SpaOrderStatus } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { SpaRange } from './finance/parts'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { spaOrderI18n } from '@/i18n/spa-order'
import { SpaShell } from './spa-shell'
import { useOrderList, type SpaDebtBucketRow } from './order/api'
import { dmyHm, vnd, vndShort } from './order/format'
import { EmptyState, ErrorState, Panel, SPA, StatusBadge, TableSkeleton } from './order/parts'

const STATUSES: SpaOrderStatus[] = ['cho_thanh_toan', 'ghi_no', 'da_thanh_toan', 'huy']
const BUCKET_TONE: Record<SpaDebtBucketRow['key'], string> = {
  '0-7': SPA.ok,
  '8-30': SPA.gold,
  '31-90': SPA.warn,
  '90+': SPA.danger,
}

export function SpaOrdersPage() {
  const t = spaOrderI18n.useT()
  const [status, setStatus] = useState<string>('')
  const [hasDebt, setHasDebt] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)

  const params = useMemo(
    () => ({
      status: status || undefined,
      has_debt: hasDebt ? '1' : undefined,
      from: from || undefined,
      to: to ? `${to}T23:59:59` : undefined,
      sort: 'debt',
      page: String(page),
      size: '20',
    }),
    [status, hasDebt, from, to, page],
  )
  const list = useOrderList(params)
  const filtered = !!(status || hasDebt || from || to)
  const clear = () => {
    setStatus('')
    setHasDebt(false)
    setFrom('')
    setTo('')
    setPage(1)
  }

  const buckets = list.data?.debt_buckets ?? []
  const totalDebt = buckets.reduce((a, b) => a + b.debt, 0)
  const pages = Math.max(1, Math.ceil((list.data?.total ?? 0) / (list.data?.size ?? 20)))

  return (
    <SpaShell title={t('orders.title')}>
      {/* Dải công nợ theo tuổi nợ: nhìn một cái là biết tiền đang kẹt ở đâu. */}
      <Panel title={t('orders.debtStrip')} className="mb-4">
        {list.isPending ? (
          <TableSkeleton rows={1} cols={4} />
        ) : totalDebt === 0 ? (
          <p className="text-sm" style={{ color: SPA.muted }}>{t('orders.debtStrip.none')}</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {buckets.map((b) => (
              <button
                key={b.key}
                type="button"
                className="min-w-0 rounded-xl p-3 text-left transition hover:opacity-85"
                style={{ background: SPA.surface2, borderLeft: `3px solid ${BUCKET_TONE[b.key]}` }}
                onClick={() => {
                  setHasDebt(true)
                  setPage(1)
                }}
              >
                <p className="text-xs" style={{ color: SPA.muted }}>{t(`orders.bucket.${b.key}` as never)}</p>
                <p className="spa-num text-lg font-semibold" style={{ color: BUCKET_TONE[b.key], fontVariantNumeric: 'tabular-nums' }}>
                  {vndShort(b.debt)}
                </p>
                <div className="my-2 h-1.5 overflow-hidden rounded-full bg-current/10" aria-hidden>
                  <div className="metric-fill h-full rounded-full" style={{ background: BUCKET_TONE[b.key], width: (b.debt / totalDebt * 100) + '%' }} />
                </div>
                <p className="text-xs" style={{ color: SPA.muted }}>{t('orders.count', { n: b.orders })}</p>
              </button>
            ))}
          </div>
        )}
      </Panel>

      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <ToggleGroup type="single" value={status} onValueChange={(v) => { setStatus(v); setPage(1) }}>
            {STATUSES.map((s) => (
              <ToggleGroupItem key={s} value={s}>{t(`status.${s}` as never)}</ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Button size="sm" variant={hasDebt ? 'default' : 'outline'} onClick={() => { setHasDebt((v) => !v); setPage(1) }}>
            {t('orders.filter.hasDebt')}
          </Button>
          {filtered ? <Button size="sm" variant="ghost" onClick={clear}>{t('orders.filter.clear')}</Button> : null}
        </div>

        <div className="mb-3"><SpaRange from={from} to={to} onChange={(start, end) => {
          setFrom(start); setTo(end); setPage(1)
        }} /></div>
        {list.isPending ? (
          <TableSkeleton rows={8} cols={7} />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : (list.data?.items.length ?? 0) === 0 ? (
          <EmptyState
            icon={<Receipt className="size-5" />}
            title={filtered ? t('orders.empty.filtered') : t('orders.empty.first')}
            action={
              filtered ? (
                <Button size="sm" variant="outline" onClick={clear}>{t('orders.filter.clear')}</Button>
              ) : (
                <Button size="sm" asChild><Link to="/spa/pos">{t('orders.openPos')}</Link></Button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-48">{t('orders.col.debt')}</TableHead>
                  <TableHead>{t('orders.col.code')}</TableHead>
                  <TableHead>{t('orders.col.customer')}</TableHead>
                  <TableHead>{t('orders.col.items')}</TableHead>
                  <TableHead className="text-right">{t('orders.col.total')}</TableHead>
                  <TableHead className="text-right">{t('orders.col.paid')}</TableHead>
                  <TableHead>{t('orders.col.status')}</TableHead>
                  <TableHead>{t('orders.col.time')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(list.data?.items ?? []).map((o) => (
                  <OrderRow key={o.id} o={o} />
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {pages > 1 ? (
          <div className="mt-3 flex items-center justify-end gap-2">
            <span className="text-xs" style={{ color: SPA.muted }}>{t('orders.count', { n: list.data?.total ?? 0 })}</span>
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{t('orders.prev')}</Button>
            <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>{t('orders.next')}</Button>
          </div>
        ) : null}
      </Panel>
    </SpaShell>
  )
}

function OrderRow({ o }: { o: SpaOrder }) {
  const t = spaOrderI18n.useT()
  const owed = o.status !== 'huy' && o.debt > 0
  const days = o.debt_age_days ?? 0
  const tone = !owed ? SPA.muted : days > 90 ? SPA.danger : days > 30 ? SPA.warn : SPA.gold
  const items = (o.lines ?? []).map((l) => l.name_snapshot).join(' · ')
  return (
    <TableRow>
      <TableCell>
        {owed ? (
          <div>
            <p className="spa-num text-sm font-semibold" style={{ color: tone, fontVariantNumeric: 'tabular-nums' }}>{vnd(o.debt)}</p>
            <p className="text-xs" style={{ color: SPA.muted }}>{t('orders.debtDays', { days })}</p>
          </div>
        ) : (
          <span className="text-xs" style={{ color: SPA.muted }}>{t('orders.noDebt')}</span>
        )}
      </TableCell>
      <TableCell>
        <Link to={`/spa/orders/${o.id}`} className="text-sm font-medium underline-offset-4 hover:underline" style={{ color: SPA.fg }}>
          {o.code}
        </Link>
      </TableCell>
      <TableCell className="text-sm" style={{ color: SPA.body }}>{o.customer_name ?? '—'}</TableCell>
      <TableCell className="max-w-64 truncate text-xs" style={{ color: SPA.muted }}>{items}</TableCell>
      <TableCell className="spa-num text-right text-sm" style={{ color: SPA.body, fontVariantNumeric: 'tabular-nums' }}>{vnd(o.total)}</TableCell>
      <TableCell className="spa-num text-right text-sm" style={{ color: SPA.body, fontVariantNumeric: 'tabular-nums' }}>{vnd(o.paid)}</TableCell>
      <TableCell><StatusBadge status={o.status} /></TableCell>
      <TableCell className="text-xs" style={{ color: SPA.muted }}>{dmyHm(o.ordered_at)}</TableCell>
    </TableRow>
  )
}
