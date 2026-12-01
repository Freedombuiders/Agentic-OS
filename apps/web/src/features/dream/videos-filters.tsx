import { useEffect, useState } from 'react'
import { ChevronsUpDown, Trash2 } from 'lucide-react'
import type { DreamChannelFull, DreamSavedFilter, DreamVideoFilter } from '@aios/shared'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { PLATFORM_LABEL } from './dream-api'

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
  return (
    <div className="space-y-1.5">
      <Label>{label}{unit ? ` (${unit})` : ''}</Label>
      <div className="flex items-center gap-2">
        <NumInput value={min} onCommit={onMin} label={`${label} từ`} placeholder="Từ" />
        <span className="text-muted-foreground">–</span>
        <NumInput value={max} onCommit={onMax} label={`${label} đến`} placeholder="Đến" />
      </div>
    </div>
  )
}

function ChannelPicker({ channels, selected, onChange }: { channels: DreamChannelFull[]; selected: string[]; onChange: (ids: string[]) => void }) {
  const [q, setQ] = useState('')
  const list = channels.filter((c) => c.id !== '_manual' && `${c.name} ${c.handle}`.toLowerCase().includes(q.trim().toLowerCase()))
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="w-full justify-between font-normal" aria-label="Chọn kênh">
          {selected.length ? `${selected.length} kênh đã chọn` : 'Tất cả kênh'} <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-2 p-2" align="start">
        <Input placeholder="Tìm kênh…" aria-label="Tìm kênh" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="max-h-64 space-y-0.5 overflow-y-auto">
          {list.length === 0 ? <p className="p-2 text-sm text-muted-foreground">Không có kênh nào khớp.</p> : null}
          {list.map((c) => (
            <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent">
              <Checkbox checked={selected.includes(c.id)} onCheckedChange={() => toggle(c.id)} />
              <Avatar className="size-6"><AvatarFallback className="text-xs">{(c.name || '?').charAt(0).toUpperCase()}</AvatarFallback></Avatar>
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              <span className="text-xs text-muted-foreground">{PLATFORM_LABEL[c.platform] ?? c.platform}</span>
            </label>
          ))}
        </div>
        {selected.length ? <Button variant="ghost" size="sm" className="w-full" onClick={() => onChange([])}>Bỏ chọn hết</Button> : null}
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
  const days = filter.days ?? 0
  const [unit, setUnit] = useState<'day' | 'month'>(days >= 30 && days % 30 === 0 ? 'month' : 'day')
  const shown = days === 0 ? undefined : unit === 'month' ? days / 30 : days
  const setDays = (n: number | undefined, u = unit) => onChange({ days: n === undefined ? undefined : Math.round(n * (u === 'month' ? 30 : 1)) })
  const analyzed = filter.analyzed ?? 'all'
  const doneOn = analyzed === 'all' || analyzed === 'analyzed'
  const todoOn = analyzed === 'all' || analyzed === 'unanalyzed'
  const setStatus = (done: boolean, todo: boolean) => onChange({ analyzed: done && todo ? 'all' : done ? 'analyzed' : todo ? 'unanalyzed' : 'all' })

  return (
    <div className="space-y-4 text-sm">
      <div className="space-y-1.5"><Label>Kênh</Label><ChannelPicker channels={channels} selected={filter.channels ?? []} onChange={(ids) => onChange({ channels: ids.length ? ids : undefined })} /></div>
      <div className="space-y-1.5">
        <Label>Nhóm kênh</Label>
        <Select value={filter.group ?? '__all'} onValueChange={(v) => onChange({ group: v === '__all' ? undefined : v })}>
          <SelectTrigger className="w-full" aria-label="Nhóm kênh"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__all">Tất cả nhóm</SelectItem>
            {groups.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>Từ khoá</Label>
        <KeywordInput value={filter.q ?? ''} onCommit={(q) => onChange({ q: q || undefined })} />
      </div>
      <RangeRow label="Hệ số ×" min={filter.minRatio} max={filter.maxRatio} onMin={(n) => onChange({ minRatio: n })} onMax={(n) => onChange({ maxRatio: n })} />
      <RangeRow label="Lượt xem" min={filter.minViews} max={filter.maxViews} onMin={(n) => onChange({ minViews: n })} onMax={(n) => onChange({ maxViews: n })} />
      <RangeRow label="Tương tác" unit="%" min={filter.minEngagement} max={filter.maxEngagement} onMin={(n) => onChange({ minEngagement: n })} onMax={(n) => onChange({ maxEngagement: n })} />
      <div className="space-y-1.5">
        <Label>Đăng trong</Label>
        <div className="flex gap-2">
          <NumInput value={shown} onCommit={(n) => setDays(n)} label="Số ngày hoặc tháng" placeholder="Tất cả" />
          <Select value={unit} onValueChange={(u) => { setUnit(u as 'day' | 'month'); if (shown !== undefined) setDays(shown, u as 'day' | 'month') }}>
            <SelectTrigger className="w-28" aria-label="Đơn vị thời gian"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="day">ngày</SelectItem><SelectItem value="month">tháng</SelectItem></SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Nền tảng</Label>
        <Select value={filter.platform ?? '__all'} onValueChange={(v) => onChange({ platform: v === '__all' ? undefined : (v as DreamVideoFilter['platform']) })}>
          <SelectTrigger className="w-full" aria-label="Nền tảng"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__all">Tất cả</SelectItem>
            {Object.entries(PLATFORM_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>Định dạng</Label>
        <Select value={filter.format ?? '__all'} onValueChange={(v) => onChange({ format: v === '__all' ? undefined : (v as 'vertical' | 'horizontal') })}>
          <SelectTrigger className="w-full" aria-label="Định dạng"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__all">Tất cả</SelectItem>
            <SelectItem value="vertical">Video dọc</SelectItem>
            <SelectItem value="horizontal">Video ngang</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Trạng thái</Label>
        <label className="flex items-center gap-2"><Checkbox checked={doneOn} onCheckedChange={(v) => setStatus(v === true, todoOn)} /> Đã phân tích</label>
        <label className="flex items-center gap-2"><Checkbox checked={todoOn} onCheckedChange={(v) => setStatus(doneOn, v === true)} /> Chưa phân tích</label>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" className="flex-1" onClick={onClear}>Xoá lọc</Button>
        <Button variant="outline" size="sm" className="flex-1" onClick={onSave}>Lưu bộ lọc</Button>
      </div>
      {saved.length ? (
        <div className="space-y-1.5">
          <Label>Bộ lọc đã lưu</Label>
          {saved.map((s) => (
            <div key={s.id} className="flex items-center gap-1">
              <Button variant="ghost" size="sm" className="min-w-0 flex-1 justify-start" onClick={() => onApplySaved(s)}><span className="truncate">{s.name}</span></Button>
              <Button variant="ghost" size="icon" aria-label={`Xoá bộ lọc ${s.name}`} onClick={() => onDeleteSaved(s)}><Trash2 /></Button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function KeywordInput({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [text, setText] = useState(value)
  const [prev, setPrev] = useState(value)
  if (prev !== value) { setPrev(value); setText(value) }
  useEffect(() => {
    const t = setTimeout(() => { if (text.trim() !== value) onCommit(text.trim()) }, 400)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])
  return <Input aria-label="Từ khoá" placeholder="Tìm trong tiêu đề và chú thích" value={text} onChange={(e) => setText(e.target.value)} />
}
