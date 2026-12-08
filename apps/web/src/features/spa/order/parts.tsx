// Mảnh giao diện dùng chung cho POS, danh sách đơn và chi tiết đơn.
import { useState, type ReactNode } from 'react'
import { AlertTriangle, Inbox, Loader2, Plus } from 'lucide-react'
import type { SpaOrderStatus, SpaPayMethod, SpaOrderTotals } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Textarea } from '@/components/ui/textarea'
import { spaOrderI18n } from '@/i18n/spa-order'
import { SpaApiError } from './api'
import { parseMoney, parsePercent, vnd } from './format'

const SPA = {
  surface: 'var(--spa-surface)',
  surface2: 'var(--spa-surface-2)',
  border: 'var(--spa-border)',
  fg: 'var(--spa-fg)',
  body: 'var(--spa-fg-body)',
  muted: 'var(--spa-fg-muted)',
  gold: 'var(--spa-gold)',
  ok: 'var(--spa-ok)',
  warn: 'var(--spa-warn)',
  danger: 'var(--spa-danger)',
}
export { SPA }

/** Khung thẻ theo token màu riêng của Lenxy SMP. */
export function Panel({ title, action, children, className = '' }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section
      className={`rounded-xl border p-4 ${className}`}
      style={{ background: SPA.surface, borderColor: SPA.border }}
    >
      {title ? (
        <header className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold" style={{ color: SPA.fg }}>{title}</h2>
          {action}
        </header>
      ) : null}
      {children}
    </section>
  )
}

const STATUS_STYLE: Record<SpaOrderStatus, { bg: string; fg: string }> = {
  nhap: { bg: 'rgba(150,140,129,.18)', fg: SPA.muted },
  cho_thanh_toan: { bg: 'rgba(254,177,82,.14)', fg: SPA.gold },
  ghi_no: { bg: 'rgba(242,131,75,.16)', fg: SPA.warn },
  da_thanh_toan: { bg: 'rgba(95,211,154,.14)', fg: SPA.ok },
  huy: { bg: 'rgba(242,105,94,.14)', fg: SPA.danger },
}

export function StatusBadge({ status }: { status: SpaOrderStatus }) {
  const t = spaOrderI18n.useT()
  const s = STATUS_STYLE[status] ?? STATUS_STYLE.nhap
  return (
    <Badge variant="outline" style={{ background: s.bg, color: s.fg, borderColor: 'transparent' }}>
      {t(`status.${status}` as never)}
    </Badge>
  )
}

/** Trạng thái tải: skeleton đúng hình dạng bảng chứ không phải vòng xoay giữa màn. */
export function TableSkeleton({ rows = 6, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-2" aria-busy="true">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-3">
          {Array.from({ length: cols }).map((__, c) => (
            <Skeleton key={c} className="h-8 flex-1" style={{ opacity: 1 - r * 0.1 }} />
          ))}
        </div>
      ))}
    </div>
  )
}

export function EmptyState({ icon, title, hint, action }: { icon?: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-6 py-10 text-center" style={{ borderColor: SPA.border }}>
      <span style={{ color: SPA.muted }}>{icon ?? <Inbox className="size-5" />}</span>
      <p className="text-sm font-medium" style={{ color: SPA.fg }}>{title}</p>
      {hint ? <p className="max-w-md text-xs" style={{ color: SPA.muted }}>{hint}</p> : null}
      {action}
    </div>
  )
}

