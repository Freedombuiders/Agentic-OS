// Form theo FieldDef[] (giống form plugin): nhóm theo section, ô "?" hiện hướng dẫn điền, chế độ cơ bản/đầy đủ.
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { CircleHelp, ImagePlus, Loader2, Paperclip, X } from 'lucide-react'
import { toast } from 'sonner'
import type { GrowthKind, GrowthRecord } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { fileUrl, growthApi, useGrowthDb } from '../growth-api'
import { isVisible, sectionsOf, type FieldDef, type FieldGuide } from '../lib/fields'
import { ageOf, joinMulti, money, norm, parseMoney, splitMulti } from '../lib/format'

const NONE = '__none__'
const IMG_RE = /\.(png|jpe?g|webp|gif|bmp|heic|heif|avif|svg)$/i

export function GuidePopover({ label, guide }: { label: string; guide?: FieldGuide }) {
  if (!guide) return null
  const rows: [string, string | undefined][] = [
    ['Là gì', guide.meaning],
    ['Ai điền', guide.who],
    ['Cách điền', guide.how],
    ['Ví dụ', guide.example],
    ['Lấy từ đâu', guide.source],
    ['Hợp lệ khi', guide.valid],
    ['Lưu ý', guide.warn],
  ]
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="text-muted-foreground hover:text-foreground" aria-label={`Hướng dẫn: ${label}`}>
          <CircleHelp className="size-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 text-xs" align="start">
        <p className="mb-2 font-medium">{label}</p>
        <dl className="space-y-1.5">
          {rows
            .filter(([, v]) => v && v !== '—')
            .map(([k, v]) => (
              <div key={k}>
                <dt className="text-muted-foreground">{k}</dt>
                <dd className={cn('whitespace-pre-wrap', k === 'Lưu ý' && 'text-amber-600 dark:text-amber-400')}>{v}</dd>
              </div>
            ))}
        </dl>
      </PopoverContent>
    </Popover>
  )
}

/** Chip chọn một/nhiều + "Khác…" gõ tay. Giá trị là chuỗi; nhiều lựa chọn nối bằng " + ". */
export function ChoiceChips({
  value,
  choices,
  multi,
  onChange,
  disabled,
}: {
  value: string
  choices: string[]
  multi?: boolean
  onChange: (v: string) => void
  disabled?: boolean
}) {
  const match = (x: string) => choices.find((c) => norm(c) === norm(x))
  const picked = multi ? splitMulti(value) : value.trim() ? [value] : []
  const on = choices.filter((c) => picked.some((p) => match(p) === c))
  const extra = picked.filter((p) => !match(p)).join(' + ')
  const [other, setOther] = useState(extra)
  const [showOther, setShowOther] = useState(!!extra)
  const toggle = (c: string) => {
    if (multi) {
      const next = on.includes(c) ? on.filter((x) => x !== c) : [...on, c]
      onChange(joinMulti([...choices.filter((x) => next.includes(x)), ...(other.trim() ? [other.trim()] : [])]))
    } else onChange(on.includes(c) ? '' : c)
  }
  const setExtra = (t: string) => {
    setOther(t)
    if (multi) onChange(joinMulti([...on, ...(t.trim() ? [t.trim()] : [])]))
    else onChange(t)
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {choices.map((c) => (
        <button
          key={c}
          type="button"
          disabled={disabled}
          aria-pressed={on.includes(c)}
          onClick={() => toggle(c)}
          className={cn(
            'rounded-full border px-2.5 py-0.5 text-xs transition-colors',
            on.includes(c) ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted',
          )}
        >
          {c}
        </button>
      ))}
      {showOther ? (
        <Input className="h-7 w-56 text-xs" placeholder="Gõ giá trị khác…" value={other} disabled={disabled} onChange={(e) => setExtra(e.target.value)} />
      ) : (
        <button type="button" disabled={disabled} onClick={() => setShowOther(true)} className="rounded-full border border-dashed px-2.5 py-0.5 text-xs text-muted-foreground hover:bg-muted">
          + Khác…
        </button>
      )}
    </div>
  )
}

