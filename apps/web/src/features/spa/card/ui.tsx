// Khối dùng chung cho hai màn thẻ liệu trình: ô số chủ đạo, pill trạng thái, thanh buổi,
// và 4 trạng thái bắt buộc của mọi danh sách (đang tải / rỗng / rỗng do lọc / lỗi).
import type { ReactNode } from 'react'
import { AlertTriangle, Inbox, RotateCw } from 'lucide-react'
import type { SpaCardStatus } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { spaCardI18n } from '@/i18n/spa-card'

/** Khung thẻ theo brand Lenxy: viền 1px, bo 12px, không đổ bóng. */
export function SpaPanel({ title, desc, actions, children }: { title?: ReactNode; desc?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section
      className="rounded-xl border p-4"
      style={{ background: 'var(--spa-surface)', borderColor: 'var(--spa-border)' }}
    >
      {(title || actions) && (
        <header className="mb-3 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-sm font-semibold" style={{ color: 'var(--spa-fg)' }}>{title}</h2>}
            {desc && <p className="mt-0.5 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{desc}</p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  )
}

/** Ô số. `lead` = con số chủ đạo của màn, chỗ duy nhất được dùng vàng kim trong khối số. */
export function SpaStat({
  label,
  value,
  hint,
  tone = 'plain',
}: {
  label: ReactNode
  value: ReactNode
  hint?: ReactNode
  tone?: 'plain' | 'lead' | 'warn'
}) {
  const color = tone === 'lead' ? 'var(--spa-gold)' : tone === 'warn' ? 'var(--spa-warn)' : 'var(--spa-fg)'
  return (
    <div className="rounded-xl border p-4" style={{ background: 'var(--spa-surface)', borderColor: 'var(--spa-border)' }}>
      <p className="text-xs" style={{ color: 'var(--spa-fg-label)' }}>{label}</p>
      <p className="spa-num mt-1 text-2xl leading-tight font-semibold" style={{ color }}>{value}</p>
      {hint && <p className="mt-1 text-[11px] leading-snug" style={{ color: 'var(--spa-fg-muted)' }}>{hint}</p>}
    </div>
  )
}

const STATUS_TONE: Record<SpaCardStatus, string> = {
  active: 'var(--spa-ok)',
  done: 'var(--spa-fg-muted)',
  expired: 'var(--spa-warn)',
  revoked: 'var(--spa-danger)',
}

export function SpaCardStatusPill({ status }: { status: SpaCardStatus }) {
  const t = spaCardI18n.useT()
  const color = STATUS_TONE[status]
  return (
    <span
      className="inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium"
      style={{ color, borderColor: color, background: 'transparent' }}
    >
      {t(`status.${status}`)}
    </span>
  )
}

/** Thanh tiến độ buổi. Thẻ unlimited không có mẫu số nên hiện chữ, không vẽ thanh giả. */
export function SpaSessionBar({ used, total }: { used: number; total: number }) {
  const t = spaCardI18n.useT()
  if (total === 0) {
    return (
      <span className="spa-num text-xs" style={{ color: 'var(--spa-fg-body)' }}>
        {t('cell.unlimitedSessions')} · {used}
      </span>
    )
  }
  const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0
  return (
    <div className="min-w-28">
      <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'var(--spa-surface-2)' }}>
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--spa-gold)' }} />
      </div>
      <span className="spa-num mt-1 block text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
        {t('cell.usedOf', { used, total })}
      </span>
    </div>
  )
}

/** Skeleton đúng hình dạng bảng, không phải spinner giữa màn. */
export function SpaTableSkeleton({ rows = 6, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label={spaCardI18n.t('state.loading')}>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-3">
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton key={c} className="h-8" style={{ flex: c === 0 ? 2 : 1 }} />
          ))}
        </div>
      ))}
    </div>
  )
}

export function SpaEmpty({ title, body, action }: { title: ReactNode; body?: ReactNode; action?: ReactNode }) {
  return (
    <div
      className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-10 text-center"
      style={{ borderColor: 'var(--spa-border)' }}
    >
      <Inbox className="size-5" style={{ color: 'var(--spa-fg-muted)' }} aria-hidden />
      <p className="text-sm font-medium" style={{ color: 'var(--spa-fg)' }}>{title}</p>
      {body && <p className="max-w-md text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{body}</p>}
      {action}
    </div>
  )
}

export function SpaErrorState({ title, message, onRetry }: { title: ReactNode; message: string; onRetry?: () => void }) {
  const t = spaCardI18n.useT()
  return (
    <div
      className="flex flex-col items-center gap-2 rounded-xl border px-6 py-10 text-center"
      style={{ borderColor: 'var(--spa-danger)' }}
    >
      <AlertTriangle className="size-5" style={{ color: 'var(--spa-danger)' }} aria-hidden />
      <p className="text-sm font-medium" style={{ color: 'var(--spa-fg)' }}>{title}</p>
      <p className="max-w-md text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
        {t('state.errorBody', { message })}
      </p>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          <RotateCw className="size-3.5" aria-hidden /> {t('state.retry')}
        </Button>
      )}
    </div>
  )
}

/** Đầu bảng và ô bảng theo tông Lenxy. Dùng <table> thật để đọc màn hình đi đúng hàng cột. */
export function SpaTh({ children, className = '' }: { children?: ReactNode; className?: string }) {
  return (
    <th
      className={`px-3 py-2 text-left text-[11px] font-medium whitespace-nowrap ${className}`}
      style={{ color: 'var(--spa-fg-label)', background: 'var(--spa-surface-2)' }}
    >
      {children}
    </th>
  )
}
export function SpaTd({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <td className={`px-3 py-2 align-top text-xs ${className}`} style={{ color: 'var(--spa-fg-body)' }}>{children}</td>
}
