// Form đăng ký nhân viên: 21 trường, nằm trong panel riêng (Sheet) để màn danh sách chỉ còn một hành động chính.
// Bắt buộc: họ tên, SĐT, email, chức vụ, mật khẩu. Mật khẩu gửi lên rồi quên ngay, server chỉ lưu dạng băm.
import { useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import type { SpaRole, SpaStaffDetail, SpaStaffInput } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { spaTeamI18n } from '@/i18n/spa-team'
import { SpaApiError, useCreateStaff, useUpdateStaff } from './api'
import { label as labelStyle, muted } from './ui'

type Draft = Record<string, string | boolean | string[]>

/** Tên ô nhập = khoá i18n 'form.<tên>', để TypeScript bắt lỗi khi thiếu bản dịch. */
type FieldName =
  | 'full_name' | 'nickname' | 'phone' | 'email' | 'birthday' | 'gender'
  | 'id_number' | 'id_issued_at' | 'id_issued_by' | 'address' | 'province'
  | 'branch_id' | 'hourly_rate' | 'shift_rate' | 'status' | 'joined_at'
  | 'password' | 'note'

const BLANK: Draft = {
  full_name: '', nickname: '', phone: '', email: '', birthday: '', gender: '',
  id_number: '', id_issued_at: '', id_issued_by: '', address: '', province: '',
  branch_id: '', hourly_rate: '', shift_rate: '', can_login: true, bookable: true,
  status: 'active', joined_at: '', role_ids: [], password: '', note: '',
}

function fromStaff(s: SpaStaffDetail): Draft {
  return {
    ...BLANK,
    full_name: s.full_name, nickname: s.nickname ?? '', phone: s.phone, email: s.email,
    birthday: s.birthday ?? '', gender: s.gender ?? '', id_number: s.id_number ?? '',
    id_issued_at: s.id_issued_at ?? '', id_issued_by: s.id_issued_by ?? '',
    address: s.address ?? '', province: s.province ?? '', branch_id: s.branch_id ?? '',
    hourly_rate: s.hourly_rate == null ? '' : String(s.hourly_rate),
    shift_rate: s.shift_rate == null ? '' : String(s.shift_rate),
    can_login: s.can_login === 1, bookable: s.bookable === 1, status: s.status,
    joined_at: (s.joined_at ?? '').slice(0, 10),
    role_ids: (s.roles ?? []).map((r) => r.id),
    password: '', note: '',
  }
}

/** Gửi lên: bỏ ô trống để server giữ nguyên giá trị cũ. */
function toInput(d: Draft, isEdit: boolean): Partial<SpaStaffInput> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(d)) {
    if (k === 'password' && isEdit && !v) continue
    if (typeof v === 'string' && v === '') continue
    out[k] = v
  }
  return out as Partial<SpaStaffInput>
}