function MoneyInput({ value, onChange, disabled }: { value: number | null; onChange: (v: number | null) => void; disabled?: boolean }) {
  const [text, setText] = useState(value == null ? '' : value.toLocaleString('vi-VN'))
  const [focus, setFocus] = useState(false)
  const shown = focus ? text : value == null ? '' : value.toLocaleString('vi-VN')
  const parsed = parseMoney(text)
  return (
    <div>
      <Input
        inputMode="decimal"
        value={shown}
        disabled={disabled}
        placeholder="vd 150tr, 3 tỷ, 2.500.000"
        onFocus={() => {
          setText(value == null ? '' : value.toLocaleString('vi-VN'))
          setFocus(true)
        }}
        onBlur={() => setFocus(false)}
        onChange={(e) => {
          setText(e.target.value)
          const n = parseMoney(e.target.value)
          if (n === null) onChange(null)
          else if (Number.isFinite(n)) onChange(n)
        }}
      />
      {focus && text.trim() && (
        <p className={cn('mt-0.5 text-[11px]', parsed !== null && Number.isNaN(parsed) ? 'text-destructive' : 'text-muted-foreground')}>
          {parsed !== null && Number.isNaN(parsed) ? 'Không hiểu số tiền này.' : `= ${money(parsed)}`}
        </p>
      )}
    </div>
  )
}

