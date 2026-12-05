import { useEffect, useState } from 'react'
import { Calendar, ChevronDown, ChevronsUpDown, Trash2 } from 'lucide-react'
import type { DreamChannelFull, DreamSavedFilter, DreamVideoFilter } from '@aios/shared'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { PlatformIcon } from '@/components/social-icons'
import { dreamI18n } from '@/i18n/dream'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { PLATFORM_LABEL } from './dream-api'
import { fmtShortYmd, todayYmd } from './video-format'

const DATE_PRESETS = [
  { days: 1, key: 'videos.date.24h' },
  { days: 3, key: 'videos.date.3d' },
  { days: 7, key: 'videos.date.7d' },
  { days: 14, key: 'videos.date.14d' },
  { days: 30, key: 'videos.date.30d' },
  { days: 90, key: 'videos.date.90d' },
] as const

const SIDEBAR_PRESETS = [
  { days: 1, key: 'videos.date.24h' },
  { days: 3, key: 'videos.date.3d' },
  { days: 7, key: 'videos.date.7d' },
  { days: 14, key: 'videos.date.14d' },
  { days: 30, key: 'videos.date.30d' },
  { days: undefined, key: 'common.all' },
] as const

/** Chọn mốc ngày nhanh. Mốc 24h tự bỏ lọc hệ số (video < 48h chưa có hệ số) và chuyển sắp xếp Mới nhất để thấy ngay video mới. */
function applyDatePreset(days: number | undefined, filter: DreamVideoFilter, onChange: (patch: Partial<DreamVideoFilter>) => void) {
  if (days === 1) {
    onChange({
      days: 1,
      postedFrom: undefined,
      postedTo: undefined,
      ...(filter.minRatio ? { minRatio: undefined } : {}),
      ...(!filter.sort || filter.sort === 'ratio' ? { sort: 'newest' } : {}),
    })
    return
  }
  onChange({ days, postedFrom: undefined, postedTo: undefined })
}

/** Bộ lọc ngày đang nhắm tới video mới (≤ 7 ngày), nơi video < 48h có thể bị ẩn bởi minRatio. */
export function isRecentDateFilter(filter: DreamVideoFilter): boolean {
  if (filter.postedFrom) {
    const ms = new Date(`${filter.postedFrom}T00:00:00`).getTime()
    if (Number.isFinite(ms) && Date.now() - ms <= 7 * 86_400_000) return true
  }
  return !filter.postedFrom && !filter.postedTo && filter.days !== undefined && filter.days > 0 && filter.days <= 7
}

