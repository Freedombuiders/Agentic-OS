// Khối nhỏ dùng chung trong màn Market Research: hạng, ô điểm, sao, ảnh đại diện, hook dữ liệu, mở hồ sơ qua ?id=.
import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, Star, X } from 'lucide-react'
import type { GrowthRecord } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { fileUrl } from '../../growth-api'
import { useConfirm } from '../../ui/common'
import { today } from '../../lib/format'
import { isImagePath, profileName, type Rank } from '../../domain/market-research'

const RANK_STYLE: Record<Rank | 'none', string> = {
  A: 'bg-emerald-600 text-white',
  B: 'bg-amber-500 text-white',
  C: 'bg-slate-400 text-white',
  none: 'bg-muted text-muted-foreground',
}

export function RankBadge({ rank, big }: { rank: Rank | null; big?: boolean }) {
  return (
    <span className={cn('inline-flex items-center justify-center rounded font-semibold', big ? 'size-9 text-base' : 'size-6 text-xs', RANK_STYLE[rank ?? 'none'])} title={rank ? `Hạng ${rank}` : 'Chưa chấm đủ 8 tiêu chí'}>
      {rank ?? '–'}
    </span>
  )
}

/** Ô điểm: 0–4 đỏ nhạt, 5–7 vàng, 8–10 xanh, null xám (chưa chấm, không phải 0). */
export function ScoreCell({ v }: { v: number | null }) {
  const tone = v === null ? 'bg-muted text-muted-foreground' : v >= 8 ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : v >= 5 ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200' : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
  return <span className={cn('inline-flex h-6 min-w-7 items-center justify-center rounded px-1 text-xs tabular-nums', tone)}>{v ?? '–'}</span>
}

export function Stars({ value, onChange, size = 'size-4' }: { value: number | null | undefined; onChange?: (v: number | null) => void; size?: string }) {
  return (
    <span className="inline-flex" role={onChange ? 'group' : undefined} aria-label="Số sao tiềm năng">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" disabled={!onChange} className={cn('p-0.5', !onChange && 'cursor-default')} onClick={() => onChange?.(value === n ? null : n)} aria-label={`${n} sao`}>
          <Star className={cn(size, (value ?? 0) >= n ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40')} />
        </button>
      ))}
    </span>
  )
}

export function Avatar({ profile, size = 32 }: { profile: GrowthRecord; size?: number }) {
  const img = (profile.portraits as string[] | undefined)?.find(isImagePath)
  const name = profileName(profile)
  return img ? (
    <img src={fileUrl(img)} alt={name} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} loading="lazy" />
  ) : (
    <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-primary/10 font-medium text-primary" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {name.replace(/^(NC|KH)-/, '').trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

export function Thumb({ path, h = 44, className }: { path?: string; h?: number; className?: string }) {
  return path && isImagePath(path) ? (
    <img src={fileUrl(path)} alt="" className={cn('shrink-0 rounded object-cover', className)} style={{ height: h, width: h * 1.3 }} loading="lazy" />
  ) : (
    <span className={cn('inline-block shrink-0 rounded bg-muted', className)} style={{ height: h, width: h * 1.3 }} />
  )
}

export function FitBadges({ profile }: { profile: GrowthRecord }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {profile.fitCustomer && <Badge variant="secondary" className="text-[10px]">KH</Badge>}
      {profile.fitPartner && <Badge variant="secondary" className="text-[10px]">ĐT</Badge>}
      {profile.fitAffiliate && <Badge variant="secondary" className="text-[10px]">AF</Badge>}
    </span>
  )
}

export function DueDate({ date, day = today() }: { date: string; day?: string }) {
  if (!date) return <span className="text-xs text-muted-foreground">—</span>
  const late = date < day
  return <span className={cn('text-xs tabular-nums', late ? 'font-semibold text-destructive' : date === day ? 'font-semibold text-amber-600' : 'text-muted-foreground')}>{date.split('-').reverse().join('/')}{late ? ' · quá hạn' : ''}</span>
}

/** Danh sách con có thêm/sửa/xoá/đưa lên-xuống. */
export function ListEditor<T extends { id: string }>({
  items,
  onChange,
  render,
  make,
  addLabel,
  noun,
  isBlank,
  title,
  sortable = true,
  extra,
}: {
  items: T[]
  onChange: (next: T[]) => void
  render: (item: T, update: (patch: Partial<T>) => void, index: number) => ReactNode
  make: () => T
  addLabel: string
  noun: string
  isBlank?: (item: T) => boolean
  title?: (item: T) => string
  sortable?: boolean
  extra?: ReactNode
}) {
  const { ask, dialog } = useConfirm()
  const update = (id: string, patch: Partial<T>) => onChange(items.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  const move = (i: number, d: -1 | 1) => {
    const n = [...items]
    ;[n[i], n[i + d]] = [n[i + d]!, n[i]!]
    onChange(n)
  }
  const remove = async (it: T) => {
    if (!isBlank?.(it) && !(await ask({ title: `Bỏ ${noun}${title?.(it) ? ` “${title(it)}”` : ''}?`, confirmText: 'Bỏ', danger: true }))) return
    onChange(items.filter((x) => x.id !== it.id))
  }
  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <div key={it.id} className="flex items-start gap-1.5 rounded-md border p-2">
          {sortable && items.length > 1 && (
            <span className="flex flex-col">
              <Button type="button" size="icon-xs" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Đưa lên"><ArrowUp /></Button>
              <Button type="button" size="icon-xs" variant="ghost" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label="Đưa xuống"><ArrowDown /></Button>
            </span>
          )}
          <div className="min-w-0 flex-1">{render(it, (p) => update(it.id, p), i)}</div>
          <Button type="button" size="icon-xs" variant="ghost" onClick={() => void remove(it)} aria-label={`Bỏ ${noun}`}><X /></Button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="xs" variant="outline" onClick={() => onChange([...items, make()])}>+ {addLabel}</Button>
        {extra}
      </div>
      {dialog}
    </div>
  )
}
