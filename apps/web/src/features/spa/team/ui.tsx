// Mảnh dùng chung của hai màn Đội ngũ và Nhóm quyền: trạng thái tải / rỗng / lỗi và ô bật-tắt.
// Bật/tắt luôn phân biệt bằng CHỮ + HÌNH, không chỉ bằng màu (người mù màu vẫn đọc được).
import type { ReactNode } from 'react'
import { AlertTriangle, Check, Inbox, RotateCw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { TableCell, TableRow } from '@/components/ui/table'
import { spaTeamI18n } from '@/i18n/spa-team'

export const card = 'rounded-[var(--spa-radius)] border p-4'
export const cardStyle = { background: 'var(--spa-surface)', borderColor: 'var(--spa-border)' } as const
export const muted = { color: 'var(--spa-fg-muted)' } as const
export const label = { color: 'var(--spa-fg-label)' } as const

/** Khung skeleton đúng hình dạng bảng, không phải vòng xoay giữa màn. */
export function TableSkeleton({ rows = 6, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <TableRow key={r}>
          {Array.from({ length: cols }).map((_, c) => (
            <TableCell key={c}>
              <Skeleton className="h-4" style={{ width: c === 0 ? '12rem' : '6rem' }} />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  )
}

export function BlockSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} className="h-5 w-full" />
      ))}
    </div>
  )
}

/** Trạng thái lỗi: nói hỏng cái gì và cho nút thử lại. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const t = spaTeamI18n.useT()
  const msg = error instanceof Error ? error.message : String(error ?? '')
  return (
    <div className={card} style={{ ...cardStyle, borderColor: 'var(--spa-danger)' }}>
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0" style={{ color: 'var(--spa-danger)' }} />
        <div className="flex-1">
          <p className="font-semibold" style={{ color: 'var(--spa-fg)' }}>{t('error.title')}</p>
          <p className="mt-1 text-sm" style={muted}>{msg || t('error.hint')}</p>
          {onRetry ? (
            <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
              <RotateCw className="size-4" /> {t('common.retry')}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

/** Trạng thái rỗng: nói rõ chưa có gì, vì sao, và một nút để bắt đầu. */
export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className={`${card} text-center`} style={cardStyle}>
      <Inbox className="mx-auto size-6" style={muted} />
      <p className="mt-2 font-semibold" style={{ color: 'var(--spa-fg)' }}>{title}</p>
      <p className="mx-auto mt-1 max-w-prose text-sm" style={muted}>{body}</p>
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  )
}

/** Nhãn bật/tắt: chữ + hình, dùng cho mọi chỗ hiện trạng thái quyền. */
export function OnOff({ on, size = 'md' }: { on: boolean; size?: 'sm' | 'md' }) {
  const t = spaTeamI18n.useT()
  const Icon = on ? Check : X
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 ${size === 'sm' ? 'text-[11px]' : 'text-xs'}`}
      style={{
        borderColor: on ? 'var(--spa-ok)' : 'var(--spa-border)',
        color: on ? 'var(--spa-ok)' : 'var(--spa-fg-muted)',
        background: on ? 'color-mix(in srgb, var(--spa-ok) 12%, transparent)' : 'transparent',
      }}
    >
      <Icon className="size-3" aria-hidden />
      {on ? t('common.on') : t('common.off')}
    </span>
  )
}

export const money = (n: number | null | undefined): string =>
  n === null || n === undefined ? '—' : `${Math.round(n).toLocaleString('vi-VN')}đ`

export const dmy = (iso: string | null | undefined): string => {
  if (!iso) return '—'
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso)
  if (Number.isNaN(d.getTime())) return iso
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`
}
