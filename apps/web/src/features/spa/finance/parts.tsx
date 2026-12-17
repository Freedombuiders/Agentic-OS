import { shiftDay, todayVn } from '../appointment/util'
import { MiniBars } from '@/components/metric-tile'
// Lenxy SMP — mảnh dựng chung cho các màn kho / thu chi / báo cáo / tổng quan.
// Đặt ở đây vì bốn màn đó đều thuộc lát cắt này; màn kho import sang qua '../finance/parts'.
// Dùng token màu của .spa-theme (apps/web/src/features/spa/theme.css) nên không lệ thuộc
// theme sáng/tối của phần còn lại AIOS.
import type { ReactNode } from 'react'
import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getLocale, intlLocale } from '@/lib/i18n'
import { useTheme } from '@/lib/theme'
import { spaFinanceI18n } from '@/i18n/spa-finance'
import { cn } from '@/lib/utils'

// ---------- định dạng ----------

const nf = (d = 0) => new Intl.NumberFormat(intlLocale(getLocale()), { maximumFractionDigits: d, minimumFractionDigits: 0 })

/** 1.234.567đ — dấu chấm ngăn nghìn theo quy ước ở docs/06-ui-screens.md. */
export const vnd = (v: number | null | undefined): string => (v === null || v === undefined ? '—' : `${new Intl.NumberFormat('vi-VN').format(Math.round(v))}đ`)

/** Rút gọn cho nhãn biểu đồ: 35k · 1,2tr · 3,4 tỷ. */
export function vndShort(v: number | null | undefined): string {
  if (v === null || v === undefined) return '—'
  const a = Math.abs(v)
  const s = v < 0 ? '-' : ''
  if (a >= 1e9) return `${s}${nf(1).format(a / 1e9)} tỷ`
  if (a >= 1e6) return `${s}${nf(1).format(a / 1e6)}tr`
  if (a >= 1e3) return `${s}${nf(0).format(a / 1e3)}k`
  return `${s}${nf(0).format(a)}`
}

/** Số lượng tồn: giữ 2 chữ số thập phân như báo cáo cũ (−8,00 Chai). */
export const qtyFmt = (v: number, d = 2): string =>
  new Intl.NumberFormat(intlLocale(getLocale()), { maximumFractionDigits: d, minimumFractionDigits: Number.isInteger(v) ? 0 : d }).format(v)

export const dmy = (iso: string | null | undefined): string => {
  if (!iso) return '—'
  const [y, m, d] = iso.slice(0, 10).split('-')
  return y && m && d ? `${d}/${m}/${y}` : iso
}

export const monthShort = (ym: string): string => `T${Number(ym.slice(5, 7))}/${ym.slice(2, 4)}`

export const todayIso = (): string => new Date().toISOString().slice(0, 10)
export const monthStart = (): string => todayVn().slice(0, 8) + '01'

// ---------- khối giao diện ----------