/** Ảnh/tệp đính kèm: lưu vào <gốc>/Attachments/<mã bản ghi>/, giá trị là mảng đường dẫn vault. */
export function FilesField({
  recordId,
  value,
  onChange,
  accept,
  maxFiles,
  prefix,
  disabled,
}: {
  recordId: string
  value: string[]
  onChange: (v: string[]) => void
  accept?: string
  maxFiles?: number
  prefix?: string
  disabled?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const full = maxFiles !== undefined && value.length >= maxFiles
  const upload = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    try {
      const room = maxFiles === undefined ? files.length : Math.max(0, maxFiles - value.length)
      const paths: string[] = []
      for (const f of [...files].slice(0, room)) paths.push(await growthApi.upload(recordId, f, prefix))
      onChange([...value, ...paths])
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không tải lên được.')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }
  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {value.map((p) => (
            <div key={p} className="group relative">
              {IMG_RE.test(p) ? (
                <a href={fileUrl(p)} target="_blank" rel="noreferrer">
                  <img src={fileUrl(p)} alt="" className="size-20 rounded-md border object-cover" loading="lazy" />
                </a>
              ) : (
                <a href={fileUrl(p)} target="_blank" rel="noreferrer" className="flex h-20 w-32 items-center gap-1 rounded-md border p-2 text-[11px] break-all">
                  <Paperclip className="size-3 shrink-0" /> {p.split('/').pop()}
                </a>
              )}
              {!disabled && (
                <button
                  type="button"
                  aria-label="Bỏ tệp"
                  className="absolute -top-1.5 -right-1.5 hidden rounded-full border bg-background p-0.5 group-hover:block"
                  onClick={() => onChange(value.filter((x) => x !== p))}
                >
                  <X className="size-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {!disabled && !full && (
        <>
          <input ref={input} type="file" hidden multiple={maxFiles !== 1} accept={accept} onChange={(e) => void upload(e.target.files)} />
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />} Thêm tệp{maxFiles ? ` (tối đa ${maxFiles})` : ''}
          </Button>
        </>
      )}
    </div>
  )
}

export function RefSelect({
  kind,
  value,
  onChange,
  disabled,
  placeholder = '— chọn —',
  filter,
}: {
  kind: GrowthKind
  value: string
  onChange: (v: string) => void
  disabled?: boolean
  placeholder?: string
  filter?: (r: GrowthRecord) => boolean
}) {
  const db = useGrowthDb()
  const list = (db?.list(kind) ?? []).filter((r) => !filter || filter(r) || r.id === value)
  const missing = value && !list.some((r) => r.id === value)
  return (
    <Select value={value || NONE} onValueChange={(v) => onChange(v === NONE ? '' : v)} disabled={disabled}>
      <SelectTrigger className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>{placeholder}</SelectItem>
        {missing && <SelectItem value={value}>{value} (không tìm thấy)</SelectItem>}
        {list.map((r) => (
          <SelectItem key={r.id} value={r.id}>
            {db!.title(kind, r)} <span className="text-muted-foreground">· {r.id}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export interface FieldInputProps {
  field: FieldDef
  record: GrowthRecord
  kind: GrowthKind
  onChange: (key: string, value: unknown) => void
  disabled?: boolean
  /** Gợi ý thêm cho choice/multichoice (choicesFromRecords). */
  extraChoices?: string[]
}

export function FieldInput({ field: f, record, onChange, disabled, extraChoices }: FieldInputProps) {
  const v = record[f.key]
  const set = (x: unknown) => onChange(f.key, x)
  switch (f.type) {
    case 'longtext':
      return <Textarea rows={f.rows ?? 3} value={(v as string) ?? ''} placeholder={f.placeholder} disabled={disabled} onChange={(e) => set(e.target.value)} />
    case 'int':
    case 'number':
    case 'score': {
      const age = f.showAge ? ageOf(v as number | null) : null
      return (
        <div className="flex items-center gap-2">
          <Input
            type="number"
            inputMode="decimal"
            min={f.type === 'score' ? 0 : f.min}
            max={f.type === 'score' ? 10 : f.max}
            step={f.type === 'int' ? 1 : 'any'}
            value={v == null ? '' : String(v)}
            placeholder={f.placeholder}
            disabled={disabled}
            onChange={(e) => {
              const t = e.target.value.trim()
              if (!t) return set(null)
              const n = f.type === 'int' ? Math.round(Number(t)) : Number(t.replace(',', '.'))
              if (Number.isFinite(n)) set(n)
            }}
          />
          {age !== null && <span className="shrink-0 text-xs text-muted-foreground">{age} tuổi</span>}
        </div>
      )
    }
    case 'money':
      return <MoneyInput value={(v as number | null) ?? null} onChange={set} disabled={disabled} />
    case 'date':
      return <Input type="date" value={((v as string) ?? '').slice(0, 10)} disabled={disabled} onChange={(e) => set(e.target.value)} />
    case 'datetime':
      return (
        <Input
          type="datetime-local"
          value={v ? toLocalInput(v as string) : ''}
          disabled={disabled}
          onChange={(e) => set(e.target.value ? new Date(e.target.value).toISOString() : '')}
        />
      )
    case 'bool':
      return (
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={!!v} disabled={disabled} onCheckedChange={(c) => set(c === true)} /> {f.placeholder ?? 'Có'}
        </label>
      )
    case 'select':
      return (
        <Select value={(v as string) || NONE} onValueChange={(x) => set(x === NONE ? '' : x)} disabled={disabled}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="— chọn —" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>— chọn —</SelectItem>
            {v && !(f.options ?? []).some((o) => o.value === v) && <SelectItem value={v as string}>{String(v)}</SelectItem>}
            {(f.options ?? []).map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )
    case 'choice':
    case 'multichoice': {
      const choices = [...(f.choices ?? [])]
      for (const c of extraChoices ?? []) if (!choices.some((x) => norm(x) === norm(c))) choices.push(c)
      return <ChoiceChips value={(v as string) ?? ''} choices={choices} multi={f.type === 'multichoice'} onChange={set} disabled={disabled} />
    }
    case 'files':
      return (
        <FilesField
          recordId={record.id}
          value={Array.isArray(v) ? (v as string[]) : []}
          onChange={set}
          accept={f.accept}
          maxFiles={f.maxFiles}
          prefix={f.filePrefix ?? f.key}
          disabled={disabled}
        />
      )
    case 'ref':
      return f.refKind ? <RefSelect kind={f.refKind} value={(v as string) ?? ''} onChange={set} disabled={disabled} /> : null
    case 'refs': {
      const ids = Array.isArray(v) ? (v as string[]) : []
      return f.refKind ? <RefsPicker kind={f.refKind} value={ids} onChange={set} disabled={disabled} /> : null
    }
    default:
      return <Input value={(v as string) ?? ''} placeholder={f.placeholder} disabled={disabled} onChange={(e) => set(e.target.value)} />
  }
}

function toLocalInput(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export function RefsPicker({ kind, value, onChange, disabled }: { kind: GrowthKind; value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  const db = useGrowthDb()
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1">
        {value.map((id) => (
          <Badge key={id} variant="secondary" className="gap-1">
            {db?.title(kind, db.get(kind, id)) || id}
            {!disabled && (
              <button type="button" aria-label="Bỏ" onClick={() => onChange(value.filter((x) => x !== id))}>
                <X className="size-3" />
              </button>
            )}
          </Badge>
        ))}
      </div>
      {!disabled && <RefSelect kind={kind} value="" placeholder="+ Thêm…" onChange={(id) => id && !value.includes(id) && onChange([...value, id])} filter={(r) => !value.includes(r.id)} />}
    </div>
  )
}

export function FieldRow({ field, children, required }: { field: FieldDef; children: ReactNode; required?: boolean }) {
  return (
    <div className={cn('space-y-1', (field.wide || field.type === 'longtext' || field.type === 'choice' || field.type === 'multichoice' || field.type === 'files') && 'sm:col-span-2')}>
      <div className="flex items-center gap-1.5">
        <Label className="text-xs font-medium">
          {field.label}
          {(required ?? field.required) && <span className="text-destructive"> *</span>}
        </Label>
        <GuidePopover label={field.label} guide={field.guide} />
      </div>
      {children}
      {field.hint && <p className="text-[11px] text-muted-foreground">{field.hint}</p>}
    </div>
  )
}

/**
 * Form cả bản ghi. onChange nhận patch một trường. basic = chỉ hiện trường essential.
 * sections: chỉ vẽ các section này (theo thứ tự). renderExtra(section) chèn khối riêng vào cuối section.
 */
export function FieldForm({
  kind,
  record,
  fields,
  onChange,
  disabled,
  basic,
  sections,
  renderExtra,
  className,
}: {
  kind: GrowthKind
  record: GrowthRecord
  fields: FieldDef[]
  onChange: (patch: Record<string, unknown>) => void
  disabled?: boolean
  basic?: boolean
  sections?: string[]
  renderExtra?: (section: string) => ReactNode
  className?: string
}) {
  const db = useGrowthDb()
  const extra = useMemo(() => {
    const out: Record<string, string[]> = {}
    if (!db) return out
    for (const f of fields) {
      if (!f.choicesFromRecords) continue
      const set = new Set<string>()
      for (const r of db.list(kind)) {
        const val = r[f.key]
        if (typeof val === 'string') for (const x of f.type === 'multichoice' ? splitMulti(val) : [val.trim()]) if (x) set.add(x)
      }
      if ((f.key === 'owner' || f.key === 'researcher' || f.key === 'assignedStaff') && db.settings.userName) set.add(db.settings.userName)
      out[f.key] = [...set].sort((a, b) => a.localeCompare(b, 'vi'))
    }
    return out
  }, [db, fields, kind])
  const secs = sections ?? sectionsOf(fields)
  const change = (key: string, value: unknown) => onChange({ [key]: value })
  return (
    <div className={cn('space-y-5', className)}>
      {secs.map((s) => {
        const list = fields.filter((f) => (f.section ?? '') === s && (!basic || f.essential) && isVisible(f, record))
        const ex = renderExtra?.(s)
        if (!list.length && !ex) return null
        return (
          <section key={s || '_'} className="space-y-3">
            {s && <h3 className="border-b pb-1 text-sm font-semibold">{s}</h3>}
            <div className="grid gap-3 sm:grid-cols-2">
              {list.map((f) => (
                <FieldRow key={f.key} field={f}>
                  <FieldInput field={f} record={record} kind={kind} onChange={change} disabled={disabled} extraChoices={extra[f.key]} />
                </FieldRow>
              ))}
            </div>
            {ex}
          </section>
        )
      })}
    </div>
  )
}
