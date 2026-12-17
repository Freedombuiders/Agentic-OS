// Mảnh dùng chung cho hai màn catalog: định dạng số, 4 trạng thái bảng, ghi chú cột đã ẩn.
import type { ReactNode } from 'react'
import { AlertTriangle, Inbox, RefreshCw, SearchX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { spaCatalogI18n } from '@/i18n/spa-catalog'

const { useT } = spaCatalogI18n

/** 1.234.567đ — tiền luôn là số nguyên đồng nên không có phần thập phân. */
export const spaMoney = (n: number | null | undefined): string =>
  n == null ? '—' : `${Math.round(n).toLocaleString('vi-VN')}đ`

export const spaNumber = (n: number | null | undefined, digits = 0): string =>
  n == null ? '—' : n.toLocaleString('vi-VN', { maximumFractionDigits: digits })

/** 90 phút → "1g30p" cho dễ đọc, 45 → "45 phút". */
export function spaDuration(min: number | null | undefined, minuteLabel: string): string {
  if (min == null || min <= 0) return '—'
  if (min < 60) return `${min} ${minuteLabel}`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m === 0 ? `${h}g` : `${h}g${String(m).padStart(2, '0')}`
}

export function SpaCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      data-spa-panel className={`rounded-xl border p-4 ${className}`}
      style={{ background: 'var(--spa-surface)', borderColor: 'var(--spa-border)' }}
    >
      {children}
    </div>
  )
}

/** Khung bảng: viền 1px, không đổ bóng — đúng quy tắc màu của module. */
export function SpaTableFrame({ children }: { children: ReactNode }) {
  return (
    <div
      className="overflow-x-auto rounded-xl border"
      style={{ background: 'var(--spa-surface)', borderColor: 'var(--spa-border)' }}
    >
      {children}
    </div>
  )
}

/** Trạng thái 1: skeleton đúng hình dạng bảng, không phải spinner giữa màn. */
export function SpaTableSkeleton({ cols, rows = 6 }: { cols: number; rows?: number }) {
  return (
    <SpaTableFrame>
      <div className="p-3">
        <div className="mb-3 flex gap-3">
          {Array.from({ length: cols }).map((_, i) => (
            <Skeleton key={i} className="h-4 flex-1" />
          ))}
        </div>
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex gap-3 py-2">
            {Array.from({ length: cols }).map((_, i) => (
              <Skeleton key={i} className="h-5 flex-1" />
            ))}
          </div>
        ))}
      </div>
    </SpaTableFrame>
  )
}

/** Trạng thái 4: lỗi — nói cái gì hỏng và cho nút thử lại. */
export function SpaErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const t = useT()
  const msg = error instanceof Error ? error.message : String(error ?? '')
  return (
    <SpaCard>
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0" style={{ color: 'var(--spa-danger)' }} aria-hidden />
        <div className="flex-1">
          <p className="font-medium" style={{ color: 'var(--spa-fg)' }}>
            {t('state.errorTitle')}
          </p>
          <p className="mt-1 text-sm" style={{ color: 'var(--spa-fg-muted)' }}>
            {msg}
          </p>
          <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
            <RefreshCw className="size-4" aria-hidden /> {t('common.retry')}
          </Button>
        </div>
      </div>
    </SpaCard>
  )
}

/** Trạng thái 2: rỗng lần đầu — nói rõ chưa có gì, vì sao, kèm một nút để bắt đầu. */
export function SpaEmptyState({
  title,
  desc,
  action,
}: {
  title: string
  desc: string
  action?: ReactNode
}) {
  return (
    <SpaCard className="text-center">
      <Inbox className="mx-auto size-7" style={{ color: 'var(--spa-fg-muted)' }} aria-hidden />
      <p className="mt-3 font-medium" style={{ color: 'var(--spa-fg)' }}>
        {title}
      </p>
      <p className="mx-auto mt-1 max-w-md text-sm" style={{ color: 'var(--spa-fg-muted)' }}>
        {desc}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </SpaCard>
  )
}

/** Trạng thái 3: rỗng do bộ lọc — nói rõ bộ lọc nào đang chặn, kèm nút xoá lọc. */
export function SpaFilteredEmptyState({ filters, onClear }: { filters: string; onClear: () => void }) {
  const t = useT()
  return (
    <SpaCard className="text-center">
      <SearchX className="mx-auto size-7" style={{ color: 'var(--spa-fg-muted)' }} aria-hidden />
      <p className="mt-3 font-medium" style={{ color: 'var(--spa-fg)' }}>
        {t('state.emptyFilteredTitle')}
      </p>
      <p className="mt-1 text-sm" style={{ color: 'var(--spa-fg-muted)' }}>
        {t('state.emptyFilteredDesc', { filters })}
      </p>
      <Button variant="outline" size="sm" className="mt-4" onClick={onClear}>
        {t('common.clearFilters')}
      </Button>
    </SpaCard>
  )
}

/**
 * Cột mà mọi dòng cùng một giá trị thì không nói thêm điều gì — ẩn đi cho bảng gọn,
 * nhưng phải ghi lại ở chân bảng là đã ẩn cột nào và giá trị chung là gì.
 */
export interface SpaUniformColumn {
  label: string
  value: string
}

export function uniformColumns<T>(
  rows: T[],
  cols: { key: string; label: string; show: (r: T) => string }[],
): { hidden: Record<string, SpaUniformColumn>; notes: SpaUniformColumn[] } {
  const hidden: Record<string, SpaUniformColumn> = {}
  const notes: SpaUniformColumn[] = []
  if (rows.length < 2) return { hidden, notes }
  for (const c of cols) {
    const first = c.show(rows[0]!)
    if (rows.every((r) => c.show(r) === first)) {
      const entry = { label: c.label, value: first }
      hidden[c.key] = entry
      notes.push(entry)
    }
  }
  return { hidden, notes }
}

export function SpaHiddenColumnsNote({ notes }: { notes: SpaUniformColumn[] }) {
  const t = useT()
  if (!notes.length) return null
  const text =
    notes.length === 1
      ? t('cols.hiddenOne', { col: notes[0]!.label, value: notes[0]!.value })
      : t('cols.hidden', { cols: notes.map((n) => `${n.label} (${n.value})`).join(', ') })
  return (
    <p className="px-3 py-2 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
      {text}
    </p>
  )
}

/** Ô nhập của module: dùng token màu spa thay vì màu mặc định của AIOS. */
export const spaFieldStyle = {
  background: 'var(--spa-surface-2)',
  borderColor: 'var(--spa-border)',
  color: 'var(--spa-fg)',
  borderRadius: 9,
} as const
