// Bộ chọn gọn dùng trong Pipeline + Hợp đồng (khách, công ty, người phụ trách, sản phẩm).
import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { useProducts } from '@/features/products/products-api'
import { CRM_KEY, crmApi, useCompanies, useContacts, useCrmSettings } from '../../crm-api'

interface PickProps {
  id: number | null
  name?: string
  onChange: (id: number | null, name: string) => void
  placeholder?: string
}

function PickShell({ id, label, onClear, children, query, setQuery, placeholder }: { id: number | null; label: string; onClear: () => void; children: React.ReactNode; query: string; setQuery: (s: string) => void; placeholder?: string }) {
  if (id) {
    return (
      <div className="flex h-9 items-center justify-between gap-1 rounded-md border px-3 text-sm">
        <span className="truncate">{label || `#${id}`}</span>
        <button type="button" className="text-muted-foreground hover:text-foreground" onClick={onClear} aria-label="Bỏ chọn">
          <X className="size-3.5" />
        </button>
      </div>
    )
  }
  return (
    <div className="relative">
      <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={placeholder} />
      {query.trim() && <div className="absolute z-50 mt-1 max-h-56 w-full overflow-auto rounded-md border bg-popover p-1 shadow-md">{children}</div>}
    </div>
  )
}

const optCls = 'flex w-full items-center gap-1.5 rounded px-2 py-1.5 text-left text-sm hover:bg-accent'

export function ContactPick({ id, name, onChange, placeholder = 'Tìm khách theo tên / SĐT…' }: PickProps) {
  const [q, setQ] = useState('')
  const res = useContacts({ q: q.trim(), limit: 8 })
  const qc = useQueryClient()
  const create = async () => {
    try {
      const c = await crmApi.createContact({ name: q.trim(), lifecycle: 'lead' })
      void qc.invalidateQueries({ queryKey: CRM_KEY })
      onChange(c.id, c.name)
      setQ('')
      toast.success(`Đã tạo khách "${c.name}"`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không tạo được khách.')
    }
  }
  return (
    <PickShell id={id} label={name ?? ''} onClear={() => onChange(null, '')} query={q} setQuery={setQ} placeholder={placeholder}>
      {(res.data?.items ?? []).map((c) => (
        <button key={c.id} type="button" className={optCls} onClick={() => { onChange(c.id, c.name); setQ('') }}>
          <span className="truncate">{c.name}</span>
          <span className="ml-auto truncate text-xs text-muted-foreground">{c.phone || c.companyName}</span>
        </button>
      ))}
      <button type="button" className={`${optCls} text-primary`} onClick={create}>
        <Plus className="size-3.5" /> Tạo nhanh "{q.trim()}"
      </button>
    </PickShell>
  )
}

export function CompanyPick({ id, name, onChange, placeholder = 'Tìm công ty…' }: PickProps) {
  const [q, setQ] = useState('')
  const res = useCompanies({ q: q.trim(), limit: 8 })
  const qc = useQueryClient()
  const create = async () => {
    try {
      const c = await crmApi.createCompany({ name: q.trim() })
      void qc.invalidateQueries({ queryKey: CRM_KEY })
      onChange(c.id, c.name)
      setQ('')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không tạo được công ty.')
    }
  }
  return (
    <PickShell id={id} label={name ?? ''} onClear={() => onChange(null, '')} query={q} setQuery={setQ} placeholder={placeholder}>
      {(res.data?.items ?? []).map((c) => (
        <button key={c.id} type="button" className={optCls} onClick={() => { onChange(c.id, c.name); setQ('') }}>
          {c.name}
        </button>
      ))}
      <button type="button" className={`${optCls} text-primary`} onClick={create}>
        <Plus className="size-3.5" /> Tạo nhanh "{q.trim()}"
      </button>
    </PickShell>
  )
}

/** Người phụ trách: gõ tự do, gợi ý từ cài đặt. */
export function OwnerInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { settings } = useCrmSettings()
  const list = [...new Set([...settings.owners, settings.userName].filter(Boolean))]
  return (
    <>
      <Input value={value} onChange={(e) => onChange(e.target.value)} list="crm-owner-list" placeholder="Tên người phụ trách" />
      <datalist id="crm-owner-list">{list.map((o) => <option key={o} value={o} />)}</datalist>
    </>
  )
}

/** Sản phẩm: gợi ý từ /api/products nhưng cho gõ tự do. */
export function ProductInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const q = useProducts()
  const names = (q.data?.products ?? []).map((p) => p.ten)
  return (
    <>
      <Input value={value} onChange={(e) => onChange(e.target.value)} list="crm-product-list" placeholder="Sản phẩm / dịch vụ" />
      <datalist id="crm-product-list">{names.map((n) => <option key={n} value={n} />)}</datalist>
    </>
  )
}

export function MoneyField({ value, onChange, placeholder = 'VD: 150tr' }: { value: number | null; onChange: (v: number | null) => void; placeholder?: string }) {
  return <MoneyInner value={value} onChange={onChange} placeholder={placeholder} />
}
import { money, parseMoney } from '../../lib/format'
function MoneyInner({ value, onChange, placeholder }: { value: number | null; onChange: (v: number | null) => void; placeholder?: string }) {
  const [text, setText] = useState<string | null>(null)
  const shown = text ?? (value == null ? '' : value.toLocaleString('vi-VN'))
  const bad = text != null && Number.isNaN(parseMoney(text))
  return (
    <div>
      <Input
        value={shown}
        placeholder={placeholder}
        aria-invalid={bad}
        onFocus={() => setText(value == null ? '' : String(value))}
        onChange={(e) => {
          setText(e.target.value)
          const v = parseMoney(e.target.value)
          if (v === null || !Number.isNaN(v)) onChange(v)
        }}
        onBlur={() => setText(null)}
      />
      {text != null && !bad && parseMoney(text) != null && <p className="mt-0.5 text-[11px] text-muted-foreground">= {money(parseMoney(text))}</p>}
    </div>
  )
}
