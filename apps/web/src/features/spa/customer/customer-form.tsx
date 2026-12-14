// Form tạo/sửa khách hàng (artboard KhachHang-Form).
// Nguyên tắc: chỉ HAI ô bắt buộc nằm ngoài; mọi thứ khác gom vào nhóm đóng mở được,
// lỗi hiện ngay tại ô — không có hộp lỗi chung ở cuối form.
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { ChevronDown, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { spaIsValidPhone, spaNormPhone, type SpaCustomer, type SpaCustomerInput } from '@aios/shared'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { spaCustomerI18n } from '@/i18n/spa-customer'
import { SpaApiError, spaCustomerApi, useCreateSpaCustomer, useSpaCustomerMeta, useUpdateSpaCustomer } from './api'
import { SpaButton, SpaInput, SpaLabel, SpaSelect, SpaTextarea } from './ui'

type Draft = Record<string, string>

const EMPTY: Draft = {
  full_name: '', phone: '', email: '', gender: '', birthday: '', job: '', facebook: '',
  group_id: '', source_id: '', owner_staff_id: '', referrer_code: '',
  address: '', province: '', district: '', ward: '', note: '',
}

/** Nhóm trường đóng mở được. Mặc định đóng để form mở ra chỉ thấy hai ô bắt buộc. */
function FieldGroup({ title, children, defaultOpen = false }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="rounded-[12px] border" style={{ borderColor: 'var(--spa-border)' }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-3 py-2.5 text-left text-[13px] font-medium"
        style={{ color: 'var(--spa-fg)' }}
      >
        {title}
        <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open ? <div className="grid gap-3 border-t px-3 py-3 sm:grid-cols-2" style={{ borderColor: 'var(--spa-border-sub)' }}>{children}</div> : null}
    </div>
  )
}

function Field({ label, htmlFor, error, children, full }: { label: string; htmlFor: string; error?: string; children: ReactNode; full?: boolean }) {
  return (
    <div className={full ? 'sm:col-span-2' : undefined}>
      <label htmlFor={htmlFor} className="mb-1 block"><SpaLabel>{label}</SpaLabel></label>
      {children}
      {error ? (
        <p id={`${htmlFor}-err`} role="alert" className="mt-1 text-[11px]" style={{ color: 'var(--spa-danger)' }}>{error}</p>
      ) : null}
    </div>
  )
}

