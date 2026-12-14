import { Filter } from 'lucide-react'
import type { CareTag } from '@aios/shared'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { careI18n } from '@/i18n/care'
import { activeFilterCount, useStaff, type ThreadFilter } from './care-api'

/** Nút chọn một trong vài giá trị (giá trị undefined = "Tất cả"). */
function Seg<T extends string>({ value, options, onChange }: { value: T | undefined; options: { v: T | undefined; label: string }[]; onChange: (v: T | undefined) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {options.map((o) => (
        <button
          key={o.v ?? 'all'}
          type="button"
          aria-pressed={value === o.v}
          onClick={() => onChange(o.v)}
          className={cn('rounded-full border px-2.5 py-0.5 text-[12px]', value === o.v ? 'border-tint-border bg-tint text-tint-foreground' : 'text-muted-foreground hover:bg-muted')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{title}</div>
      {children}
    </div>
  )
}

/** Bảng lọc hội thoại kiểu Pancake: trạng thái, SĐT, thẻ, nhân viên, nguồn, thời gian. */
export function ThreadFilterPanel({ value, onChange, account, tags }: { value: ThreadFilter; onChange: (f: ThreadFilter) => void; account: string | null; tags: CareTag[] }) {
  const t = careI18n.useT()
  const meta = useStaff(account).data
  const staff = meta?.staff ?? []
  const sources = [meta?.hasAds ? { v: 'ad' as const, label: t('filter.fromAd') } : null, meta?.hasPosts ? { v: 'post' as const, label: t('filter.fromPost') } : null].filter((x) => x !== null)
  const n = activeFilterCount(value)
  const set = (patch: Partial<ThreadFilter>) => onChange({ ...value, ...patch })
  const toggleTag = (id: number) => {
    const cur = value.tags ?? []
    set({ tags: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id], noTag: false })
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t('filter.title')}
          title={t('filter.title')}
          className={cn(
            'relative flex h-8 shrink-0 items-center gap-1 rounded-[8px] border px-2 text-[12px] transition-colors',
            n ? 'border-tint-border bg-tint text-tint-foreground' : 'bg-inner text-muted-foreground hover:bg-muted',
          )}
        >
          <Filter className="size-3.5" />
          {n ? <span className="font-semibold">{n}</span> : null}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3 p-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">{t('filter.title')}</span>
          {n ? <button type="button" className="text-[12px] text-muted-foreground hover:text-foreground" onClick={() => onChange({})}>{t('filter.clear')}</button> : null}
        </div>

        <Section title={t('filter.reply')}>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={!!value.unreplied} onCheckedChange={(v) => set({ unreplied: v === true || undefined })} />
            {t('filter.unreplied')}
          </label>
        </Section>

        <Section title={t('filter.phone')}>
          <Seg value={value.phone} onChange={(v) => set({ phone: v })} options={[{ v: undefined, label: t('filter.all') }, { v: 'yes', label: t('filter.hasPhone') }, { v: 'no', label: t('filter.noPhone') }]} />
        </Section>

        <Section title={t('tags.title')}>
          {account ? (
            tags.length ? (
              <div className="space-y-2">
                <div className="flex max-h-32 flex-wrap gap-1 overflow-y-auto">
                  {tags.map((x) => {
                    const on = value.tags?.includes(x.id)
                    return (
                      <button
                        key={x.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleTag(x.id)}
                        className={cn('rounded-full border px-2 py-0.5 text-[11px] font-medium', on ? 'border-transparent text-white' : 'bg-background text-foreground/80 hover:bg-muted')}
                        style={on ? { backgroundColor: x.color ?? '#64748b' } : { borderColor: x.color ?? undefined }}
                      >
                        {x.name}
                      </button>
                    )
                  })}
                </div>
                {(value.tags?.length ?? 0) > 1 ? (
                  <Seg value={value.tagMode ?? 'any'} onChange={(v) => set({ tagMode: v ?? 'any' })} options={[{ v: 'any', label: t('filter.tagAny') }, { v: 'all', label: t('filter.tagAll') }]} />
                ) : null}
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={!!value.noTag} onCheckedChange={(v) => set({ noTag: v === true || undefined, tags: v === true ? [] : value.tags })} />
                  {t('filter.noTag')}
                </label>
              </div>
            ) : <p className="text-xs text-muted-foreground">{t('tags.none')}</p>
          ) : <p className="text-xs text-muted-foreground">{t('filter.pickPage')}</p>}
        </Section>

        {account && staff.length && meta?.hasAssignments ? (
          <Section title={t('filter.assignee')}>
            <Select value={value.assignee ?? '__all'} onValueChange={(v) => set({ assignee: v === '__all' ? undefined : v })}>
              <SelectTrigger size="sm" className="h-8 w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all">{t('filter.all')}</SelectItem>
                <SelectItem value="none">{t('filter.unassigned')}</SelectItem>
                {staff.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Section>
        ) : null}

        {sources.length || value.source ? (
          <Section title={t('filter.source')}>
            <Seg value={value.source} onChange={(v) => set({ source: v })} options={[{ v: undefined, label: t('filter.all') }, ...sources]} />
          </Section>
        ) : null}

        <Section title={t('filter.time')}>
          <Seg
            value={value.range}
            onChange={(v) => set({ range: v })}
            options={[{ v: undefined, label: t('filter.all') }, { v: 'today', label: t('filter.today') }, { v: '7d', label: t('filter.7d') }, { v: '30d', label: t('filter.30d') }, { v: 'custom', label: t('filter.custom') }]}
          />
          {value.range === 'custom' ? (
            <div className="flex items-center gap-1.5">
              <Input type="date" className="h-8 text-xs" value={value.from ?? ''} onChange={(e) => set({ from: e.target.value || undefined })} aria-label={t('filter.from')} />
              <span className="text-muted-foreground">–</span>
              <Input type="date" className="h-8 text-xs" value={value.to ?? ''} onChange={(e) => set({ to: e.target.value || undefined })} aria-label={t('filter.to')} />
            </div>
          ) : null}
        </Section>
      </PopoverContent>
    </Popover>
  )
}
