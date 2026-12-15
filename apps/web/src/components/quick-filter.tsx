import type { ReactNode } from 'react'
import { useLocale } from '@/lib/i18n'

type Option = { value: string; label: string }
type Props = {
  label?: string
  icon?: ReactNode
  value: string
  onChange: (value: string) => void
  options: readonly Option[]
  emptyLabel?: string
  compact?: boolean
}

export function QuickFilter({ label, icon, value, onChange, options, emptyLabel, compact }: Props) {
  const locale = useLocale()
  const choices = emptyLabel ? [{ value: '', label: emptyLabel }, ...options] : options
  const title = label || emptyLabel || (locale === 'vi' ? 'Bộ lọc' : 'Filter')
  if (!choices.length || (choices.length === 1 && choices[0].value === value)) return null
  if (choices.length > (compact ? 4 : 9) || choices.reduce((n, o) => n + o.label.length, 0) > (compact ? 46 : 110)) {
    return <select aria-label={title} value={value} onChange={e => onChange(e.target.value)}
      className="h-9 min-w-0 max-w-full truncate rounded-lg border bg-card px-2 text-sm sm:max-w-64">
      {!choices.some(o => o.value === value) && <option value={value} disabled>{title}</option>}
      {choices.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  }
  return <div role="group" aria-label={title} className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
    {label && <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">{icon}{label}</span>}
    {choices.map(o =>
      <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
        className="min-h-9 max-w-full cursor-pointer rounded-full border bg-card px-3 text-sm font-medium break-words transition-colors hover:border-primary/60 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground">
        {o.label}
      </button>)}
  </div>
}
