// Ô nhập nhỏ dùng chung: LifecycleBadge, LifecycleSelect, OptionSelect, ComboInput, OwnerPicker, TagsInput, MoneyInput, CustomFieldsForm.
import { useEffect, useId, useState } from 'react'
import { X } from 'lucide-react'
import { CRM_LIFECYCLES, type CrmLifecycle } from '@aios/shared'
import { intlLocale, useLocale } from '@/lib/i18n'
import { crmI18n } from '@/i18n/crm'
import { lifecycleLabel } from '../lib/labels'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { useCrmSettings } from '../crm-api'
import { money, parseMoney } from '../lib/format'
import { LIFECYCLE_TONE } from './util'

export function LifecycleBadge({ lifecycle, className }: { lifecycle: CrmLifecycle; className?: string }) {
  const locale = useLocale()
  return (
    <Badge variant="secondary" className={cn(LIFECYCLE_TONE[lifecycle] ?? '', className)}>
      {lifecycleLabel(lifecycle, locale)}
    </Badge>
  )
}

const NONE = '__none'

/** Select đơn giản; value '' = chưa chọn (nếu có `emptyLabel` thì cho chọn lại "trống"). */
export function OptionSelect({
  value,
  onChange,
  options,
  placeholder,
  emptyLabel,
  className,
}: {
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  placeholder?: string
  emptyLabel?: string
  className?: string
}) {
  const t = crmI18n.useT()
  return (
    <Select value={value === '' ? (emptyLabel ? NONE : undefined) : value} onValueChange={(v) => onChange(v === NONE ? '' : v)}>
      <SelectTrigger className={cn('w-full', className)}>
        <SelectValue placeholder={placeholder ?? t('common.select')} />
      </SelectTrigger>
      <SelectContent>
        {emptyLabel && <SelectItem value={NONE}>{emptyLabel}</SelectItem>}
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function LifecycleSelect({ value, onChange, className }: { value: CrmLifecycle; onChange: (v: CrmLifecycle) => void; className?: string }) {
  const locale = useLocale()
  return (
    <OptionSelect
      value={value}
      onChange={(v) => onChange(v as CrmLifecycle)}
      options={CRM_LIFECYCLES.map((l) => ({ value: l, label: lifecycleLabel(l, locale) }))}
      className={className}
    />
  )
}

/** Ô gõ tự do có gợi ý (datalist). */
export function ComboInput({ value, onChange, options, placeholder, className }: { value: string; onChange: (v: string) => void; options: string[]; placeholder?: string; className?: string }) {
  const id = useId()
  return (
    <>
      <Input list={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={className} />
      <datalist id={id}>
        {options.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
    </>
  )
}

/** Owner: gợi ý từ cài đặt (owners + userName), vẫn gõ tự do được. */
export function OwnerPicker({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  const t = crmI18n.useT()
  const { settings } = useCrmSettings()
  const opts = [...new Set([settings.userName, ...settings.owners].filter(Boolean))]
  return <ComboInput value={value} onChange={onChange} options={opts} placeholder={placeholder ?? t('field.owner')} className={className} />
}

/** Tags: bấm gợi ý từ cài đặt hoặc gõ nhãn mới rồi Enter / dấu phẩy. */
export function TagsInput({ value, onChange, className }: { value: string[]; onChange: (v: string[]) => void; className?: string }) {
  const t = crmI18n.useT()
  const { settings } = useCrmSettings()
  const [text, setText] = useState('')
  const add = (raw: string) => {
    const tag = raw.trim()
    if (tag && !value.includes(tag)) onChange([...value, tag])
    setText('')
  }
  const suggestions = settings.tags.filter((tag) => !value.includes(tag)).slice(0, 12)
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex flex-wrap items-center gap-1 rounded-md border px-2 py-1">
        {value.map((tag) => (
          <Badge key={tag} variant="outline" className="gap-1">
            {tag}
            <button type="button" aria-label={t('tags.removeAria', { tag })} onClick={() => onChange(value.filter((x) => x !== tag))}>
              <X />
            </button>
          </Badge>
        ))}
        <input
          value={text}
          onChange={(e) => (e.target.value.endsWith(',') ? add(e.target.value.slice(0, -1)) : setText(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add(text)
            } else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1))
          }}
          onBlur={() => text.trim() && add(text)}
          placeholder={value.length ? '' : t('tags.placeholder')}
          className="min-w-24 flex-1 bg-transparent py-0.5 text-sm outline-none"
        />
      </div>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {suggestions.map((tag) => (
            <button key={tag} type="button" onClick={() => add(tag)} className="rounded-full border border-dashed px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted">
              + {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Tiền VND: gõ "150tr", "3 tỷ", "2.500.000"; rời ô thì chuẩn hoá. */
export function MoneyInput({ value, onChange, placeholder, className, disabled }: { value: number | null; onChange: (v: number | null) => void; placeholder?: string; className?: string; disabled?: boolean }) {
  const t = crmI18n.useT()
  const locale = useLocale()
  const [text, setText] = useState(value == null ? '' : String(value))
  const [focus, setFocus] = useState(false)
  useEffect(() => {
    if (!focus) setText(value == null ? '' : value.toLocaleString(intlLocale(locale)))
  }, [value, focus, locale])
  const parsed = parseMoney(text)
  const bad = text.trim() !== '' && Number.isNaN(parsed)
  return (
    <div className={className}>
      <Input
        value={text}
        disabled={disabled}
        inputMode="text"
        placeholder={placeholder ?? t('money.placeholder')}
        aria-invalid={bad}
        onFocus={() => setFocus(true)}
        onChange={(e) => {
          setText(e.target.value)
          const p = parseMoney(e.target.value)
          if (p === null) onChange(null)
          else if (!Number.isNaN(p)) onChange(Math.round(p))
        }}
        onBlur={() => setFocus(false)}
      />
      {focus && parsed != null && !Number.isNaN(parsed) && <p className="mt-0.5 text-[11px] text-muted-foreground">= {money(parsed, undefined, locale)}</p>}
      {bad && <p className="mt-0.5 text-[11px] text-destructive">{t('money.invalid')}</p>}
    </div>
  )
}

/** Custom fields theo cài đặt (settings.customFields) cho khách hoặc công ty. */
export function CustomFieldsForm({ entity, value, onChange }: { entity: 'contact' | 'company'; value: Record<string, string>; onChange: (v: Record<string, string>) => void }) {
  const t = crmI18n.useT()
  const { settings } = useCrmSettings()
  const fields = settings.customFields.filter((f) => f.entity === entity)
  if (!fields.length) return null
  const set = (k: string, v: string) => onChange({ ...value, [k]: v })
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {fields.map((f) => (
        <div key={f.key} className="space-y-1">
          <Label className="text-xs">{f.label}</Label>
          {f.type === 'select' ? (
            <OptionSelect value={value[f.key] ?? ''} onChange={(v) => set(f.key, v)} options={(f.options ?? []).map((o) => ({ value: o, label: o }))} emptyLabel={t('common.noneDash')} />
          ) : (
            <Input type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'} value={value[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />
          )}
        </div>
      ))}
    </div>
  )
}

/** Tags + ô nhập trong lưới form 2 cột (wide = chiếm cả hàng). */
export function FormField({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? 'space-y-1 sm:col-span-2' : 'space-y-1'}>
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  )
}
