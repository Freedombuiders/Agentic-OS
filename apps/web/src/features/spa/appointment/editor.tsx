// Panel tạo / sửa lịch hẹn: khách, ngày giờ, loại lịch, dịch vụ, KTV, ghi chú, nhắc SMS.
// Giờ kết thúc không nhập tay — luôn là giờ bắt đầu + tổng duration_min của dịch vụ đã chọn.
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Loader2, Receipt, RefreshCw, Search, TriangleAlert } from 'lucide-react'
import type { SpaAppointment, SpaAppointmentInput, SpaApptKind, SpaApptStatus } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { spaApptI18n } from '@/i18n/spa-appointment'
import {
  SpaApiError,
  useApptCustomers,
  useApptServices,
  useApptStaff,
  useAssignAppt,
  useApptStatus,
  useCreateAppt,
  useCreateOrderFromAppt,
  useRemindAppt,
  useUpdateAppt,
} from './api'
import { SPA_APPT_KIND_ORDER, SpaApptStatusBadge } from './status'
import { hhmm, toIsoVn } from './util'

export interface ApptEditorSeed {
  /** Lịch đang sửa; bỏ trống là tạo mới. */
  appt?: SpaAppointment | null
  date: string
  time?: string
  staffId?: string
  /** Khách chọn sẵn khi mở từ hồ sơ khách (?customer_id=…). */
  customer?: { id: string; name: string }
}

const REPEAT_OPTIONS = [
  { value: '', key: 'form.repeat.none' as const },
  { value: 'FREQ=DAILY;INTERVAL=1', key: 'form.repeat.daily' as const },
  { value: 'FREQ=WEEKLY;INTERVAL=1', key: 'form.repeat.weekly' as const },
  { value: 'FREQ=MONTHLY;INTERVAL=1', key: 'form.repeat.monthly' as const },
]

const selectStyle = { borderColor: 'var(--spa-border)', background: 'var(--spa-surface-2)', color: 'var(--spa-fg-body)' }
const SELECT_CLASS = 'h-9 w-full rounded-[9px] border px-2 text-[13px] outline-none focus-visible:ring-2'

/** Dịch lỗi API thành toast dễ hiểu: trùng giờ KTV và dịch vụ thiếu thời lượng nói rõ nguyên nhân. */
function reportError(e: unknown): void {
  if (e instanceof SpaApiError) {
    if (e.code === 'staff_busy' && e.clashes?.length) {
      const c = e.clashes[0]
      toast.error(e.message, { description: `${c.code} · ${hhmm(c.start_at)}–${hhmm(c.end_at)} · ${c.customer_name ?? ''}` })
      return
    }
    toast.error(e.message)
    return
  }
  toast.error(e instanceof Error ? e.message : 'Lỗi không xác định.')
}