export function SpaPanel({ title, desc, action, children, className = '', dense = false }: { title?: ReactNode; desc?: ReactNode; action?: ReactNode; children?: ReactNode; className?: string; dense?: boolean }) {
  return (
    <section data-spa-panel
      className={`rounded-[var(--spa-radius)] border ${dense ? 'p-3' : 'p-4'} ${className}`}
      style={{ background: 'var(--spa-surface)', borderColor: 'var(--spa-border)' }}
    >
      {(title || action) && (
        <header className={`${dense ? 'mb-2' : 'mb-3'} flex flex-wrap items-start justify-between gap-2`}>
          <div>
            {title ? <h2 className="text-sm font-semibold" style={{ color: 'var(--spa-fg)' }}>{title}</h2> : null}
            {desc ? <p className="mt-0.5 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{desc}</p> : null}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

type Tone = 'normal' | 'gold' | 'ok' | 'warn' | 'danger' | 'muted'
const toneColor: Record<Tone, string> = {
  normal: 'var(--spa-fg)',
  gold: 'var(--spa-gold)',
  ok: 'var(--spa-ok)',
  warn: 'var(--spa-warn)',
  danger: 'var(--spa-danger)',
  muted: 'var(--spa-fg-muted)',
}

/** Ô chỉ số. `value` là chuỗi đã định dạng; khi chưa tính được thì truyền chuỗi lý do vào `hint`. */
export function SpaStat({ label, value, points, hint, tone = 'normal', icon, big = false, dense = false, title }: { label: ReactNode; value: ReactNode; points?: { label: string; value: number }[]; hint?: ReactNode; tone?: Tone; icon?: ReactNode; big?: boolean; dense?: boolean; title?: string }) {
  return (
    <div data-metric data-spa-stat={tone} title={title} className={`min-w-0 rounded-[var(--spa-radius)] border ${dense ? 'px-3 py-2.5' : 'p-4'}`}>
      <div className="flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--spa-fg-label)' }}>
        {icon && <span className="spa-stat-icon grid size-7 shrink-0 place-items-center rounded-lg bg-current/10">{icon}</span>}
        <span>{label}</span>
      </div>
      <p className={`spa-num mt-1 font-semibold ${big ? 'text-2xl' : 'text-lg'}`} style={{ color: toneColor[tone] }}>
        {value}
      </p>
      {points && typeof label === 'string' && <div className="flex justify-end text-[var(--spa-gold)]"><MiniBars points={points} label={label} /></div>}
      {hint ? <p className={`mt-1 text-xs leading-snug ${dense ? 'truncate' : ''}`} style={{ color: 'var(--spa-fg-muted)' }}>{hint}</p> : null}
    </div>
  )
}

/** Skeleton đúng hình dạng bảng, không dùng spinner giữa màn (docs/06-ui-screens.md mục 5). */
export function SpaTableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-live="polite">
      <span className="sr-only">{spaFinanceI18n.t('common.loading')}</span>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((_, c) => (
            <div key={c} className="h-6 animate-pulse rounded" style={{ background: 'var(--spa-surface-2)' }} />
          ))}
        </div>
      ))}
    </div>
  )
}