export function DateFilterButton({ filter, onChange }: { filter: DreamVideoFilter; onChange: (patch: Partial<DreamVideoFilter>) => void }) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const today = todayYmd()
  const hasRange = !!(filter.postedFrom || filter.postedTo)
  const hasDate = hasRange || (filter.days !== undefined && filter.days > 0)

  const label = (() => {
    if (filter.postedFrom && filter.postedTo) return `${fmtShortYmd(filter.postedFrom, locale)} – ${fmtShortYmd(filter.postedTo, locale)}`
    if (filter.postedFrom) return t('videos.date.from', { date: fmtShortYmd(filter.postedFrom, locale) })
    if (filter.postedTo) return t('videos.date.until', { date: fmtShortYmd(filter.postedTo, locale) })
    if (filter.days && filter.days > 0) {
      const preset = DATE_PRESETS.find((p) => p.days === filter.days)
      if (preset) return t(preset.key)
      if (filter.days >= 30 && filter.days % 30 === 0) return t('videos.date.lastMonths', { n: filter.days / 30 })
      return t('videos.date.lastDays', { n: filter.days })
    }
    return t('videos.date.all')
  })()

  const pickPreset = (days: number | undefined) => {
    applyDatePreset(days, filter, onChange)
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="gap-1.5 font-normal" aria-label={t('videos.dateAria')}>
          <Calendar className="size-4 text-muted-foreground" />
          <span className="text-muted-foreground">{t('videos.datePrefix')}</span>
          <span>{label}</span>
          <ChevronDown className="size-4 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-3 p-3" align="start">
        <div className="grid grid-cols-3 gap-1.5">
          {DATE_PRESETS.map((p) => {
            const active = !hasRange && filter.days === p.days
            return (
              <Button key={p.days} type="button" size="sm" variant={active ? 'default' : 'outline'} className="h-8 px-2 text-xs" onClick={() => pickPreset(p.days)}>
                {t(p.key)}
              </Button>
            )
          })}
        </div>
        <Button type="button" size="sm" variant={!hasDate ? 'default' : 'outline'} className="h-8 w-full text-xs" onClick={() => pickPreset(undefined)}>
          {t('videos.date.all')}
        </Button>
        <div className="space-y-2 border-t pt-2.5">
          <p className="text-xs font-medium text-muted-foreground">{t('videos.date.customHeading')}</p>
          <div className="grid gap-2">
            <label className="flex items-center gap-2 text-xs">
              <span className="w-10 shrink-0 text-muted-foreground">{t('filters.dateFrom')}</span>
              <Input
                type="date"
                className="h-8 flex-1 text-xs"
                aria-label={t('filters.dateFromAria')}
                max={filter.postedTo || today}
                value={filter.postedFrom ?? ''}
                onChange={(e) => onChange({ postedFrom: e.target.value || undefined, days: undefined })}
              />
            </label>
            <label className="flex items-center gap-2 text-xs">
              <span className="w-10 shrink-0 text-muted-foreground">{t('filters.dateTo')}</span>
              <Input
                type="date"
                className="h-8 flex-1 text-xs"
                aria-label={t('filters.dateToAria')}
                min={filter.postedFrom || undefined}
                max={today}
                value={filter.postedTo ?? ''}
                onChange={(e) => onChange({ postedTo: e.target.value || undefined, days: undefined })}
              />
            </label>
          </div>
          {hasRange ? (
            <Button type="button" variant="ghost" size="sm" className="h-7 w-full text-xs" onClick={() => pickPreset(undefined)}>
              {t('filters.dateClear')}
            </Button>
          ) : null}
        </div>
        {filter.minRatio && filter.minRatio > 0 ? (
          <div className="flex items-center justify-between gap-2 border-t pt-2 text-xs text-muted-foreground">
            <span>{t('videos.date.unscoredHint', { ratio: filter.minRatio })}</span>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto shrink-0 p-0 text-xs"
              onClick={() => {
                onChange({ minRatio: undefined, sort: !filter.sort || filter.sort === 'ratio' ? 'newest' : filter.sort })
                setOpen(false)
              }}
            >
              {t('videos.date.showNewBtn')}
            </Button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

/** Ô số áp dụng sau ~400ms ngừng gõ. */
function NumInput({ value, onCommit, label, placeholder }: { value: number | undefined; onCommit: (n: number | undefined) => void; label: string; placeholder: string }) {
  const [text, setText] = useState(value === undefined ? '' : String(value))
  const [prev, setPrev] = useState(value)
  if (prev !== value) { setPrev(value); setText(value === undefined ? '' : String(value)) }
  useEffect(() => {
    const t = setTimeout(() => {
      const n = text.trim() === '' ? undefined : Number(text.replace(',', '.'))
      if (n !== undefined && !Number.isFinite(n)) return
      if (n !== value) onCommit(n)
    }, 400)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])
  return <Input inputMode="decimal" aria-label={label} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
}

function RangeRow({ label, min, max, onMin, onMax, unit }: { label: string; min?: number; max?: number; onMin: (n?: number) => void; onMax: (n?: number) => void; unit?: string }) {
  const t = dreamI18n.useT()
  return (
    <div className="space-y-1.5">
      <Label>{label}{unit ? ` (${unit})` : ''}</Label>
      <div className="flex items-center gap-2">
        <NumInput value={min} onCommit={onMin} label={t('filters.fromAria', { label })} placeholder={t('filters.fromPlaceholder')} />
        <span className="text-muted-foreground">–</span>
        <NumInput value={max} onCommit={onMax} label={t('filters.toAria', { label })} placeholder={t('filters.toPlaceholder')} />
      </div>
    </div>
  )
}

export function ChannelPicker({ channels, selected, onChange }: { channels: DreamChannelFull[]; selected: string[]; onChange: (ids: string[]) => void }) {
  const t = dreamI18n.useT()
  const [q, setQ] = useState('')
  const list = channels.filter((c) => c.id !== '_manual' && `${c.name} ${c.handle}`.toLowerCase().includes(q.trim().toLowerCase()))
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="w-full justify-between font-normal" aria-label={t('filters.chooseChannelsAria')}>
          {selected.length ? t('filters.selectedChannels', { count: selected.length }) : t('rules.allChannels')} <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-2 p-2" align="start">
        <Input placeholder={t('filters.searchChannelsPlaceholder')} aria-label={t('filters.searchChannelsAria')} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="max-h-64 space-y-0.5 overflow-y-auto">
          {list.length === 0 ? <p className="p-2 text-sm text-muted-foreground">{t('filters.noChannelsMatch')}</p> : null}
          {list.map((c) => (
            <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent">
              <Checkbox checked={selected.includes(c.id)} onCheckedChange={() => toggle(c.id)} />
              <Avatar className="size-6"><AvatarFallback className="text-xs">{(c.name || '?').charAt(0).toUpperCase()}</AvatarFallback></Avatar>
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              <span className="flex items-center gap-1 text-xs text-muted-foreground"><PlatformIcon platform={c.platform} className="size-3" colored />{PLATFORM_LABEL[c.platform] ?? c.platform}</span>
            </label>
          ))}
        </div>
        {selected.length ? <Button variant="ghost" size="sm" className="w-full" onClick={() => onChange([])}>{t('filters.clearSelection')}</Button> : null}
      </PopoverContent>
    </Popover>
  )
}

export function FilterPanel({
  filter, onChange, channels, groups, saved, onApplySaved, onDeleteSaved, onClear, onSave,
}: {
  filter: DreamVideoFilter
  onChange: (patch: Partial<DreamVideoFilter>) => void
  channels: DreamChannelFull[]
  groups: string[]
  saved: DreamSavedFilter[]
  onApplySaved: (f: DreamSavedFilter) => void
  onDeleteSaved: (f: DreamSavedFilter) => void
  onClear: () => void
  onSave: () => void
}) {
  const t = dreamI18n.useT()
  const today = todayYmd()
  const hasRange = !!(filter.postedFrom || filter.postedTo)
  const days = hasRange ? 0 : (filter.days ?? 0)
  const [unit, setUnit] = useState<'day' | 'month'>(days >= 30 && days % 30 === 0 ? 'month' : 'day')
  const [prevDays, setPrevDays] = useState(days)
  if (prevDays !== days) {
    setPrevDays(days)
    if (days > 0) setUnit(days >= 30 && days % 30 === 0 ? 'month' : 'day')
  }
  const shown = days === 0 ? undefined : unit === 'month' ? days / 30 : days
  const setDays = (n: number | undefined, u = unit) =>
    onChange({ days: n === undefined ? undefined : Math.round(n * (u === 'month' ? 30 : 1)), postedFrom: undefined, postedTo: undefined })
  const analyzed = filter.analyzed ?? 'all'
  const doneOn = analyzed === 'all' || analyzed === 'analyzed'
  const todoOn = analyzed === 'all' || analyzed === 'unanalyzed'
  const setStatus = (done: boolean, todo: boolean) => onChange({ analyzed: done && todo ? 'all' : done ? 'analyzed' : todo ? 'unanalyzed' : 'all' })

  return (
    <div className="space-y-4 text-sm">
      <div className="space-y-1.5"><Label>{t('filters.channel')}</Label><ChannelPicker channels={channels} selected={filter.channels ?? []} onChange={(ids) => onChange({ channels: ids.length ? ids : undefined })} /></div>
      {groups.length > 0 ? <div className="space-y-1.5">
        <Label>{t('filters.channelGroup')}</Label>
        <Select value={filter.group ?? '__all'} onValueChange={(v) => onChange({ group: v === '__all' ? undefined : v })}>
          <SelectTrigger className="w-full" aria-label={t('filters.channelGroup')}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__all">{t('channels.allGroups')}</SelectItem>
            {groups.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
          </SelectContent>
        </Select>
      </div> : null}
      <div className="space-y-1.5">
        <Label>{t('filters.keyword')}</Label>
        <KeywordInput value={filter.q ?? ''} onCommit={(q) => onChange({ q: q || undefined })} />
      </div>
      <RangeRow label={t('filters.ratio')} min={filter.minRatio} max={filter.maxRatio} onMin={(n) => onChange({ minRatio: n })} onMax={(n) => onChange({ maxRatio: n })} />
      <RangeRow label={t('filters.views')} min={filter.minViews} max={filter.maxViews} onMin={(n) => onChange({ minViews: n })} onMax={(n) => onChange({ maxViews: n })} />
      <RangeRow label={t('filters.engagement')} unit="%" min={filter.minEngagement} max={filter.maxEngagement} onMin={(n) => onChange({ minEngagement: n })} onMax={(n) => onChange({ maxEngagement: n })} />
      <div className="space-y-1.5">
        <Label>{t('filters.postedWithin')}</Label>
        <div className="flex flex-wrap gap-1">
          {SIDEBAR_PRESETS.map((p) => {
            const active = !hasRange && (p.days === undefined ? !filter.days : filter.days === p.days)
            return (
              <button
                key={p.key}
                type="button"
                aria-pressed={active}
                onClick={() => applyDatePreset(p.days, filter, onChange)}
                className={cn(
                  'h-7 rounded-md border px-2 text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active ? 'border-primary bg-primary/10 font-medium text-primary' : 'border-input bg-background text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                {t(p.key)}
              </button>
            )
          })}
        </div>
        <div className="flex gap-2">
          <NumInput value={shown} onCommit={(n) => setDays(n)} label={t('filters.daysOrMonthsAria')} placeholder={t('common.all')} />
          <Select value={unit} onValueChange={(u) => { setUnit(u as 'day' | 'month'); if (shown !== undefined) setDays(shown, u as 'day' | 'month') }}>
            <SelectTrigger className="w-28" aria-label={t('filters.timeUnitAria')}><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="day">{t('filters.days')}</SelectItem><SelectItem value="month">{t('filters.months')}</SelectItem></SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label>{t('filters.dateRange')}</Label>
          {hasRange ? (
            <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={() => onChange({ postedFrom: undefined, postedTo: undefined })}>
              {t('filters.dateClear')}
            </button>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <label className="flex items-center gap-2 text-xs">
            <span className="w-9 shrink-0 text-muted-foreground">{t('filters.dateFrom')}</span>
            <Input
              type="date"
              className="h-8 flex-1 text-xs"
              aria-label={t('filters.dateFromAria')}
              max={filter.postedTo || today}
              value={filter.postedFrom ?? ''}
              onChange={(e) => onChange({ postedFrom: e.target.value || undefined, days: undefined })}
            />
          </label>
          <label className="flex items-center gap-2 text-xs">
            <span className="w-9 shrink-0 text-muted-foreground">{t('filters.dateTo')}</span>
            <Input
              type="date"
              className="h-8 flex-1 text-xs"
              aria-label={t('filters.dateToAria')}
              min={filter.postedFrom || undefined}
              max={today}
              value={filter.postedTo ?? ''}
              onChange={(e) => onChange({ postedTo: e.target.value || undefined, days: undefined })}
            />
          </label>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>{t('filters.format')}</Label>
        <Select value={filter.format ?? '__all'} onValueChange={(v) => onChange({ format: v === '__all' ? undefined : (v as 'vertical' | 'horizontal') })}>
          <SelectTrigger className="w-full" aria-label={t('filters.format')}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__all">{t('common.all')}</SelectItem>
            <SelectItem value="vertical">{t('filters.vertical')}</SelectItem>
            <SelectItem value="horizontal">{t('filters.horizontal')}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>{t('filters.status')}</Label>
        <label className="flex items-center gap-2"><Checkbox checked={doneOn} onCheckedChange={(v) => setStatus(v === true, todoOn)} /> {t('filters.analyzed')}</label>
        <label className="flex items-center gap-2"><Checkbox checked={todoOn} onCheckedChange={(v) => setStatus(doneOn, v === true)} /> {t('filters.notAnalyzed')}</label>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" className="flex-1" onClick={onClear}>{t('filters.clearBtn')}</Button>
        <Button variant="outline" size="sm" className="flex-1" onClick={onSave}>{t('filters.saveBtn')}</Button>
      </div>
      {saved.length ? (
        <div className="space-y-1.5">
          <Label>{t('filters.savedHeading')}</Label>
          {saved.map((s) => (
            <div key={s.id} className="flex items-center gap-1">
              <Button variant="ghost" size="sm" className="min-w-0 flex-1 justify-start" onClick={() => onApplySaved(s)}><span className="truncate">{s.name}</span></Button>
              <Button variant="ghost" size="icon" aria-label={t('filters.deleteFilterAria', { name: s.name })} onClick={() => onDeleteSaved(s)}><Trash2 /></Button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function KeywordInput({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const t = dreamI18n.useT()
  const [text, setText] = useState(value)
  const [prev, setPrev] = useState(value)
  if (prev !== value) { setPrev(value); setText(value) }
  useEffect(() => {
    const timer = setTimeout(() => { if (text.trim() !== value) onCommit(text.trim()) }, 400)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])
  return <Input aria-label={t('filters.keyword')} placeholder={t('filters.keywordPlaceholder')} value={text} onChange={(e) => setText(e.target.value)} />
}