export function SpaApptEditor({
  seed,
  open,
  onOpenChange,
}: {
  seed: ApptEditorSeed | null
  open: boolean
  onOpenChange: (v: boolean) => void
}) {
  const t = spaApptI18n.useT()
  const editing = seed?.appt ?? null

  const services = useApptServices()
  const staff = useApptStaff()
  const [customerQuery, setCustomerQuery] = useState('')
  const customers = useApptCustomers(customerQuery)

  const [customerId, setCustomerId] = useState<string>('')
  const [customerLabel, setCustomerLabel] = useState<string>('')
  const [walkinName, setWalkinName] = useState('')
  const [walkinPhone, setWalkinPhone] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('09:00')
  const [kind, setKind] = useState<SpaApptKind>('mac_dinh')
  const [serviceIds, setServiceIds] = useState<string[]>([])
  const [staffIds, setStaffIds] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [remind, setRemind] = useState(false)
  const [repeat, setRepeat] = useState('')

  // Nạp lại form mỗi lần mở panel, theo lịch đang sửa hoặc theo ô trống vừa bấm trên lưới.
  useEffect(() => {
    if (!open || !seed) return
    const a = seed.appt
    setCustomerId(a?.customer_id ?? seed.customer?.id ?? '')
    setCustomerLabel(a?.customer_name ?? seed.customer?.name ?? '')
    setWalkinName(a?.walkin_name ?? '')
    setWalkinPhone(a?.walkin_phone ?? '')
    setDate(a ? a.start_at.slice(0, 10) : seed.date)
    setTime(a ? hhmm(a.start_at) : (seed.time ?? '09:00'))
    setKind((a?.kind ?? 'mac_dinh') as SpaApptKind)
    setServiceIds(a ? a.services.map((s) => s.service_id) : [])
    setStaffIds(a ? a.staff.map((s) => s.staff_id) : seed.staffId ? [seed.staffId] : [])
    setNote(a?.note ?? '')
    setRemind(!!a?.remind_sms)
    setRepeat(a?.repeat_rule ?? '')
    setCustomerQuery('')
  }, [open, seed])

  const serviceList = services.data ?? []
  const totalMin = useMemo(
    () => serviceIds.reduce((n, id) => n + (serviceList.find((s) => s.id === id)?.duration_min ?? 0), 0),
    [serviceIds, serviceList],
  )
  const endTime = useMemo(() => {
    if (!time || totalMin <= 0) return '—'
    const [h, m] = time.split(':').map(Number)
    const total = h * 60 + m + totalMin
    return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
  }, [time, totalMin])

  const zeroPicked = serviceIds.filter((id) => (serviceList.find((s) => s.id === id)?.duration_min ?? 0) <= 0)

  const create = useCreateAppt()
  const update = useUpdateAppt()
  const status = useApptStatus()
  const assign = useAssignAppt()
  const order = useCreateOrderFromAppt()
  const remindM = useRemindAppt()
  const busy = create.isPending || update.isPending || status.isPending || assign.isPending || order.isPending

  const catalogBroken = services.isError || staff.isError

  async function save() {
    const payload: SpaAppointmentInput = {
      customer_id: customerId || undefined,
      walkin_name: customerId ? undefined : walkinName || undefined,
      walkin_phone: customerId ? undefined : walkinPhone || undefined,
      kind,
      start_at: toIsoVn(date, time),
      note: note || undefined,
      remind_sms: remind,
      repeat_rule: repeat || undefined,
      service_ids: serviceIds,
      staff_ids: staffIds,
    }
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, patch: payload })
        toast.success(t('toast.updated'))
      } else {
        const r = await create.mutateAsync(payload)
        toast.success(t('toast.created', { code: r.appointment.code }))
        if (r.repeats.length > 0) toast.message(t('toast.createdRepeats', { n: r.repeats.length }))
        if (r.skipped.length > 0) toast.warning(t('toast.skipped', { n: r.skipped.length }))
      }
      onOpenChange(false)
    } catch (e) {
      reportError(e)
    }
  }

  async function move(next: SpaApptStatus) {
    if (!editing) return
    try {
      await status.mutateAsync({ id: editing.id, status: next })
      toast.success(t('toast.status'))
      onOpenChange(false)
    } catch (e) {
      reportError(e)
    }
  }

  async function claim() {
    if (!editing || staffIds.length === 0) return
    try {
      await assign.mutateAsync({ id: editing.id, staffIds })
      toast.success(t('toast.assigned'))
      onOpenChange(false)
    } catch (e) {
      reportError(e)
    }
  }

  async function makeOrder() {
    if (!editing) return
    try {
      const r = await order.mutateAsync(editing.id)
      toast.success(t('toast.order', { code: r.order.code }))
      onOpenChange(false)
    } catch (e) {
      reportError(e)
    }
  }

  const canSave = !busy && !catalogBroken && serviceIds.length > 0 && zeroPicked.length === 0 && !!date && !!time

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="spa-theme flex w-full flex-col gap-0 overflow-y-auto sm:max-w-[520px]" style={{ background: 'var(--spa-surface)' }}>
        <SheetHeader>
          <SheetTitle style={{ color: 'var(--spa-fg)' }}>
            {editing ? t('form.editTitle', { code: editing.code }) : t('form.createTitle')}
          </SheetTitle>
          <SheetDescription style={{ color: 'var(--spa-fg-muted)' }}>{t('form.desc')}</SheetDescription>
        </SheetHeader>

        {catalogBroken && (
          <div className="mx-4 mb-2 flex items-start gap-2 rounded-[9px] border p-2 text-[12px]" style={{ borderColor: 'var(--spa-danger)', color: 'var(--spa-fg-body)' }}>
            <TriangleAlert className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--spa-danger)' }} aria-hidden />
            <div>
              <p>{t('form.catalogError')}</p>
              <Button variant="outline" size="sm" className="mt-2 h-7" onClick={() => { void services.refetch(); void staff.refetch() }}>
                <RefreshCw className="size-3" /> {t('state.retry')}
              </Button>
            </div>
          </div>
        )}

        <div className="flex-1 space-y-3 px-4 pb-4">
          {/* khách hàng */}
          <div className="space-y-1">
            <p className="text-[11px]" style={{ color: 'var(--spa-fg-label)' }}>{t('form.customer')}</p>
            {customerId ? (
              <div className="flex items-center justify-between rounded-[9px] border px-2 py-1.5" style={{ borderColor: 'var(--spa-border)' }}>
                <span className="text-[13px]" style={{ color: 'var(--spa-fg)' }}>{customerLabel || customerId}</span>
                <Button variant="ghost" size="sm" className="h-6 text-[11px]" onClick={() => { setCustomerId(''); setCustomerLabel('') }}>
                  {t('form.walkin')}
                </Button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="absolute top-2.5 left-2 size-3.5" style={{ color: 'var(--spa-fg-muted)' }} aria-hidden />
                  <Input
                    value={customerQuery}
                    onChange={(e) => setCustomerQuery(e.target.value)}
                    placeholder={t('form.customerSearch')}
                    className="h-9 pl-7 text-[13px]"
                  />
                </div>
                {customerQuery.length >= 2 && (customers.data ?? []).length > 0 && (
                  <ul className="max-h-36 overflow-y-auto rounded-[9px] border" style={{ borderColor: 'var(--spa-border)' }}>
                    {(customers.data ?? []).map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          className="block w-full px-2 py-1.5 text-left text-[12px] hover:bg-[var(--spa-hover)]"
                          onClick={() => { setCustomerId(c.id); setCustomerLabel(c.full_name) }}
                        >
                          {c.full_name}
                          <span className="spa-num ml-2 text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{c.phone ?? ''}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Input value={walkinName} onChange={(e) => setWalkinName(e.target.value)} placeholder={t('form.walkinName')} className="h-9 text-[13px]" />
                  <Input value={walkinPhone} onChange={(e) => setWalkinPhone(e.target.value)} placeholder={t('form.walkinPhone')} className="h-9 text-[13px]" />
                </div>
              </>
            )}
          </div>

          {/* ngày giờ + loại */}
          <div className="grid grid-cols-3 gap-2">
            <label className="flex flex-col gap-1 text-[11px]" style={{ color: 'var(--spa-fg-label)' }}>
              {t('form.date')}
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9 text-[13px]" />
            </label>
            <label className="flex flex-col gap-1 text-[11px]" style={{ color: 'var(--spa-fg-label)' }}>
              {t('form.time')}
              <Input type="time" step={900} value={time} onChange={(e) => setTime(e.target.value)} className="h-9 text-[13px]" />
            </label>
            <label className="flex flex-col gap-1 text-[11px]" style={{ color: 'var(--spa-fg-label)' }}>
              {t('form.kind')}
              <select className={SELECT_CLASS} style={selectStyle} value={kind} onChange={(e) => setKind(e.target.value as SpaApptKind)}>
                {SPA_APPT_KIND_ORDER.map((k) => (
                  <option key={k} value={k}>{t(`kind.${k}`)}</option>
                ))}
              </select>
            </label>
          </div>

          {/* dịch vụ */}
          <div className="space-y-1">
            <p className="text-[11px]" style={{ color: 'var(--spa-fg-label)' }}>{t('form.services')}</p>
            {services.isLoading ? (
              <p className="text-[12px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('state.loading')}</p>
            ) : serviceList.length === 0 ? (
              <p className="text-[12px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('form.noService')}</p>
            ) : (
              <ul className="max-h-44 space-y-0.5 overflow-y-auto rounded-[9px] border p-1" style={{ borderColor: 'var(--spa-border)' }}>
                {serviceList.map((s) => {
                  const bad = (s.duration_min ?? 0) <= 0
                  return (
                    <li key={s.id}>
                      <label className="flex items-center gap-2 rounded px-1 py-1 text-[12px] hover:bg-[var(--spa-hover)]">
                        <input
                          type="checkbox"
                          checked={serviceIds.includes(s.id)}
                          disabled={bad}
                          onChange={(e) => setServiceIds((prev) => (e.target.checked ? [...prev, s.id] : prev.filter((x) => x !== s.id)))}
                        />
                        <span className="flex-1 truncate" style={{ color: bad ? 'var(--spa-fg-muted)' : 'var(--spa-fg-body)' }}>{s.name}</span>
                        <span className="spa-num text-[11px]" style={{ color: bad ? 'var(--spa-danger)' : 'var(--spa-fg-muted)' }}>
                          {t('table.minutes', { n: s.duration_min ?? 0 })}
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="spa-num text-[11px]" style={{ color: totalMin > 0 ? 'var(--spa-gold)' : 'var(--spa-fg-muted)' }}>
              {totalMin > 0 ? t('form.total', { n: totalMin, end: endTime }) : t('form.servicesHint')}
            </p>
          </div>

          {/* KTV */}
          <div className="space-y-1">
            <p className="text-[11px]" style={{ color: 'var(--spa-fg-label)' }}>{t('form.staff')}</p>
            {(staff.data ?? []).length === 0 ? (
              <p className="text-[12px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('form.noStaff')}</p>
            ) : (
              <ul className="flex flex-wrap gap-1.5">
                {(staff.data ?? []).map((s) => {
                  const on = staffIds.includes(s.id)
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => setStaffIds((prev) => (on ? prev.filter((x) => x !== s.id) : [...prev, s.id]))}
                        className="rounded-full border px-2.5 py-1 text-[12px]"
                        style={{
                          borderColor: on ? 'var(--spa-gold)' : 'var(--spa-border)',
                          color: on ? 'var(--spa-gold)' : 'var(--spa-fg-body)',
                        }}
                        aria-pressed={on}
                      >
                        {s.full_name}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('form.staffHint')}</p>
          </div>

          {/* ghi chú + nhắc + lặp */}
          <label className="flex flex-col gap-1 text-[11px]" style={{ color: 'var(--spa-fg-label)' }}>
            {t('form.note')}
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="text-[13px]" />
          </label>

          <div className="flex items-center justify-between rounded-[9px] border px-2 py-2" style={{ borderColor: 'var(--spa-border)' }}>
            <span className="text-[12px]" style={{ color: 'var(--spa-fg-body)' }}>{t('form.remind')}</span>
            <Switch checked={remind} onCheckedChange={setRemind} />
          </div>

          {!editing && (
            <label className="flex flex-col gap-1 text-[11px]" style={{ color: 'var(--spa-fg-label)' }}>
              {t('form.repeat')}
              <select className={SELECT_CLASS} style={selectStyle} value={repeat} onChange={(e) => setRepeat(e.target.value)}>
                {REPEAT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{t(o.key)}</option>
                ))}
              </select>
              <span className="text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('form.repeatHint')}</span>
            </label>
          )}

          {/* hành động trên lịch đang sửa */}
          {editing && (
            <div className="space-y-2 rounded-[9px] border p-2" style={{ borderColor: 'var(--spa-border)' }}>
              <div className="flex items-center gap-2">
                <SpaApptStatusBadge status={editing.status} />
                {editing.order_code && (
                  <span className="spa-num text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
                    {t('act.openOrder', { code: editing.order_code })}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {editing.status === 'dat_online' && (
                  <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={staffIds.length === 0 || busy} onClick={claim}>
                    {t('act.claim')}
                  </Button>
                )}
                {editing.status === 'chua_xac_nhan' && (
                  <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={busy} onClick={() => void move('xac_nhan')}>
                    {t('act.confirm')}
                  </Button>
                )}
                {editing.status === 'xac_nhan' && (
                  <>
                    <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={busy} onClick={() => void move('da_den')}>
                      {t('act.arrived')}
                    </Button>
                    <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={busy} onClick={() => void move('khong_den')}>
                      {t('act.noShow')}
                    </Button>
                  </>
                )}
                {(editing.status === 'chua_xac_nhan' || editing.status === 'xac_nhan' || editing.status === 'dat_online') && (
                  <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={busy} onClick={() => void move('huy')}>
                    {t('act.cancel')}
                  </Button>
                )}
                {!editing.order_id && editing.status !== 'huy' && editing.status !== 'khong_den' && (
                  <Button size="sm" className="h-7 text-[11px]" disabled={busy} onClick={makeOrder}>
                    <Receipt className="size-3" /> {t('act.createOrder')}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-[11px]"
                  disabled={remindM.isPending}
                  onClick={async () => {
                    try {
                      await remindM.mutateAsync({ id: editing.id, sent: true, remindSms: remind })
                      toast.success(t('toast.reminded'))
                    } catch (e) {
                      reportError(e)
                    }
                  }}
                >
                  {t('act.remind')}
                </Button>
              </div>
            </div>
          )}
        </div>

        <SheetFooter className="flex-row gap-2">
          <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>{t('form.cancel')}</Button>
          <Button className="flex-1" disabled={!canSave} onClick={save}>
            {busy && <Loader2 className="size-4 animate-spin" />} {t('form.save')}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