export function SpaStaffFormPanel({
  open,
  onOpenChange,
  roles,
  editing,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  roles: SpaRole[]
  editing: SpaStaffDetail | null
}) {
  const t = spaTeamI18n.useT()
  const [d, setD] = useState<Draft>(BLANK)
  const [fieldError, setFieldError] = useState<{ field?: string; message: string } | null>(null)
  const create = useCreateStaff()
  const update = useUpdateStaff()
  const busy = create.isPending || update.isPending
  const isEdit = !!editing

  useEffect(() => {
    if (!open) return
    setFieldError(null)
    setD(editing ? fromStaff(editing) : BLANK)
  }, [open, editing])

  const set = (k: string, v: string | boolean | string[]) => setD((p) => ({ ...p, [k]: v }))
  const str = (k: string) => String(d[k] ?? '')
  const roleIds = (d.role_ids as string[]) ?? []
  const jobRoles = roles.filter((r) => r.kind !== 'khach_hang')

  async function submit() {
    setFieldError(null)
    const body = toInput(d, isEdit)
    try {
      if (isEdit && editing) {
        await update.mutateAsync({ id: editing.id, patch: body })
        toast.success(t('form.updated'))
      } else {
        await create.mutateAsync(body as SpaStaffInput)
        toast.success(t('form.created'))
      }
      onOpenChange(false)
    } catch (e) {
      const err = e as SpaApiError
      setFieldError({ field: err.field, message: err.message })
      toast.error(err.message)
    }
  }

  // Gói một ô nhập: nhãn + nội dung + lỗi của đúng ô đó. Là hàm trả JSX, không phải component,
  // nên React không dựng lại ô nhập sau mỗi phím gõ.
  const field = (name: FieldName, children: ReactNode, required = false) => (
    <div className="space-y-1.5" key={name}>
      <Label htmlFor={`sf-${name}`} className="text-xs" style={labelStyle}>
        {t(`form.${name}`)}
        {required ? <span style={{ color: 'var(--spa-gold)' }}> *</span> : null}
      </Label>
      {children}
      {fieldError?.field === name ? (
        <p className="text-xs" style={{ color: 'var(--spa-danger)' }}>{fieldError.message}</p>
      ) : null}
    </div>
  )

  const text = (name: FieldName, type = 'text', placeholder?: string) => (
    <Input
      id={`sf-${name}`}
      type={type}
      placeholder={placeholder}
      value={str(name)}
      onChange={(e) => set(name, e.target.value)}
      aria-invalid={fieldError?.field === name}
    />
  )

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{isEdit ? t('form.titleEdit') : t('form.title')}</SheetTitle>
          <SheetDescription>{t('form.desc')}</SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-4 pb-4">
          {fieldError && !fieldError.field ? (
            <p className="mb-3 rounded-md border px-3 py-2 text-sm" style={{ borderColor: 'var(--spa-danger)', color: 'var(--spa-danger)' }}>
              {fieldError.message}
            </p>
          ) : null}

          <p className="mt-2 mb-2 text-xs font-semibold uppercase" style={labelStyle}>{t('form.section.identity')}</p>
          <div className="grid grid-cols-2 gap-3">
            {field('full_name', text('full_name'), true)}
            {field('nickname', text('nickname'))}
            {field('phone', text('phone', 'tel'), true)}
            {field('email', text('email', 'email'), true)}
            {field('birthday', text('birthday', 'date'))}
            {field('gender', <select
                id="sf-gender"
                className="h-9 w-full rounded-md border bg-transparent px-2 text-sm"
                style={{ borderColor: 'var(--spa-border)' }}
                value={str('gender')}
                onChange={(e) => set('gender', e.target.value)}
              >
                <option value="">—</option>
                <option value="nam">{t('form.gender.nam')}</option>
                <option value="nu">{t('form.gender.nu')}</option>
                <option value="khac">{t('form.gender.khac')}</option>
              </select>)}
            {field('id_number', text('id_number'))}
            {field('id_issued_at', text('id_issued_at', 'date'))}
            {field('id_issued_by', text('id_issued_by'))}
            {field('province', text('province'))}
            <div className="col-span-2">
              {field('address', text('address'))}
            </div>
          </div>

          <p className="mt-5 mb-2 text-xs font-semibold uppercase" style={labelStyle}>{t('form.section.work')}</p>
          <div className="grid grid-cols-2 gap-3">
            {field('branch_id', text('branch_id', 'text', 'br_main'))}
            {field('joined_at', text('joined_at', 'date'))}
            {field('hourly_rate', text('hourly_rate', 'number'))}
            {field('shift_rate', text('shift_rate', 'number'))}
            {field('status', <select
                id="sf-status"
                className="h-9 w-full rounded-md border bg-transparent px-2 text-sm"
                style={{ borderColor: 'var(--spa-border)' }}
                value={str('status')}
                onChange={(e) => set('status', e.target.value)}
              >
                <option value="active">{t('staff.state.active')}</option>
                <option value="blocked">{t('staff.state.blocked')}</option>
              </select>)}
            <div className="flex flex-col justify-end gap-2 pb-1">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={!!d.bookable} onCheckedChange={(v) => set('bookable', v === true)} />
                {t('form.bookable')}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={!!d.can_login} onCheckedChange={(v) => set('can_login', v === true)} />
                {t('form.can_login')}
              </label>
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <Label className="text-xs" style={labelStyle}>
              {t('form.role_ids')}<span style={{ color: 'var(--spa-gold)' }}> *</span>
            </Label>
            <p className="text-xs" style={muted}>{t('form.role_hint')}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              {jobRoles.map((r) => {
                const on = roleIds.includes(r.id)
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => set('role_ids', on ? roleIds.filter((x) => x !== r.id) : [...roleIds, r.id])}
                    className="rounded-full border px-3 py-1 text-xs"
                    aria-pressed={on}
                    style={{
                      borderColor: on ? 'var(--spa-gold)' : 'var(--spa-border)',
                      color: on ? 'var(--spa-gold)' : 'var(--spa-fg-muted)',
                      background: on ? 'color-mix(in srgb, var(--spa-gold) 12%, transparent)' : 'transparent',
                    }}
                  >
                    {on ? '✓ ' : ''}{r.name}
                  </button>
                )
              })}
            </div>
            {fieldError?.field === 'role_ids' ? (
              <p className="text-xs" style={{ color: 'var(--spa-danger)' }}>{fieldError.message}</p>
            ) : null}
          </div>

          <p className="mt-5 mb-2 text-xs font-semibold uppercase" style={labelStyle}>{t('form.section.login')}</p>
          {field('password', text('password', 'password'), !isEdit)}
          <p className="mt-1 text-xs" style={muted}>{isEdit ? t('form.password_keep') : t('form.password_hint')}</p>

          <div className="mt-4">
            {field('note', <Textarea id="sf-note" rows={3} value={str('note')} onChange={(e) => set('note', e.target.value)} />)}
          </div>
        </div>

        <SheetFooter className="flex-row justify-end gap-2 border-t">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            {isEdit ? t('form.submitEdit') : t('form.submit')}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
