import { useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { useLocale } from '@/lib/i18n'
import { Input } from './ui/input'
import { QuickFilter } from './quick-filter'

export type DateRange = { days: string; from: string; to: string }
const empty = { days: '', from: '', to: '' }

// Use local midnight on each side of the interval, including on DST boundaries.
export function dateBounds(range: DateRange, now = new Date()) {
  const parseDay = (day: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined
    const parsed = new Date(day + 'T00:00:00')
    return Number.isFinite(parsed.getTime()) ? parsed : undefined
  }
  const custom = range.days === 'custom'
  const days = ['1', '7', '30', '90'].includes(range.days) ? Number(range.days) : 0
  const start = custom ? parseDay(range.from)
    : days > 0 ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1) : undefined
  const end = custom ? parseDay(range.to) : days > 0 ? new Date(now) : undefined
  if (end) end.setHours(24, 0, 0, 0)
  const from = start ? start.getTime() : -Infinity
  const until = end ? end.getTime() : Infinity
  return {
    from: start ? start.toISOString() : undefined,
    to: end ? end.toISOString() : undefined,
    inclusiveTo: end ? new Date(until - 1).toISOString() : undefined,
    invalid: from >= until,
    matches(date: string | null | undefined) {
      if (!start && !end) return true
      if (!date) return false
      const time = Date.parse(/^\d{4}-\d\d-\d\d /.test(date) ? date.replace(' ', 'T') + 'Z' : date)
      return time >= from && time < until
    },
  }
}

export function useDateFilter() {
  const [range, setRange] = useState(empty)
  return { range, setRange, reset: () => setRange(empty), ...dateBounds(range) }
}

export function DateFilter({ range, onChange, label }: {
  range: DateRange; onChange: (range: DateRange) => void; label?: string
}) {
  const vi = useLocale() === 'vi'
  const { days, from, to } = range
  return <div className="flex min-w-0 flex-wrap items-center gap-2">
    <QuickFilter label={label || (vi ? 'Thời gian' : 'Date')} icon={<CalendarDays className="size-4" />}
      options={[
        { value: '', label: vi ? 'Tất cả' : 'All' },
        { value: '1', label: vi ? 'Hôm nay' : 'Today' },
        ...[7, 30, 90].map(n => ({ value: String(n), label: n + (vi ? ' ngày' : ' days') })),
        { value: 'custom', label: vi ? 'Tùy chọn' : 'Custom' },
      ]}
      value={days} onChange={days => onChange({ ...range, days })} />
    {days === 'custom' && <>
      <label className="flex items-center gap-2 text-sm">{vi ? 'Từ' : 'From'}
        <Input type="date" className="h-9 w-auto" value={from} max={to || undefined} onChange={e => onChange({ ...range, from: e.target.value })} />
      </label>
      <label className="flex items-center gap-2 text-sm">{vi ? 'Đến' : 'To'}
        <Input type="date" className="h-9 w-auto" value={to} min={from || undefined} onChange={e => onChange({ ...range, to: e.target.value })} />
      </label>
      {from && to && from > to && <span role="alert" className="text-sm text-destructive">{vi ? 'Ngày kết thúc phải từ ngày bắt đầu trở đi.' : 'End date cannot precede start date.'}</span>}
    </>}
  </div>
}