export function SpaErrorBlock({ title, message, onRetry }: { title: string; message?: string; onRetry?: () => void }) {
  return (
    <div className="rounded-[var(--spa-radius)] border p-6 text-center" style={{ borderColor: 'var(--spa-danger)', background: 'color-mix(in oklab, var(--spa-danger) 8%, transparent)' }}>
      <AlertTriangle className="mx-auto mb-2 size-5" style={{ color: 'var(--spa-danger)' }} aria-hidden />
      <p className="text-sm font-medium" style={{ color: 'var(--spa-fg)' }}>{title}</p>
      {message ? <p className="mt-1 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{message}</p> : null}
      {onRetry ? (
        <Button type="button" variant="outline" size="sm" className="mt-3 border-[var(--spa-border)] bg-transparent text-[var(--spa-fg)] hover:bg-[var(--spa-surface-2)]" onClick={onRetry}>
          <RefreshCw className="size-3.5" aria-hidden /> {spaFinanceI18n.t('common.retry')}
        </Button>
      ) : null}
    </div>
  )
}

export function SpaEmptyBlock({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="rounded-[var(--spa-radius)] border border-dashed p-8 text-center" style={{ borderColor: 'var(--spa-border)' }}>
      <Inbox className="mx-auto mb-2 size-5" style={{ color: 'var(--spa-fg-muted)' }} aria-hidden />
      <p className="text-sm font-medium" style={{ color: 'var(--spa-fg)' }}>{title}</p>
      {body ? <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed" style={{ color: 'var(--spa-fg-muted)' }}>{body}</p> : null}
      {action ? <div className="mt-3 flex justify-center">{action}</div> : null}
    </div>
  )
}

/** Nút hành động theo tông của module, dùng thay cho variant mặc định của shadcn trên nền tối. */
export function SpaButton({ children, onClick, tone = 'gold', disabled, type = 'button', title }: { children: ReactNode; onClick?: () => void; tone?: 'gold' | 'ghost'; disabled?: boolean; type?: 'button' | 'submit'; title?: string }) {
  const gold = tone === 'gold'
  return (
    <Button
      type={type}
      size="sm"
      variant="outline"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={
        gold
          ? // dark:* lặp lại vì biến thể outline có dark:bg-input/30 đè nền ở chế độ tối.
            'border-transparent bg-[var(--spa-gold-fill)] font-semibold text-[var(--spa-on-gold)] hover:bg-[var(--spa-gold-fill-hover)] hover:text-[var(--spa-on-gold)] dark:border-transparent dark:bg-[var(--spa-gold-fill)] dark:hover:bg-[var(--spa-gold-fill-hover)]'
          : 'border-[var(--spa-border)] bg-transparent text-[var(--spa-fg-body)] hover:bg-[var(--spa-surface-2)] hover:text-[var(--spa-fg)] dark:border-[var(--spa-border)] dark:bg-transparent dark:hover:bg-[var(--spa-surface-2)]'
      }
    >
      {children}
    </Button>
  )
}

/** Ô nhập theo tông tối của module. */
export const spaFieldClass =
  'h-8 w-full rounded-md border px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[var(--spa-gold)]/50 border-[var(--spa-border)] bg-[var(--spa-surface-2)] text-[var(--spa-fg-body)]'

/** Chọn kỳ: hai ô ngày + vài mốc nhanh. */
export function SpaRange({ from, to, onChange }: { from: string; to: string; onChange: (from: string, to: string) => void }) {
  const t = spaFinanceI18n.useT()
  const today = todayVn()
  const first = today.slice(0, 8) + '01'
  const prev = shiftDay(first, -1)
  const vi = getLocale() === 'vi'
  const presets = [
    [vi ? 'Hôm nay' : 'Today', today, today],
    [vi ? '7 ngày' : '7 days', shiftDay(today, -6), today],
    [t('common.last30'), shiftDay(today, -29), today],
    [vi ? '90 ngày' : '90 days', shiftDay(today, -89), today],
    [t('common.thisMonth'), first, today],
    [t('common.lastMonth'), prev.slice(0, 8) + '01', prev],
    [t('common.thisYear'), today.slice(0, 4) + '-01-01', today],
  ] as const
  const current = presets.findIndex(([, start, end]) => from === start && to === end)
  return (
    <div className="spa-period flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-1 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
        {t('common.from')}
        <input type="date" className={cn(spaFieldClass, 'w-36')} value={from} max={to} onChange={(e) => onChange(e.target.value, to)} />
      </label>
      <label className="flex items-center gap-1 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
        {t('common.to')}
        <input type="date" className={cn(spaFieldClass, 'w-36')} value={to} min={from} onChange={(e) => onChange(from, e.target.value)} />
      </label>
      <div role="group" aria-label={vi ? 'Thời gian' : 'Period'} className="flex flex-wrap gap-1.5">
        {presets.map(([label, start, end], index) => (
          <button key={label} type="button" aria-pressed={current === index}
            className="spa-preset" onClick={() => onChange(start, end)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

/**
 * Màu cho recharts (SVG không đọc được biến CSS qua thuộc tính fill/stroke nên chọn
 * bảng màu theo chế độ Sáng/Tối của AIOS — đồng bộ bảng màu Lenxy).
 */
export const SPA_CHART_PALETTE = {
  dark: {
    gross: '#67C8B0',
    paid: '#F4C98A',
    grid: '#334B46',
    axis: '#ABC2B9',
    tooltipBg: '#172E2A',
    tooltipFg: '#E7F2EE',
    cursor: 'rgba(255,255,255,0.05)',
  },
  light: {
    gross: '#217365',
    paid: '#A46424',
    grid: '#DDE8E3',
    axis: '#516A62',
    tooltipBg: '#FFFFFF',
    tooltipFg: '#173D35',
    cursor: 'rgba(24,24,27,0.05)',
  },
} as const

/** Bảng màu biểu đồ theo chế độ hiện tại ở header AIOS. */
export function useSpaChartColors() {
  return SPA_CHART_PALETTE[useTheme().mode]
}
