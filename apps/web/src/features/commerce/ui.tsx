// [BW] Mảnh giao diện dùng chung của màn Bán hàng: kênh, trạng thái, tiền, thẻ số liệu.
import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { COM_CHANNEL_META, type ComChannelId, type ComOrderStatus } from '@aios/shared'
import { cn } from '@/lib/utils'
import { getLocale } from '@/lib/i18n'

export const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')}đ`

/** Tiền gọn: 12,4 tr · 1,2 tỷ. */
export function vndShort(n: number): string {
  const en = getLocale() === 'en'
  if (Math.abs(n) >= 1e9) return `${(n / 1e9).toLocaleString(en ? 'en-US' : 'vi-VN', { maximumFractionDigits: 2 })} ${en ? 'B' : 'tỷ'}`
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toLocaleString(en ? 'en-US' : 'vi-VN', { maximumFractionDigits: 1 })} ${en ? 'M' : 'tr'}`
  if (Math.abs(n) >= 1e3) return `${Math.round(n / 1e3).toLocaleString('vi-VN')}k`
  return String(Math.round(n))
}

export function timeAgo(iso: string): string {
  const en = getLocale() === 'en'
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000)
  if (s < 60) return en ? 'just now' : 'vừa xong'
  if (s < 3600) return en ? `${Math.floor(s / 60)}m ago` : `${Math.floor(s / 60)} phút trước`
  if (s < 86400) return en ? `${Math.floor(s / 3600)}h ago` : `${Math.floor(s / 3600)} giờ trước`
  if (s < 7 * 86400) return en ? `${Math.floor(s / 86400)}d ago` : `${Math.floor(s / 86400)} ngày trước`
  return new Date(iso).toLocaleDateString(en ? 'en-US' : 'vi-VN', { day: '2-digit', month: '2-digit' })
}

/** Màu biểu đồ theo kênh (theo bảng màu Bluewind, không dùng màu sàn). */
export const CH_COLOR: Record<ComChannelId, string> = { tiktokshop: 'var(--chart-1)', shopee: 'var(--chart-2)', lazada: 'var(--chart-5)', website: 'var(--chart-3)', facebook: '#8FA3B8', pos: 'var(--chart-4)' }

export const CHANNEL_SHORT: Record<ComChannelId, string> = { tiktokshop: 'TikTok', shopee: 'Shopee', lazada: 'Lazada', website: 'Website', facebook: 'Facebook', pos: 'Cửa hàng' }

/** Ô chữ viết tắt màu thương hiệu của sàn (không dùng logo sàn). */
export function ChannelMark({ id, size = 'sm' }: { id: ComChannelId; size?: 'sm' | 'lg' }) {
  const m = COM_CHANNEL_META[id]
  const label = { tiktokshop: 'TT', shopee: 'S', lazada: 'Lz', website: 'W', facebook: 'f', pos: 'CH' }[id]
  return (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 items-center justify-center font-bold text-white', size === 'lg' ? 'size-10 rounded-[11px] text-[14px]' : 'size-5 rounded-[6px] text-[9.5px]')}
      style={{ background: m.color }}
    >
      {label}
    </span>
  )
}

export function ChannelBadge({ id }: { id: ComChannelId }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] whitespace-nowrap">
      <ChannelMark id={id} />
      {CHANNEL_SHORT[id]}
    </span>
  )
}

const STATUS_STYLE: Record<ComOrderStatus, string> = {
  'cho-xac-nhan': 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-900',
  'cho-lay-hang': 'bg-tint text-tint-foreground ring-tint-border',
  'dang-giao': 'bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:ring-sky-900',
  'da-giao': 'bg-ok text-ok-foreground ring-emerald-200 dark:ring-emerald-900',
  'hoan-tra': 'bg-fuchsia-100 text-fuchsia-800 ring-fuchsia-300 dark:bg-fuchsia-950/60 dark:text-fuchsia-300 dark:ring-fuchsia-900',
  huy: 'bg-muted text-muted-foreground ring-border',
}
export const STATUS_LABEL: Record<ComOrderStatus, { vi: string; en: string }> = {
  'cho-xac-nhan': { vi: 'Chờ xác nhận', en: 'To confirm' },
  'cho-lay-hang': { vi: 'Chờ lấy hàng', en: 'To ship' },
  'dang-giao': { vi: 'Đang giao', en: 'In transit' },
  'da-giao': { vi: 'Đã giao', en: 'Delivered' },
  'hoan-tra': { vi: 'Hoàn / trả', en: 'Returned' },
  huy: { vi: 'Đã huỷ', en: 'Cancelled' },
}
export const statusText = (s: ComOrderStatus) => STATUS_LABEL[s][getLocale()]

export function StatusPill({ status }: { status: ComOrderStatus }) {
  return <span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-[11.5px] font-medium whitespace-nowrap ring-1 ring-inset', STATUS_STYLE[status])}>{statusText(status)}</span>
}

/** Ô màu giày (Be / Hồng). */
export function ColorDot({ color, className }: { color: string; className?: string }) {
  const hex = /h[oồ]ng/i.test(color) ? '#E7BEC5' : /be/i.test(color) ? '#E6D9CF' : /đen|den/i.test(color) ? '#2A1A1D' : '#D4B7AD'
  return <span aria-hidden className={cn('inline-block size-3 shrink-0 rounded-full ring-1 ring-black/10', className)} style={{ background: hex }} />
}

export function Kpi({ icon: Icon, label, value, hint, tone, delta }: { icon: LucideIcon; label: string; value: ReactNode; hint?: ReactNode; tone?: 'warn' | 'ok' | 'brand'; delta?: number | null }) {
  return (
    <div className={cn('relative overflow-hidden rounded-[16px] border bg-card p-4 shadow-xs', tone === 'brand' && 'border-transparent bg-gradient-to-br from-violet-800 via-violet-700 to-violet-500 text-white shadow-lg dark:from-violet-900 dark:via-violet-800 dark:to-violet-600')}>
      <div className="flex items-start justify-between gap-2">
        <span className={cn('text-[12.5px] font-medium', tone === 'brand' ? 'text-white/80' : 'text-muted-foreground')}>{label}</span>
        <span className={cn('flex size-8 items-center justify-center rounded-[10px]', tone === 'brand' ? 'bg-white/15 text-white' : tone === 'warn' ? 'bg-warn text-warn-foreground' : tone === 'ok' ? 'bg-ok text-ok-foreground' : 'bg-tint text-tint-foreground')}>
          <Icon className="size-4" />
        </span>
      </div>
      <div className="mt-2 font-display text-[28px] leading-none font-semibold tracking-[-0.01em] tabular-nums">{value}</div>
      <div className={cn('mt-2 flex items-center gap-2 text-[12px]', tone === 'brand' ? 'text-white/80' : 'text-muted-foreground')}>
        {delta !== undefined && delta !== null && Number.isFinite(delta) && (
          <span className={cn('rounded-full px-1.5 py-px font-semibold', tone === 'brand' ? 'bg-white/15 text-white' : delta >= 0 ? 'bg-ok text-ok-foreground' : 'bg-warn text-warn-foreground')}>
            {delta >= 0 ? '▲' : '▼'} {Math.abs(Math.round(delta))}%
          </span>
        )}
        {hint}
      </div>
    </div>
  )
}

export function Panel({ title, actions, children, className, description }: { title: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; description?: ReactNode }) {
  return (
    <section className={cn('flex min-w-0 flex-col rounded-[16px] border bg-card shadow-xs', className)}>
      <header className="flex flex-wrap items-center gap-2 px-4 pt-3.5 pb-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-[14px] font-semibold">{title}</h3>
          {description && <p className="mt-0.5 text-[12px] text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </header>
      <div className="min-w-0 flex-1 px-4 pb-4">{children}</div>
    </section>
  )
}
