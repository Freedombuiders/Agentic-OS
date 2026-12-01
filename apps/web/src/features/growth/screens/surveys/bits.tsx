// Thành phần dùng chung trong Bước 2 và Bước 3.
import { useSearchParams } from 'react-router'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import type { ReactNode } from 'react'
import { useGrowthDb } from '../../growth-api'

export function Pick({ value, options, onChange, placeholder, className, disabled }: { value: string; options: { value: string; label: string }[]; onChange: (v: string) => void; placeholder?: string; className?: string; disabled?: boolean }) {
  return (
    <Select value={value || undefined} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger size="sm" className={className ?? 'w-full min-w-40'}>
        <SelectValue placeholder={placeholder ?? 'Chọn…'} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function LabeledField({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs font-medium">{label}</Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

/** Tab con theo tham số ?sub= (giữ nguyên ?tab=). */
export function useSub<T extends string>(ids: readonly T[], def: T): [T, (s: T) => void] {
  const [params, setParams] = useSearchParams()
  const raw = params.get('sub') as T | null
  const sub = raw && ids.includes(raw) ? raw : def
  return [
    sub,
    (s) => {
      const next = new URLSearchParams(params)
      next.set('sub', s)
      setParams(next)
    },
  ]
}

export function SubTabs({ items, value, onChange }: { items: readonly { id: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <Tabs value={value} onValueChange={onChange}>
      <div className="overflow-x-auto">
        <TabsList>
          {items.map((s) => (
            <TabsTrigger key={s.id} value={s.id} className="text-xs">
              {s.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
    </Tabs>
  )
}

/** Tên khách + mã. */
export function useCustomerName() {
  const db = useGrowthDb()
  return (id: string) => {
    const c = db?.get('customer', id)
    return c ? `${c.anonymousName || c.fullName || id} (${id})` : id
  }
}

export function CustomerPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const db = useGrowthDb()
  const name = useCustomerName()
  const opts = (db?.list('customer') ?? []).map((c) => ({ value: c.id, label: name(c.id) }))
  return <Pick value={value} options={opts} onChange={onChange} placeholder="Chọn khách…" className="w-64" />
}

export function Tone({ tone, children }: { tone?: 'green' | 'blue' | 'amber'; children: ReactNode }) {
  const cls = tone === 'green' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : tone === 'amber' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' : tone === 'blue' ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' : ''
  return (
    <Badge variant="secondary" className={cls}>
      {children}
    </Badge>
  )
}