/** Trạng thái lỗi: nói cái gì hỏng và làm gì tiếp, luôn có nút thử lại. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const t = spaOrderI18n.useT()
  const e = error instanceof SpaApiError ? error : null
  const notReady = e?.status === 404 || e?.code === 'server'
  return (
    <div className="rounded-lg border px-4 py-5" style={{ borderColor: 'rgba(242,105,94,.4)', background: 'rgba(242,105,94,.07)' }}>
      <p className="flex items-center gap-2 text-sm font-medium" style={{ color: SPA.danger }}>
        <AlertTriangle className="size-4" /> {t('error.title')}
      </p>
      <p className="mt-1 text-xs" style={{ color: SPA.body }}>
        {error instanceof Error ? error.message : t('error.hint')}
      </p>
      {notReady ? <p className="mt-1 text-xs" style={{ color: SPA.muted }}>{t('error.slice')}</p> : null}
      {onRetry ? (
        <Button className="mt-3" size="sm" variant="outline" onClick={onRetry}>{t('common.retry')}</Button>
      ) : null}
    </div>
  )
}

export const PAY_METHODS: SpaPayMethod[] = [
  'tien_mat', 'chuyen_khoan', 'the_atm', 'visa_master', 'momo', 'mpos',
  'payon_qr', 'payoo', 'payoo_qr', 'tk_thuong', 'tk_tra_truoc', 'khac',
]

export function MethodSelect({ value, onChange, id }: { value: SpaPayMethod; onChange: (v: SpaPayMethod) => void; id?: string }) {
  const t = spaOrderI18n.useT()
  return (
    <Select value={value} onValueChange={(v) => onChange(v as SpaPayMethod)}>
      <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>
        {PAY_METHODS.map((m) => (
          <SelectItem key={m} value={m}>{t(`method.${m}` as never)}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** Một dòng tiền: nhãn bên trái, số bên phải, số luôn thẳng cột. */
export function MoneyRow({ label, value, strong, tone }: { label: ReactNode; value: number; strong?: boolean; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1">
      <span className={strong ? 'text-sm font-semibold' : 'text-xs'} style={{ color: strong ? SPA.fg : SPA.muted }}>{label}</span>
      <span
        className={`spa-num ${strong ? 'text-base font-semibold' : 'text-sm'}`}
        style={{ color: tone ?? (strong ? SPA.gold : SPA.body), fontVariantNumeric: 'tabular-nums' }}
      >
        {vnd(value)}
      </span>
    </div>
  )
}

export interface Adjustments {
  discount_amount: number
  discount_percent: number
  service_charge_percent: number
  vat_percent: number
}

export const EMPTY_ADJ: Adjustments = { discount_amount: 0, discount_percent: 0, service_charge_percent: 0, vat_percent: 0 }

/**
 * Khối tiền theo đúng thứ tự của 04-business-rules.md mục 1.
 * Các dòng đang bằng 0 (giảm giá, phụ thu, VAT) gộp thành một dòng "chưa áp dụng"
 * kèm nút Thêm điều chỉnh — thu ngân không phải nhìn ba dòng 0đ mỗi lần bán.
 */
