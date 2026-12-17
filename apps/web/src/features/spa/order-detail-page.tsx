import { SePayPanel, useSePay } from './order/sepay'
// Chi tiết một đơn: dòng đơn, tổng tiền, lịch sử thanh toán, hoa hồng (giấu sau phần mở rộng)
// và nhật ký thay đổi. Một nút chính duy nhất: "Ghi nhận thu".
// Hoàn tiền, huỷ phiếu thu và huỷ đơn đều phải qua hộp thoại xác nhận có lý do.
import { useMemo, useState, useEffect } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { ArrowLeft, ChevronDown, ChevronRight, Printer, Undo2, XCircle } from 'lucide-react'
import { spaComputeTotals, type SpaPayMethod } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { spaOrderI18n } from '@/i18n/spa-order'
import { SpaShell } from './spa-shell'
import {
  useAddPayment, useCancelOrder, useOrder, useOrderAudit, useOrderCommissions,
  useRefund, useReversePayment, useSaveCommissions,
} from './order/api'
import { dmyHm, parseMoney, vnd } from './order/format'
import {
  ConfirmWithReason, EmptyState, ErrorState, MethodSelect, MoneyBlock, MoneyRow,
  Panel, PrepaidCardSelect, SPA, Spinner, StatusBadge, TableSkeleton, useSpaErrorText,
} from './order/parts'
import { useScreenContext } from '@/features/jarvis/screen-context'

