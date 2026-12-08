// Trạng thái lịch hẹn: mỗi trạng thái có CHỮ + HÌNH riêng, màu chỉ là lớp thứ ba.
// Người không phân biệt được màu vẫn đọc được lịch (06-ui-screens.md mục 5).
import { Ban, CheckCircle2, Clock, Globe, UserRound, XCircle } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { SpaApptKind, SpaApptStatus } from '@aios/shared'
import { spaApptI18n } from '@/i18n/spa-appointment'
import { cn } from '@/lib/utils'

interface StatusMeta {
  icon: LucideIcon
  /** Màu viền/chữ lấy từ token của .spa-theme. */
  color: string
  /** Vân nền để phân biệt thêm khi in đen trắng. */
  dashed?: boolean
}

export const SPA_APPT_STATUS_META: Record<SpaApptStatus, StatusMeta> = {
  chua_xac_nhan: { icon: Clock, color: 'var(--spa-fg-muted)', dashed: true },
  xac_nhan: { icon: CheckCircle2, color: 'var(--spa-gold)' },
  da_den: { icon: UserRound, color: 'var(--spa-ok)' },
  khong_den: { icon: XCircle, color: 'var(--spa-warn)', dashed: true },
  huy: { icon: Ban, color: 'var(--spa-danger)', dashed: true },
  dat_online: { icon: Globe, color: 'var(--spa-gold-deep)' },
}

export const SPA_APPT_STATUS_ORDER: SpaApptStatus[] = [
  'chua_xac_nhan', 'xac_nhan', 'da_den', 'khong_den', 'huy', 'dat_online',
]

export const SPA_APPT_KIND_ORDER: SpaApptKind[] = ['cham_soc', 'lieu_trinh', 'dieu_tri', 'mac_dinh']

export function SpaApptStatusBadge({ status, className, compact }: { status: SpaApptStatus; className?: string; compact?: boolean }) {
  const t = spaApptI18n.useT()
  const meta = SPA_APPT_STATUS_META[status]
  const Icon = meta.icon
  const label = t(`status.${status}`)
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] leading-none font-medium', className)}
      style={{ color: meta.color, borderColor: meta.color, borderStyle: meta.dashed ? 'dashed' : 'solid' }}
      title={label}
    >
      <Icon className="size-3 shrink-0" aria-hidden />
      {!compact && <span>{label}</span>}
      {compact && <span className="sr-only">{label}</span>}
    </span>
  )
}

/** Chú giải 6 trạng thái, đặt trên lưới để người mới đọc được ký hiệu. */
export function SpaApptLegend({ counts }: { counts?: Record<string, number> }) {
  const t = spaApptI18n.useT()
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      {SPA_APPT_STATUS_ORDER.map((s) => {
        const meta = SPA_APPT_STATUS_META[s]
        const Icon = meta.icon
        const n = counts?.[s]
        return (
          <span key={s} className="inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
            <Icon className="size-3" style={{ color: meta.color }} aria-hidden />
            {t(`status.${s}`)}
            {n ? <b className="spa-num font-semibold" style={{ color: 'var(--spa-fg-body)' }}>{n}</b> : null}
          </span>
        )
      })}
    </div>
  )
}
