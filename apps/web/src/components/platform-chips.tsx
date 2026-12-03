import { cn } from '@/lib/utils'
import { shellI18n } from '@/i18n/shell'
import { PlatformIcon, PLATFORM_META, type SocialPlatform } from '@/components/social-icons'

export const PLATFORM_ORDER: SocialPlatform[] = ['youtube', 'tiktok', 'facebook', 'linkedin', 'instagram', 'douyin']

/** Danh sách nền tảng lưu dạng "youtube,facebook" → mảng hợp lệ, theo thứ tự PLATFORM_ORDER. */
export function parsePlatformList(v: string | null | undefined): SocialPlatform[] {
  const set = new Set((v ?? '').split(',').map((s) => s.trim()))
  return PLATFORM_ORDER.filter((p) => set.has(p))
}

/** Bật/tắt một nền tảng trong danh sách, giữ thứ tự cố định. */
export function togglePlatform(list: readonly string[], p: SocialPlatform): SocialPlatform[] {
  return list.includes(p) ? PLATFORM_ORDER.filter((x) => x !== p && list.includes(x)) : PLATFORM_ORDER.filter((x) => x === p || list.includes(x))
}

interface Props {
  value: readonly string[]
  onChange: (next: SocialPlatform[]) => void
  /** Bật/tắt một nền tảng; mặc định tính từ value. Truyền vào khi cần đọc giá trị mới nhất (bấm nhanh liên tiếp). */
  onToggle?: (p: SocialPlatform) => void
  /** Số mục theo nền tảng; có thì hiện số cạnh icon, nền tảng 0 mục hiện mờ. */
  counts?: Partial<Record<SocialPlatform, number>>
  /** Hiện tên nền tảng cạnh icon ở chip đang chọn. */
  labelSelected?: boolean
  className?: string
}

/** Nhóm nút icon mạng xã hội để lọc: chọn nhiều, không chọn gì = tất cả. */
export function PlatformChips({ value, onChange, onToggle, counts, labelSelected = true, className }: Props) {
  const t = shellI18n.useT()
  const base = 'inline-flex h-9 items-center gap-1.5 px-2.5 text-sm font-medium outline-none transition-colors focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring'
  const toggle = onToggle ?? ((p: SocialPlatform) => onChange(togglePlatform(value, p)))
  const shown = PLATFORM_ORDER
  const total = counts ? Object.values(counts).reduce((a, b) => a + (b ?? 0), 0) : null
  return (
    <div role="group" aria-label={t('platform.filterAria')} className={cn('flex items-center divide-x overflow-hidden rounded-md border bg-background', className)}>
      <button type="button" aria-pressed={value.length === 0} onClick={() => onChange([])} className={cn(base, value.length === 0 ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent')}>
        {t('platform.all')}{total !== null ? <span className="tabular-nums opacity-70">{total}</span> : null}
      </button>
      {shown.map((p) => {
        const on = value.includes(p)
        const n = counts?.[p]
        return (
          <button key={p} type="button" aria-pressed={on} aria-label={PLATFORM_META[p].label} title={PLATFORM_META[p].label} onClick={() => toggle(p)} className={cn(base, on ? 'bg-primary/10 text-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground')}>
            <PlatformIcon platform={p} colored={on || (counts !== undefined && !!n)} className={cn('size-[18px]', !on && (counts === undefined || !n) && 'opacity-50')} />
            {on && labelSelected ? <span>{PLATFORM_META[p].label}</span> : null}
            {n !== undefined ? <span className="tabular-nums opacity-70">{n}</span> : null}
          </button>
        )
      })}
    </div>
  )
}