export function SpaCustomerFormSheet({
  open,
  onOpenChange,
  customer,
  onSaved,
  onOpenDuplicate,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  /** Có customer = sửa hồ sơ; không có = tạo mới. */
  customer?: SpaCustomer
  onSaved?: (c: SpaCustomer) => void
  /** Bấm "Mở hồ sơ đó" khi số điện thoại trùng. */
  onOpenDuplicate?: (c: SpaCustomer) => void
}) {
  const t = spaCustomerI18n.useT()
  const uid = useId()
  const meta = useSpaCustomerMeta()
  const create = useCreateSpaCustomer()
  const update = useUpdateSpaCustomer(customer?.id ?? '')
  const saving = create.isPending || update.isPending

  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [dup, setDup] = useState<SpaCustomer | null>(null)
  const [serverError, setServerError] = useState<{ field?: string; message: string } | null>(null)

  // Mở sheet thì nạp lại dữ liệu nguồn, đóng thì quên hết.
  useEffect(() => {
    if (!open) return
    setTouched({})
    setDup(null)
    setServerError(null)
    if (customer) {
      const d: Draft = { ...EMPTY }
      for (const k of Object.keys(EMPTY)) d[k] = String((customer as unknown as Record<string, unknown>)[k] ?? '')
      setDraft(d)
    } else {
      setDraft(EMPTY)
    }
  }, [open, customer])

  const set = (k: string, v: string) => {
    setDraft((d) => ({ ...d, [k]: v }))
    if (k === 'phone') {
      setDup(null)
      setServerError(null)
    }
  }

  // Kiểm trùng số điện thoại khi gõ: hỏi server sau 400ms yên lặng, chỉ khi số đã đúng dạng.
  useEffect(() => {
    const phone = spaNormPhone(draft.phone)
    if (!spaIsValidPhone(phone)) return
    let alive = true
    const timer = window.setTimeout(() => {
      spaCustomerApi
        .checkPhone(phone, customer?.id)
        .then((r) => { if (alive) setDup(r.duplicate) })
        .catch(() => { /* kiểm trùng hỏng thì bỏ qua, server vẫn chặn khi lưu */ })
    }, 400)
    return () => { alive = false; window.clearTimeout(timer) }
  }, [draft.phone, customer?.id])

  const errors = useMemo(() => {
    const e: Record<string, string> = {}
    if (!draft.full_name.trim()) e.full_name = t('err.name.required')
    if (!draft.phone.trim()) e.phone = t('err.phone.required')
    else if (!spaIsValidPhone(draft.phone)) e.phone = t('err.phone.invalid')
    else if (dup) e.phone = t('err.phone.duplicate', { name: dup.full_name, code: dup.code })
    if (serverError?.field && !e[serverError.field]) e[serverError.field] = serverError.message
    return e
  }, [draft.full_name, draft.phone, dup, serverError, t])

  const showErr = (k: string) => (touched[k] || touched.__submit ? errors[k] : undefined)

  async function submit() {
    setTouched((s) => ({ ...s, __submit: true }))
    if (errors.full_name || errors.phone) return
    const payload: Record<string, string> = {}
    for (const [k, v] of Object.entries(draft)) if (v.trim()) payload[k] = v.trim()
    payload.phone = spaNormPhone(draft.phone)
    try {
      const saved = customer
        ? await update.mutateAsync(payload as Partial<SpaCustomerInput>)
        : await create.mutateAsync(payload as unknown as SpaCustomerInput)
      toast.success(customer ? t('form.updated') : t('form.saved', { name: saved.full_name }))
      onOpenChange(false)
      onSaved?.(saved)
    } catch (err) {
      if (err instanceof SpaApiError) {
        if (err.code === 'duplicate_phone' && err.customer) setDup(err.customer)
        setServerError({ field: err.field ?? (err.code === 'duplicate_phone' ? 'phone' : undefined), message: err.message })
        if (!err.field && err.code !== 'duplicate_phone') toast.error(err.message)
      } else {
        toast.error(t('err.generic'))
      }
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="spa-theme w-full gap-0 overflow-y-auto sm:max-w-lg"
        style={{ background: 'var(--spa-bg)', borderColor: 'var(--spa-border)' }}
      >
        <SheetHeader className="px-4 pt-4">
          <SheetTitle style={{ color: 'var(--spa-fg)' }}>{customer ? customer.full_name : t('form.title')}</SheetTitle>
          <SheetDescription style={{ color: 'var(--spa-fg-muted)' }}>{t('form.desc')}</SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-3 p-4">
          {/* Hai ô bắt buộc, luôn hiện */}
          <Field label={`${t('form.fullName')} · ${t('form.required')}`} htmlFor={`${uid}-name`} error={showErr('full_name')}>
            <SpaInput
              id={`${uid}-name`}
              value={draft.full_name}
              autoFocus
              placeholder={t('form.fullName.ph')}
              invalid={!!showErr('full_name')}
              aria-describedby={showErr('full_name') ? `${uid}-name-err` : undefined}
              onChange={(e) => set('full_name', e.target.value)}
              onBlur={() => setTouched((s) => ({ ...s, full_name: true }))}
            />
          </Field>

          <Field label={`${t('form.phone')} · ${t('form.required')}`} htmlFor={`${uid}-phone`} error={showErr('phone')}>
            <SpaInput
              id={`${uid}-phone`}
              value={draft.phone}
              inputMode="tel"
              placeholder={t('form.phone.ph')}
              invalid={!!showErr('phone')}
              aria-describedby={showErr('phone') ? `${uid}-phone-err` : undefined}
              onChange={(e) => set('phone', e.target.value)}
              onBlur={() => setTouched((s) => ({ ...s, phone: true }))}
            />
            {dup && onOpenDuplicate ? (
              <button
                type="button"
                className="mt-1 text-[11px] underline"
                style={{ color: 'var(--spa-gold)' }}
                onClick={() => { onOpenChange(false); onOpenDuplicate(dup) }}
              >
                {t('err.phone.openDuplicate')}
              </button>
            ) : null}
          </Field>

          <FieldGroup title={t('form.group.contact')}>
            <Field label={t('form.email')} htmlFor={`${uid}-email`}>
              <SpaInput id={`${uid}-email`} type="email" value={draft.email} onChange={(e) => set('email', e.target.value)} />
            </Field>
            <Field label={t('form.gender')} htmlFor={`${uid}-gender`}>
              <SpaSelect id={`${uid}-gender`} value={draft.gender} onChange={(e) => set('gender', e.target.value)}>
                <option value="">{t('gender.unset')}</option>
                <option value="nam">{t('gender.nam')}</option>
                <option value="nu">{t('gender.nu')}</option>
                <option value="khac">{t('gender.khac')}</option>
              </SpaSelect>
            </Field>
            <Field label={t('form.birthday')} htmlFor={`${uid}-bd`}>
              <SpaInput id={`${uid}-bd`} type="date" value={draft.birthday} onChange={(e) => set('birthday', e.target.value)} />
            </Field>
            <Field label={t('form.job')} htmlFor={`${uid}-job`}>
              <SpaInput id={`${uid}-job`} value={draft.job} onChange={(e) => set('job', e.target.value)} />
            </Field>
            <Field label={t('form.facebook')} htmlFor={`${uid}-fb`} full>
              <SpaInput id={`${uid}-fb`} value={draft.facebook} onChange={(e) => set('facebook', e.target.value)} />
            </Field>
          </FieldGroup>

          <FieldGroup title={t('form.group.classify')}>
            <Field label={t('filter.group')} htmlFor={`${uid}-grp`}>
              <SpaSelect id={`${uid}-grp`} value={draft.group_id} onChange={(e) => set('group_id', e.target.value)}>
                <option value="">{t('common.none')}</option>
                {meta.data?.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </SpaSelect>
            </Field>
            <Field label={t('filter.source')} htmlFor={`${uid}-src`}>
              <SpaSelect id={`${uid}-src`} value={draft.source_id} onChange={(e) => set('source_id', e.target.value)}>
                <option value="">{t('common.none')}</option>
                {meta.data?.sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </SpaSelect>
            </Field>
            <Field label={t('filter.owner')} htmlFor={`${uid}-own`}>
              <SpaSelect id={`${uid}-own`} value={draft.owner_staff_id} onChange={(e) => set('owner_staff_id', e.target.value)}>
                <option value="">{t('common.none')}</option>
                {meta.data?.staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
              </SpaSelect>
            </Field>
            <Field label={t('form.referrer')} htmlFor={`${uid}-ref`}>
              <SpaInput id={`${uid}-ref`} value={draft.referrer_code} onChange={(e) => set('referrer_code', e.target.value)} />
            </Field>
          </FieldGroup>

          <FieldGroup title={t('form.group.address')}>
            <Field label={t('form.address')} htmlFor={`${uid}-addr`} full>
              <SpaInput id={`${uid}-addr`} value={draft.address} onChange={(e) => set('address', e.target.value)} />
            </Field>
            <Field label={t('form.province')} htmlFor={`${uid}-prov`}>
              <SpaInput id={`${uid}-prov`} value={draft.province} onChange={(e) => set('province', e.target.value)} />
            </Field>
            <Field label={t('form.district')} htmlFor={`${uid}-dist`}>
              <SpaInput id={`${uid}-dist`} value={draft.district} onChange={(e) => set('district', e.target.value)} />
            </Field>
            <Field label={t('form.ward')} htmlFor={`${uid}-ward`}>
              <SpaInput id={`${uid}-ward`} value={draft.ward} onChange={(e) => set('ward', e.target.value)} />
            </Field>
          </FieldGroup>

          <FieldGroup title={t('form.group.note')}>
            <Field label={t('form.note')} htmlFor={`${uid}-note`} full>
              <SpaTextarea id={`${uid}-note`} rows={4} value={draft.note} onChange={(e) => set('note', e.target.value)} />
            </Field>
          </FieldGroup>

          <div className="mt-1 flex items-center justify-end gap-2">
            <SpaButton variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>{t('form.cancel')}</SpaButton>
            <SpaButton onClick={submit} disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {saving ? t('form.saving') : t('form.save')}
            </SpaButton>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