export function MoneyBlock({
  totals,
  adj,
  onChange,
}: {
  totals: SpaOrderTotals
  adj?: Adjustments
  onChange?: (next: Adjustments) => void
}) {
  const t = spaOrderI18n.useT()
  const [open, setOpen] = useState(false)
  const editable = !!adj && !!onChange

  const idle: string[] = []
  if (totals.discount === 0) idle.push(t('money.discount'))
  if (totals.service_charge === 0) idle.push(t('money.serviceCharge'))
  if (totals.vat === 0) idle.push(t('money.vat'))
  const showPanel = editable && (open || idle.length < 3)

  const set = (patch: Partial<Adjustments>) => onChange?.({ ...(adj as Adjustments), ...patch })

  return (
    <div>
      <MoneyRow label={t('money.subtotal')} value={totals.subtotal} />
      {totals.discount !== 0 ? <MoneyRow label={t('money.discount')} value={-totals.discount} /> : null}
      {totals.discount !== 0 ? <MoneyRow label={t('money.afterDiscount')} value={totals.after_discount} /> : null}
      {totals.service_charge !== 0 ? <MoneyRow label={t('money.serviceCharge')} value={totals.service_charge} /> : null}
      {totals.vat !== 0 ? <MoneyRow label={t('money.vat')} value={totals.vat} /> : null}

      {idle.length > 0 ? (
        <div className="flex items-center justify-between gap-2 border-t py-2" style={{ borderColor: SPA.border }}>
          <span className="text-xs" style={{ color: SPA.muted }}>
            {t('money.idleHint', { names: idle.join(' · ') })}
          </span>
          {editable ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => setOpen((v) => !v)}>
              <Plus className="size-3.5" /> {open ? t('money.hideAdjustment') : t('money.addAdjustment')}
            </Button>
          ) : (
            <span className="text-xs" style={{ color: SPA.muted }}>{t('money.idle')}</span>
          )}
        </div>
      ) : null}

      {showPanel && adj ? (
        <div className="mb-2 grid grid-cols-2 gap-2 rounded-lg p-3" style={{ background: SPA.surface2 }}>
          <div className="space-y-1">
            <Label htmlFor="adj-da" className="text-xs">{t('money.discountAmount')}</Label>
            <Input id="adj-da" inputMode="numeric" value={adj.discount_amount || ''} onChange={(e) => set({ discount_amount: parseMoney(e.target.value) })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="adj-dp" className="text-xs">{t('money.discountPercent')}</Label>
            <Input id="adj-dp" inputMode="decimal" value={adj.discount_percent || ''} onChange={(e) => set({ discount_percent: parsePercent(e.target.value) })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="adj-sc" className="text-xs">{t('money.serviceChargePercent')}</Label>
            <Input id="adj-sc" inputMode="decimal" value={adj.service_charge_percent || ''} onChange={(e) => set({ service_charge_percent: parsePercent(e.target.value) })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="adj-vat" className="text-xs">{t('money.vatPercent')}</Label>
            <Input id="adj-vat" inputMode="decimal" value={adj.vat_percent || ''} onChange={(e) => set({ vat_percent: parsePercent(e.target.value) })} />
          </div>
          <p className="col-span-2 text-xs" style={{ color: SPA.muted }}>{t('money.maxRule')}</p>
        </div>
      ) : null}

      <div className="border-t pt-1" style={{ borderColor: SPA.border }}>
        <MoneyRow label={t('money.total')} value={totals.total} strong />
      </div>
    </div>
  )
}

/**
 * Hộp thoại xác nhận cho hành động không đảo ngược được (hoàn tiền, huỷ phiếu thu, huỷ đơn).
 * Luôn bắt nhập lý do: dấu vết là thứ duy nhất còn lại sau khi tiền đã đi.
 */
export function ConfirmWithReason({
  open,
  onOpenChange,
  title,
  body,
  okLabel,
  destructive = true,
  onConfirm,
  extra,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  title: string
  body: string
  okLabel: string
  destructive?: boolean
  onConfirm: (reason: string) => void
  extra?: ReactNode
}) {
  const t = spaOrderI18n.useT()
  const [reason, setReason] = useState('')
  return (
    <AlertDialog
      open={open}
      onOpenChange={(v) => {
        if (!v) setReason('')
        onOpenChange(v)
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{body}</AlertDialogDescription>
        </AlertDialogHeader>
        {extra}
        <div className="space-y-1.5">
          <Label htmlFor="confirm-reason">{t('common.reason')}</Label>
          <Textarea id="confirm-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          {reason.trim() ? null : <p className="text-xs" style={{ color: SPA.muted }}>{t('confirm.needReason')}</p>}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            disabled={!reason.trim()}
            className={destructive ? 'bg-destructive text-white hover:bg-destructive/90' : ''}
            onClick={(e) => {
              if (!reason.trim()) {
                e.preventDefault()
                return
              }
              onConfirm(reason.trim())
              setReason('')
            }}
          >
            {okLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function Spinner() {
  return <Loader2 className="size-4 animate-spin" />
}