export function SpaOrderDetailPage() {
  const t = spaOrderI18n.useT()
  const navigate = useNavigate()
  const { id = '' } = useParams()

  const sepay = useSePay()
  const location = useLocation()
  const [qrTarget, setQrTarget] = useState<string>()
  useEffect(() => {
    if (location.state?.sepay === true) {
      setQrTarget(id)
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [id, location, navigate])
  const order = useOrder(id)
  const audit = useOrderAudit(id)
  const [showCommission, setShowCommission] = useState(false)
  const commissions = useOrderCommissions(id, showCommission)

  const [payMethod, setPayMethod] = useState<SpaPayMethod>('tien_mat')
  const [payAmount, setPayAmount] = useState(0)
  // Ví trả trước khi thu / hoàn bằng 'tk_tra_truoc' (bắt buộc — server trả 422 prepaid_card_required nếu thiếu).
  const [payCard, setPayCard] = useState<string | undefined>()
  const [refundCard, setRefundCard] = useState<string | undefined>()
  const errText = useSpaErrorText()
  const [refundOpen, setRefundOpen] = useState(false)
  const [refundAmount, setRefundAmount] = useState(0)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [reversing, setReversing] = useState<{ id: string; code: string } | null>(null)

  const addPayment = useAddPayment(id)
  const refund = useRefund(id)
  const reverse = useReversePayment(id)
  const cancel = useCancelOrder(id)
  const od = order.data
  useScreenContext([od && { kind: 'spa.order', id: od.id, label: od.code, facts: { status: od.status } }])
  const saveCommissions = useSaveCommissions(id)

  const o = order.data
  // Tính lại tại chỗ từ chính dòng đơn: màn hình và cơ sở dữ liệu phải khớp từng đồng.
  const totals = useMemo(
    () =>
      o
        ? spaComputeTotals({
            lines: (o.lines ?? []).map((l) => ({ kind: l.kind, unit_price: l.unit_price, qty: l.qty, discount: l.discount })),
            discount_amount: o.discount_amount,
            discount_percent: o.discount_percent,
            service_charge_percent: o.service_charge_percent,
            vat_percent: o.vat_percent,
            payments: (o.payments ?? []).map((p) => ({ amount: p.amount })),
          })
        : null,
    [o],
  )

  if (order.isPending) {
    return (
      <SpaShell title={t('common.loading')}>
        <TableSkeleton rows={6} cols={5} />
      </SpaShell>
    )
  }
  if (order.isError || !o || !totals) {
    return (
      <SpaShell title={t('detail.notFound')}>
        <ErrorState error={order.error} onRetry={() => void order.refetch()} />
        <Button className="mt-3" variant="outline" asChild>
          <Link to="/spa/orders"><ArrowLeft className="size-4" /> {t('common.back')}</Link>
        </Button>
      </SpaShell>
    )
  }

  const live = o.status !== 'huy'
  const fail = (e: unknown) => toast.error(errText(e))
  const payNeedsCard = payMethod === 'tk_tra_truoc' && !payCard

  return (
    <SpaShell title={t('detail.title', { code: o.code })}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" asChild>
          <Link to="/spa/orders"><ArrowLeft className="size-4" /> {t('common.back')}</Link>
        </Button>
        <StatusBadge status={o.status} />
        <span className="text-sm" style={{ color: SPA.body }}>{o.customer_name ?? '—'}</span>
        <span className="text-xs" style={{ color: SPA.muted }}>{dmyHm(o.ordered_at)}</span>
        <span className="flex-1" />
        <Button size="sm" variant="outline" asChild>
          <a href={`/api/spa/orders/${o.id}/print`} target="_blank" rel="noreferrer"><Printer className="size-4" /> {t('common.print')}</a>
        </Button>
        {live && o.paid > 0 ? (
          <Button size="sm" variant="outline" onClick={() => { setRefundAmount(o.paid); setRefundOpen(true) }}>
            <Undo2 className="size-4" /> {t('detail.refund')}
          </Button>
        ) : null}
        {live ? (
          <Button size="sm" variant="outline" onClick={() => setCancelOpen(true)}>
            <XCircle className="size-4" /> {t('detail.cancel')}
          </Button>
        ) : null}
      </div>

      {o.status === 'huy' ? (
        <p className="mb-4 rounded-lg px-3 py-2 text-sm" style={{ background: 'color-mix(in srgb, var(--spa-danger) 12%, transparent)', color: SPA.danger }}>
          {t('status.huy')} · {o.cancel_reason ?? ''} · {dmyHm(o.cancelled_at)}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <Panel title={t('detail.lines')}>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('orders.col.items')}</TableHead>
                    <TableHead className="text-right">{t('pos.cart.qty')}</TableHead>
                    <TableHead className="text-right">{t('pos.catalog.manualPrice')}</TableHead>
                    <TableHead className="text-right">{t('pos.cart.discount')}</TableHead>
                    <TableHead className="text-right">{t('money.total')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(o.lines ?? []).map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>
                        <p className="text-sm" style={{ color: SPA.fg }}>{l.name_snapshot}</p>
                        <p className="text-xs" style={{ color: SPA.muted }}>{t(`kind.${l.kind}` as never)}</p>
                      </TableCell>
                      <TableCell className="spa-num text-right text-sm" style={{ color: SPA.body }}>{l.qty}</TableCell>
                      <TableCell className="spa-num text-right text-sm" style={{ color: SPA.body }}>{vnd(l.unit_price)}</TableCell>
                      <TableCell className="spa-num text-right text-sm" style={{ color: SPA.muted }}>{vnd(l.discount)}</TableCell>
                      <TableCell className="spa-num text-right text-sm font-medium" style={{ color: SPA.fg }}>{vnd(l.amount)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Panel>

          <Panel title={t('detail.payments')}>
            {(o.payments ?? []).length === 0 ? (
              <EmptyState title={t('detail.payments.none')} />
            ) : (
              <ul className="space-y-2">
                {(o.payments ?? []).map((p) => {
                  const reversed = (o.payments ?? []).some((x) => x.reverses_payment_id === p.id)
                  return (
                    <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg p-2.5" style={{ background: SPA.surface2 }}>
                      <div className="min-w-0">
                        <p className="text-sm" style={{ color: SPA.fg }}>
                          {p.code} · {t(`method.${p.method}` as never)}
                          {reversed ? <span className="ml-1 text-xs" style={{ color: SPA.danger }}>({t('detail.payments.reversed')})</span> : null}
                        </p>
                        <p className="truncate text-xs" style={{ color: SPA.muted }}>{dmyHm(p.paid_at)}{p.note ? ` · ${p.note}` : ''}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="spa-num text-sm font-medium" style={{ color: p.amount < 0 ? SPA.danger : SPA.ok, fontVariantNumeric: 'tabular-nums' }}>
                          {vnd(p.amount)}
                        </span>
                        {live && !reversed && !p.reverses_payment_id ? (
                          <Button size="sm" variant="ghost" onClick={() => setReversing({ id: p.id, code: p.code })}>
                            {t('detail.reverse')}
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </Panel>

          {/* Hoa hồng giấu sau phần mở rộng: không phải ai mở đơn cũng cần nhìn. */}
          <Panel>
            <button
              type="button"
              className="flex w-full items-center gap-1 text-sm font-semibold"
              style={{ color: SPA.fg }}
              onClick={() => setShowCommission((v) => !v)}
            >
              {showCommission ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
              {t('detail.commissions')}
              <span className="ml-1 text-xs font-normal" style={{ color: SPA.muted }}>
                {showCommission ? t('detail.commissions.hide') : t('detail.commissions.show')}
              </span>
            </button>
            {showCommission ? (
              <div className="mt-3">
                {commissions.isPending ? (
                  <TableSkeleton rows={3} cols={4} />
                ) : commissions.isError ? (
                  <ErrorState error={commissions.error} onRetry={() => void commissions.refetch()} />
                ) : (commissions.data?.items.length ?? 0) === 0 ? (
                  <EmptyState title={t('detail.commissions.none')} />
                ) : (
                  <CommissionTable
                    items={commissions.data!.items}
                    onSave={(rows) =>
                      saveCommissions.mutate(rows, {
                        onSuccess: () => toast.success(t('detail.commissions.saved')),
                        onError: fail,
                      })
                    }
                    saving={saveCommissions.isPending}
                  />
                )}
              </div>
            ) : null}
          </Panel>

          <Panel title={t('detail.audit')}>
            {audit.isPending ? (
              <TableSkeleton rows={3} cols={3} />
            ) : audit.isError ? (
              <ErrorState error={audit.error} onRetry={() => void audit.refetch()} />
            ) : (audit.data?.items.length ?? 0) === 0 ? (
              <EmptyState title={t('detail.audit.none')} />
            ) : (
              <ul className="space-y-1.5">
                {(audit.data?.items ?? []).map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 text-xs">
                    <span style={{ color: SPA.body }}>{a.entity} · {a.action}</span>
                    <span style={{ color: SPA.muted }}>{dmyHm(a.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel>
            <MoneyBlock totals={totals} />
            <div className="mt-2 border-t pt-2" style={{ borderColor: SPA.border }}>
              <MoneyRow label={t('money.paid')} value={o.paid} />
              <MoneyRow label={t('money.debt')} value={o.debt} tone={o.debt > 0 ? SPA.warn : undefined} />
            </div>
          </Panel>

          {live && o.debt > 0 && sepay.data?.enabled &&
            <SePayPanel key={id + '-' + o.debt} id={id} debt={o.debt} auto={qrTarget === id} />}
          {live && o.debt > 0 ? (
            <Panel title={t('detail.pay')}>
              <div className="space-y-2">
                <div className="space-y-1.5">
                  <Label htmlFor="pay-method">{t('pay.title')}</Label>
                  <MethodSelect id="pay-method" value={payMethod} onChange={setPayMethod} />
                </div>
                {payMethod === 'tk_tra_truoc' ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="pay-card">{t('prepaid.label')}</Label>
                    <PrepaidCardSelect id="pay-card" customerId={o.customer_id} value={payCard} onChange={setPayCard} />
                  </div>
                ) : null}
                <div className="space-y-1.5">
                  <Label htmlFor="pay-amount">{t('detail.payAmount')}</Label>
                  <Input id="pay-amount" inputMode="numeric" value={payAmount || ''} onChange={(e) => setPayAmount(parseMoney(e.target.value))} />
                  <Button size="sm" variant="ghost" onClick={() => setPayAmount(o.debt)}>{t('pay.fill')} · {vnd(o.debt)}</Button>
                </div>
                <Button
                  className="w-full"
                  size="lg"
                  disabled={payAmount <= 0 || addPayment.isPending || payNeedsCard}
                  onClick={() =>
                    addPayment.mutate(
                      { method: payMethod, amount: payAmount, prepaid_card_id: payMethod === 'tk_tra_truoc' ? payCard : undefined },
                      { onSuccess: () => { setPayAmount(0); toast.success(t('detail.pay')) }, onError: fail },
                    )
                  }
                >
                  {addPayment.isPending ? <Spinner /> : null}
                  {t('detail.pay')}
                </Button>
              </div>
            </Panel>
          ) : null}
        </div>
      </div>

      {/* ---------------- hành động không đảo ngược được ---------------- */}
      <ConfirmWithReason
        open={refundOpen}
        onOpenChange={setRefundOpen}
        title={t('confirm.refund.title')}
        body={t('confirm.refund.body')}
        okLabel={t('confirm.refund.ok', { amount: vnd(refundAmount) })}
        extra={
          <div className="space-y-1.5">
            <Label htmlFor="refund-amount">{t('detail.payAmount')}</Label>
            <Input id="refund-amount" inputMode="numeric" value={refundAmount || ''} onChange={(e) => setRefundAmount(parseMoney(e.target.value))} />
            <MethodSelect value={payMethod} onChange={setPayMethod} />
            {payMethod === 'tk_tra_truoc' ? (
              <PrepaidCardSelect customerId={o.customer_id} value={refundCard} onChange={setRefundCard} mode="refund" />
            ) : null}
          </div>
        }
        onConfirm={(reason) =>
          refund.mutate(
            { method: payMethod, amount: refundAmount, reason, prepaid_card_id: payMethod === 'tk_tra_truoc' ? refundCard : undefined },
            { onSuccess: () => { setRefundOpen(false); toast.success(t('detail.refund')) }, onError: fail },
          )
        }
      />

      <ConfirmWithReason
        open={!!reversing}
        onOpenChange={(v) => !v && setReversing(null)}
        title={t('confirm.reverse.title', { code: reversing?.code ?? '' })}
        body={t('confirm.reverse.body')}
        okLabel={t('confirm.reverse.ok')}
        onConfirm={(reason) =>
          reversing &&
          reverse.mutate(
            { paymentId: reversing.id, reason },
            { onSuccess: () => { setReversing(null); toast.success(t('detail.reverse')) }, onError: fail },
          )
        }
      />

      <ConfirmWithReason
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={t('confirm.cancel.title')}
        body={t('confirm.cancel.body')}
        okLabel={t('confirm.cancel.ok')}
        onConfirm={(reason) =>
          cancel.mutate(
            { reason },
            {
              onSuccess: () => { setCancelOpen(false); toast.success(t('detail.cancel')); void navigate('/spa/orders') },
              onError: fail,
            },
          )
        }
      />
    </SpaShell>
  )
}

interface CommissionRow {
  id: string
  staff_id: string
  staff_name: string | null
  line_name: string | null
  role: string
  basis: string
  rate: number
  revenue: number
  amount: number
  paid_at: string | null
}

function CommissionTable({ items, onSave, saving }: { items: CommissionRow[]; onSave: (rows: { id: string; amount: number }[]) => void; saving: boolean }) {
  const t = spaOrderI18n.useT()
  const [edits, setEdits] = useState<Record<string, number>>({})
  const dirty = Object.keys(edits).length > 0
  return (
    <div>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('common.staff')}</TableHead>
              <TableHead>{t('detail.commissions.role')}</TableHead>
              <TableHead>{t('detail.commissions.basis')}</TableHead>
              <TableHead className="text-right">{t('money.subtotal')}</TableHead>
              <TableHead className="text-right">{t('detail.commissions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="text-sm" style={{ color: SPA.fg }}>
                  {c.staff_name ?? c.staff_id}
                  <span className="block text-xs" style={{ color: SPA.muted }}>{c.line_name ?? ''}</span>
                </TableCell>
                <TableCell className="text-xs" style={{ color: SPA.body }}>{t(`role.${c.role}` as never)}</TableCell>
                <TableCell className="text-xs" style={{ color: SPA.body }}>
                  {t(`basis.${c.basis}` as never)}{c.basis === 'phan_tram' ? ` ${c.rate}%` : ''}
                </TableCell>
                <TableCell className="spa-num text-right text-sm" style={{ color: SPA.muted }}>{vnd(c.revenue)}</TableCell>
                <TableCell className="text-right">
                  <Input
                    className="h-8 w-28 text-right"
                    inputMode="numeric"
                    disabled={!!c.paid_at}
                    value={edits[c.id] ?? c.amount}
                    onChange={(e) => setEdits((prev) => ({ ...prev, [c.id]: parseMoney(e.target.value) }))}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {dirty ? (
        <Button
          className="mt-2"
          size="sm"
          disabled={saving}
          onClick={() => onSave(Object.entries(edits).map(([id, amount]) => ({ id, amount })))}
        >
          {saving ? <Spinner /> : null}
          {t('common.save')}
        </Button>
      ) : null}
    </div>
  )
}
