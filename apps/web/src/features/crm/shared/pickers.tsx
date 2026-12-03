// ContactPicker / CompanyPicker: chọn bản ghi có tìm kiếm, có "+ tạo nhanh".
import { useDeferredValue, useState, type ReactNode } from 'react'
import { Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { crmI18n } from '@/i18n/crm'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { crmApi, useCompanies, useCompany, useContact, useContacts, useInvalidateCrm } from '../crm-api'
import { errMsg } from './util'

interface Item {
  id: number
  label: string
  sub?: string
}

function Suggest({
  selected,
  items,
  loading,
  query,
  setQuery,
  onPick,
  onClear,
  onCreate,
  placeholder,
  className,
}: {
  selected: ReactNode | null
  items: Item[]
  loading: boolean
  query: string
  setQuery: (q: string) => void
  onPick: (id: number) => void
  onClear: () => void
  onCreate: (name: string) => void
  placeholder: string
  className?: string
}) {
  const t = crmI18n.useT()
  const [open, setOpen] = useState(false)
  if (selected) {
    return (
      <div className={cn('flex h-9 items-center justify-between gap-2 rounded-md border px-3 text-sm', className)}>
        <span className="truncate">{selected}</span>
        <button type="button" aria-label={t('common.clear')} onClick={onClear} className="text-muted-foreground hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>
    )
  }
  const name = query.trim()
  return (
    <div className={cn('relative', className)}>
      <Input value={query} placeholder={placeholder} onChange={(e) => setQuery(e.target.value)} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} />
      {open && (
        <div className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-md border bg-popover p-1 text-sm shadow-md">
          {loading && <p className="px-2 py-1.5 text-xs text-muted-foreground">{t('picker.searching')}</p>}
          {items.map((it) => (
            <button key={it.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onPick(it.id); setQuery(''); setOpen(false) }} className="flex w-full flex-col rounded px-2 py-1.5 text-left hover:bg-muted">
              <span>{it.label}</span>
              {it.sub && <span className="text-[11px] text-muted-foreground">{it.sub}</span>}
            </button>
          ))}
          {!loading && !items.length && !name && <p className="px-2 py-1.5 text-xs text-muted-foreground">{t('picker.typeToSearch')}</p>}
          {name && (
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onCreate(name); setQuery(''); setOpen(false) }} className="flex w-full items-center gap-1.5 rounded px-2 py-1.5 text-left text-primary hover:bg-muted">
              <Plus className="size-3.5" /> {t('picker.createNamed', { name })}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** Chọn khách. onChange(id | null). Có "+ Create mới" ngay từ tên đang gõ. */
export function ContactPicker({ value, onChange, placeholder, className }: { value: number | null; onChange: (id: number | null) => void; placeholder?: string; className?: string }) {
  const t = crmI18n.useT()
  const [query, setQuery] = useState('')
  const dq = useDeferredValue(query.trim())
  const list = useContacts({ q: dq || undefined, limit: 8, sort: dq ? 'name' : 'updated' })
  const cur = useContact(value)
  const invalidate = useInvalidateCrm()
  const create = async (name: string) => {
    try {
      const c = await crmApi.createContact({ name })
      void invalidate()
      onChange(c.id)
      toast.success(t('picker.contactCreated', { name: c.name }))
    } catch (e) {
      toast.error(errMsg(e))
    }
  }
  return (
    <Suggest
      className={className}
      placeholder={placeholder ?? t('picker.searchContact')}
      selected={value ? (cur.data?.contact.name ?? t('picker.contactFallback', { id: value })) : null}
      items={(list.data?.items ?? []).map((c) => ({ id: c.id, label: c.name, sub: [c.companyName, c.phone].filter(Boolean).join(' · ') }))}
      loading={list.isFetching}
      query={query}
      setQuery={setQuery}
      onPick={onChange}
      onClear={() => onChange(null)}
      onCreate={create}
    />
  )
}

/** Chọn công ty. onChange(id | null). Có "+ Create mới" từ tên đang gõ. */
export function CompanyPicker({ value, onChange, placeholder, className }: { value: number | null; onChange: (id: number | null) => void; placeholder?: string; className?: string }) {
  const t = crmI18n.useT()
  const [query, setQuery] = useState('')
  const dq = useDeferredValue(query.trim())
  const list = useCompanies({ q: dq || undefined, limit: 8 })
  const cur = useCompany(value)
  const invalidate = useInvalidateCrm()
  const create = async (name: string) => {
    try {
      const c = await crmApi.createCompany({ name })
      void invalidate()
      onChange(c.id)
      toast.success(t('picker.companyCreated', { name: c.name }))
    } catch (e) {
      toast.error(errMsg(e))
    }
  }
  return (
    <Suggest
      className={className}
      placeholder={placeholder ?? t('picker.searchCompany')}
      selected={value ? (cur.data?.company.name ?? t('picker.companyFallback', { id: value })) : null}
      items={(list.data?.items ?? []).map((c) => ({ id: c.id, label: c.name, sub: [c.taxCode, c.industry].filter(Boolean).join(' · ') }))}
      loading={list.isFetching}
      query={query}
      setQuery={setQuery}
      onPick={onChange}
      onClear={() => onChange(null)}
      onCreate={create}
    />
  )
}
