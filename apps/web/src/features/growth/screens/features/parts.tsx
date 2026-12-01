// Khối UI nhỏ dùng chung cho hai màn B4/B5.
import { useCallback, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { DEMO_LABEL } from '../../ui/common'
import { parseMoney, money } from '../../lib/format'

const NONE = '__none__'

/** Tab con lưu ở tham số URL `sub` (giữ nguyên `tab`). */
export function useSubTab(def: string, valid: string[]): [string, (v: string) => void] {
  const [params, setParams] = useSearchParams()
  const raw = params.get('sub') ?? def
  const cur = valid.includes(raw) ? raw : def
  const set = useCallback(
    (v: string) => {
      const p = new URLSearchParams(params)
      p.set('sub', v)
      setParams(p, { replace: true })
    },
    [params, setParams],
  )
  return [cur, set]
}

export function SubTabs({ value, onChange, items }: { value: string; onChange: (v: string) => void; items: { value: string; label: string }[] }) {
  return (
    <Tabs value={value} onValueChange={onChange}>
      <div className="overflow-x-auto">
        <TabsList>
          {items.map((i) => (
            <TabsTrigger key={i.value} value={i.value} className="whitespace-nowrap">
              {i.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
    </Tabs>
  )
}

export function SimpleSelect({
  value,
  onChange,
  options,
  placeholder = '— chọn —',
  className,
  disabled,
}: {
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  placeholder?: string
  className?: string
  disabled?: boolean
}) {
  const hasEmpty = options.some((o) => o.value === '')
  return (
    <Select value={value === '' ? NONE : value} onValueChange={(v) => onChange(v === NONE ? '' : v)} disabled={disabled}>
      <SelectTrigger className={cn('w-full', className)} size="sm">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {!hasEmpty && <SelectItem value={NONE}>{placeholder}</SelectItem>}
        {options.map((o) => (
          <SelectItem key={o.value || NONE} value={o.value === '' ? NONE : o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export const toOptions = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }))

/** Ô số (rỗng = null). money: gõ "150tr" được. */
export function NumInput({ value, onChange, money: isMoney, integer, min, placeholder, className }: { value: number | null | undefined; onChange: (v: number | null) => void; money?: boolean; integer?: boolean; min?: number; placeholder?: string; className?: string }) {
  return (
    <Input
      key={String(value ?? '')}
      className={cn('h-8', className)}
      inputMode={isMoney ? 'text' : 'decimal'}
      placeholder={placeholder}
      defaultValue={value === null || value === undefined ? '' : isMoney ? money(value) : String(value)}
      onBlur={(e) => {
        const t = e.target.value.trim()
        if (!t) return onChange(null)
        let n = isMoney ? parseMoney(t) : Number(t.replace(',', '.'))
        if (n === null || !Number.isFinite(n)) return onChange(value ?? null)
        if (integer) n = Math.round(n)
        if (min !== undefined && n < min) n = min
        onChange(n)
      }}
    />
  )
}

export function Lbl({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-1', className)}>
      <Label className="text-xs font-medium">{label}</Label>
      {children}
    </div>
  )
}

export function TextArea({ value, onChange, rows = 2 }: { value: string; onChange: (v: string) => void; rows?: number }) {
  return <Textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} className="min-h-0 text-sm" />
}

/** Ô nhiều dòng chỉ báo thay đổi khi rời ô (tránh ghi vault mỗi phím gõ). */
export function BlurArea({ value, onCommit, rows = 2 }: { value: string; onCommit: (v: string) => void; rows?: number }) {
  return <Textarea key={value} rows={rows} defaultValue={value} onBlur={(e) => e.target.value !== value && onCommit(e.target.value)} className="min-h-0 text-sm" />
}

export function DemoBanner() {
  return <div className="rounded-md border border-amber-400/60 bg-amber-100/60 px-3 py-1 text-xs font-semibold text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{DEMO_LABEL}</div>
}

export function DemoBadge() {
  return (
    <Badge variant="outline" className="border-amber-400 text-amber-700 dark:text-amber-300">
      GIẢ LẬP
    </Badge>
  )
}

export function whoLabel(w: { code?: string; name?: string; id: string }) {
  return `${w.code ? w.code + ' · ' : ''}${w.name || w.id}`
}
