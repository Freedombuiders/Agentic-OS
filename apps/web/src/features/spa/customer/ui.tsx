// Khối giao diện dùng chung cho hai màn khách hàng của Lenxy SMP.
// Màu lấy từ token --spa-* (theme.css), không dùng token tím của AIOS.
import type {
  ButtonHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react'
import { AlertTriangle, CalendarClock, CheckCircle2, Wallet } from 'lucide-react'
import type { SpaCustomerTodo } from '@aios/shared'
import { cn } from '@/lib/utils'
import { getLocale } from '@/lib/i18n'
import { spaCustomerI18n } from '@/i18n/spa-customer'

// ---------- định dạng ----------

/** 1234567 → "1.234.567đ" (VI) / "1,234,567₫" (EN). Tiền luôn là số nguyên VND. */
export function spaMoney(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—'
  const n = Math.round(v)
  return getLocale() === 'vi' ? `${n.toLocaleString('vi-VN')}đ` : `${n.toLocaleString('en-US')} ₫`
}

/** Rút gọn cho con số chủ đạo: 12.500.000đ → "12,5 triệu". */
export function spaMoneyShort(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—'
  const n = Math.round(v)
  const vi = getLocale() === 'vi'
  if (Math.abs(n) >= 1_000_000_000) return `${(n / 1_000_000_000).toLocaleString(vi ? 'vi-VN' : 'en-US', { maximumFractionDigits: 1 })}${vi ? ' tỷ' : 'B ₫'}`
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toLocaleString(vi ? 'vi-VN' : 'en-US', { maximumFractionDigits: 1 })}${vi ? ' triệu' : 'M ₫'}`
  return spaMoney(n)
}

/** ISO → dd/MM/yyyy. */
export function spaDate(v: string | null | undefined): string {
  if (!v) return '—'
  const d = new Date(v.length <= 10 ? `${v}T00:00:00` : v)
  if (Number.isNaN(d.getTime())) return v
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** ISO → dd/MM/yyyy HH:mm. */
export function spaDateTime(v: string | null | undefined): string {
  if (!v) return '—'
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return v
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export function spaDaysSince(v: string | null | undefined): number | null {
  if (!v) return null
  const t = Date.parse(v.length <= 10 ? `${v}T00:00:00` : v)
  if (Number.isNaN(t)) return null
  return Math.max(0, Math.floor((Date.now() - t) / 86_400_000))
}

// ---------- khối nền ----------

export function SpaCard({ className, children, ...rest }: { className?: string; children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-spa-panel
      {...rest}
      className={cn('rounded-[12px] border p-4', className)}
      style={{ background: 'var(--spa-surface)', borderColor: 'var(--spa-border)', ...rest.style }}
    >
      {children}
    </div>
  )
}

export function SpaLabel({ children }: { children: ReactNode }) {
  return <span className="text-[11px] tracking-wide uppercase" style={{ color: 'var(--spa-fg-label)' }}>{children}</span>
}

/** Ô số nhỏ. `tone` chỉ đổi màu chữ số, không đổi nền — vàng kim để dành cho con số chủ đạo. */
export function SpaStat({ label, value, hint, tone }: { label: ReactNode; value: ReactNode; hint?: ReactNode; tone?: 'gold' | 'warn' | 'ok' | 'plain' }) {
  const color =
    tone === 'gold' ? 'var(--spa-gold)' : tone === 'warn' ? 'var(--spa-warn)' : tone === 'ok' ? 'var(--spa-ok)' : 'var(--spa-fg)'
  return (
    <SpaCard data-spa-stat={tone ?? 'plain'} className="min-w-0">
      <SpaLabel>{label}</SpaLabel>
      <p className="spa-num mt-1 text-[22px] leading-tight font-semibold" style={{ color }}>{value}</p>
      {hint ? <p className="mt-1 text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{hint}</p> : null}
    </SpaCard>
  )
}

// ---------- việc cần làm ----------

/**
 * Cột đầu của bảng khách hàng. Phân biệt bằng CHỮ + HÌNH, màu chỉ là lớp nhấn thêm —
 * người mù màu vẫn đọc được (yêu cầu ở 06-ui-screens.md).
 */
export function SpaTodoCell({ todo, hint }: { todo: SpaCustomerTodo; hint?: string }) {
  const t = spaCustomerI18n.useT()
  const map = {
    thu_no: { Icon: Wallet, color: 'var(--spa-warn)', label: t('todo.thu_no') },
    moi_quay_lai: { Icon: CalendarClock, color: 'var(--spa-gold)', label: t('todo.moi_quay_lai') },
    chua_toi_han: { Icon: CheckCircle2, color: 'var(--spa-fg-muted)', label: t('todo.chua_toi_han') },
  } as const
  const { Icon, color, label } = map[todo]
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-[2px] size-4 shrink-0" aria-hidden style={{ color }} />
      <div className="min-w-0">
        <div className="text-[13px] leading-tight font-medium" style={{ color }}>{label}</div>
        {hint ? <div className="truncate text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{hint}</div> : null}
      </div>
    </div>
  )
}

// ---------- bốn trạng thái bắt buộc của mọi danh sách ----------

/** 1. Đang tải — skeleton đúng hình dạng bảng, không phải spinner giữa màn. */
export function SpaTableSkeleton({ rows = 6, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label={spaCustomerI18n.t('state.loading')}>
      <div className="space-y-px">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex items-center gap-4 px-3 py-3" style={{ background: r % 2 ? 'transparent' : 'var(--spa-surface-2)' }}>
            {Array.from({ length: cols }).map((__, cIdx) => (
              <div
                key={cIdx}
                className="h-3 animate-pulse rounded"
                style={{ background: 'var(--spa-border)', width: cIdx === 1 ? '22%' : cIdx === 0 ? '14%' : '12%' }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/** 2 & 3. Rỗng lần đầu / rỗng do lọc — luôn nói rõ vì sao và cho một nút để đi tiếp. */
export function SpaEmpty({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-[12px] border border-dashed p-10 text-center" style={{ borderColor: 'var(--spa-border)' }}>
      <p className="text-[15px] font-semibold" style={{ color: 'var(--spa-fg)' }}>{title}</p>
      {body ? <p className="mx-auto mt-2 max-w-md text-[13px]" style={{ color: 'var(--spa-fg-muted)' }}>{body}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  )
}

/** 4. Lỗi — nói cái gì hỏng, làm gì tiếp, kèm nút thử lại. */
export function SpaErrorBox({ title, message, onRetry, retryLabel }: { title: string; message?: string; onRetry?: () => void; retryLabel: string }) {
  return (
    <div className="rounded-[12px] border p-6" style={{ borderColor: 'var(--spa-danger)', background: 'color-mix(in srgb, var(--spa-danger) 8%, transparent)' }}>
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-[2px] size-5 shrink-0" style={{ color: 'var(--spa-danger)' }} aria-hidden />
        <div className="min-w-0">
          <p className="text-[14px] font-semibold" style={{ color: 'var(--spa-fg)' }}>{title}</p>
          {message ? <p className="mt-1 text-[13px] break-words" style={{ color: 'var(--spa-fg-body)' }}>{message}</p> : null}
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 rounded-[9px] border px-3 py-1.5 text-[13px]"
              style={{ borderColor: 'var(--spa-border)', color: 'var(--spa-fg)' }}
            >
              {retryLabel}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

/** Nút chính (vàng kim) và nút phụ (viền). Vàng kim chỉ dùng cho hành động chính của màn. */
export function SpaButton({
  variant = 'primary',
  className,
  ...rest
}: { variant?: 'primary' | 'outline' | 'ghost' } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const style =
    variant === 'primary'
      ? { background: 'var(--spa-gold-fill)', color: 'var(--spa-on-gold)', borderColor: 'var(--spa-gold-fill)' }
      : { background: 'transparent', color: 'var(--spa-fg)', borderColor: variant === 'ghost' ? 'transparent' : 'var(--spa-border)' }
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        'inline-flex h-9 items-center justify-center gap-1.5 rounded-[9px] border px-3 text-[13px] font-medium',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      style={{ ...style, ...rest.style }}
    />
  )
}

/** Ô nhập theo token spa; `invalid` tô viền đỏ và nối với thông báo lỗi qua aria-describedby. */
export function SpaInput({ invalid, className, ...rest }: { invalid?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...rest}
      aria-invalid={invalid || undefined}
      className={cn('h-9 w-full rounded-[9px] border px-2.5 text-[13px] outline-none placeholder:opacity-60', className)}
      style={{
        background: 'var(--spa-surface-2)',
        borderColor: invalid ? 'var(--spa-danger)' : 'var(--spa-border)',
        color: 'var(--spa-fg)',
        ...rest.style,
      }}
    />
  )
}

export function SpaSelect({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...rest}
      className={cn('h-9 w-full rounded-[9px] border px-2 text-[13px] outline-none', className)}
      style={{ background: 'var(--spa-surface-2)', borderColor: 'var(--spa-border)', color: 'var(--spa-fg)', ...rest.style }}
    >
      {children}
    </select>
  )
}

export function SpaTextarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...rest}
      className={cn('w-full rounded-[9px] border px-2.5 py-2 text-[13px] outline-none', className)}
      style={{ background: 'var(--spa-surface-2)', borderColor: 'var(--spa-border)', color: 'var(--spa-fg)', ...rest.style }}
    />
  )
}

/** Pill trạng thái nhỏ. */
export function SpaPill({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'gold' | 'warn' | 'ok' | 'danger' }) {
  const color =
    tone === 'gold' ? 'var(--spa-gold)' : tone === 'warn' ? 'var(--spa-warn)' : tone === 'ok' ? 'var(--spa-ok)' : tone === 'danger' ? 'var(--spa-danger)' : 'var(--spa-fg-muted)'
  return (
    <span
      className="inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] whitespace-nowrap"
      style={{ borderColor: 'var(--spa-border)', color }}
    >
      {children}
    </span>
  )
}

/** Thanh tiến độ buổi — một trong bốn chỗ được dùng vàng kim. */
export function SpaProgress({ used, total }: { used: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'var(--spa-border)' }}>
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--spa-gold)' }} />
    </div>
  )
}
