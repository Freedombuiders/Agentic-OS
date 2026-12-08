// Lưới lịch theo ngày: cột là KTV, hàng là khung 30 phút (CSS grid tự dựng, không thư viện lịch).
// Khung giờ lấy open_min/close_min do server rút gọn quanh giờ làm thật của ngày đó.
import type { CSSProperties } from 'react'
import type { SpaAppointment, SpaAppointmentBoard } from '@aios/shared'
import { CalendarClock, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { spaApptI18n } from '@/i18n/spa-appointment'
import { SpaApptStatusBadge, SPA_APPT_STATUS_META } from './status'
import { ddmmyyyy, displayName, fromMinute, hhmm, minuteOfDay } from './util'

/** Chiều cao một khung 30 phút, px. */
const ROW_H = 46

function ApptCard({ appt, onOpen, style }: { appt: SpaAppointment; onOpen: (a: SpaAppointment) => void; style?: CSSProperties }) {
  const t = spaApptI18n.useT()
  const meta = SPA_APPT_STATUS_META[appt.status]
  const services = appt.services.map((s) => s.service_name).filter(Boolean).join(', ')
  return (
    <button
      type="button"
      onClick={() => onOpen(appt)}
      style={{
        ...style,
        background: 'var(--spa-surface-2)',
        borderColor: meta.color,
        borderStyle: meta.dashed ? 'dashed' : 'solid',
        borderLeftWidth: 3,
      }}
      className="absolute inset-x-1 overflow-hidden rounded-[9px] border p-1.5 text-left transition-colors hover:brightness-110 focus-visible:ring-2 focus-visible:outline-none"
      title={`${hhmm(appt.start_at)}–${hhmm(appt.end_at)} · ${displayName(appt, t('table.walkin'))}${services ? ` · ${services}` : ''}`}
    >
      <span className="flex items-center justify-between gap-1">
        <span className="spa-num text-[11px] font-semibold" style={{ color: 'var(--spa-fg)' }}>
          {hhmm(appt.start_at)}–{hhmm(appt.end_at)}
        </span>
        <SpaApptStatusBadge status={appt.status} compact />
      </span>
      <span className="mt-0.5 block truncate text-[12px] font-medium" style={{ color: 'var(--spa-fg)' }}>
        {displayName(appt, t('table.walkin'))}
      </span>
      {services && (
        <span className="block truncate text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
          {services}
        </span>
      )}
    </button>
  )
}

/** Dải riêng ở đầu màn: lịch khách tự đặt, chưa ai nhận. */
export function UnassignedLane({
  items,
  onOpen,
  onClaim,
}: {
  items: SpaAppointment[]
  onOpen: (a: SpaAppointment) => void
  onClaim: (a: SpaAppointment) => void
}) {
  const t = spaApptI18n.useT()
  return (
    <section
      className="rounded-[12px] border p-3"
      style={{ borderColor: 'var(--spa-gold-deep)', background: 'var(--spa-surface)' }}
      aria-label={t('online.title')}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[13px] font-semibold" style={{ color: 'var(--spa-fg)' }}>
            {t('online.title')} <span className="spa-num">({items.length})</span>
          </h2>
          <p className="text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('online.body')}</p>
        </div>
      </div>
      {items.length === 0 ? (
        <p className="mt-2 text-[12px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('online.empty')}</p>
      ) : (
        <ul className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {items.map((a) => (
            <li
              key={a.id}
              className="min-w-[210px] shrink-0 rounded-[9px] border p-2"
              style={{ borderColor: 'var(--spa-border)', background: 'var(--spa-surface-2)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="spa-num text-[11px] font-semibold" style={{ color: 'var(--spa-fg)' }}>
                  {hhmm(a.start_at)}–{hhmm(a.end_at)}
                </span>
                <SpaApptStatusBadge status={a.status} />
              </div>
              <button
                type="button"
                className="mt-1 block w-full truncate text-left text-[12px] font-medium underline-offset-2 hover:underline"
                style={{ color: 'var(--spa-fg)' }}
                onClick={() => onOpen(a)}
              >
                {displayName(a, t('table.walkin'))}
              </button>
              <p className="truncate text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
                {a.services.map((s) => s.service_name).filter(Boolean).join(', ') || '—'}
              </p>
              <Button size="sm" variant="outline" className="mt-2 h-7 w-full text-[11px]" onClick={() => onClaim(a)}>
                <UserPlus className="size-3" /> {t('online.assign')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function SpaApptBoardGrid({
  board,
  onOpen,
  onCreate,
}: {
  board: SpaAppointmentBoard
  onOpen: (a: SpaAppointment) => void
  /** Bấm vào ô trống: mở panel tạo lịch với sẵn KTV và giờ đó. */
  onCreate: (staffId: string, minute: number) => void
}) {
  const t = spaApptI18n.useT()
  const slot = board.slot_min || 30
  const rows = Math.max(1, Math.round((board.close_min - board.open_min) / slot))
  const height = rows * ROW_H

  if (board.columns.length === 0) {
    return (
      <div className="rounded-[12px] border border-dashed p-8 text-center" style={{ borderColor: 'var(--spa-border)' }}>
        <p className="text-sm font-medium" style={{ color: 'var(--spa-fg)' }}>{t('grid.noStaff')}</p>
        <p className="mt-1 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{t('grid.noStaffBody')}</p>
      </div>
    )
  }

  return (
    <div className="overflow-x-auto">
      <p className="mb-1 text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
        {t('grid.hours', { from: fromMinute(board.open_min), to: fromMinute(board.close_min) })} · {ddmmyyyy(board.date)}
      </p>
      <div
        className="grid min-w-max rounded-[12px] border"
        style={{
          borderColor: 'var(--spa-border)',
          background: 'var(--spa-surface)',
          gridTemplateColumns: `56px repeat(${board.columns.length}, minmax(168px, 1fr))`,
        }}
      >
        {/* hàng tiêu đề: tên KTV */}
        <div className="sticky left-0 z-10 border-b px-2 py-1.5 text-[11px]" style={{ borderColor: 'var(--spa-border)', background: 'var(--spa-surface-2)', color: 'var(--spa-fg-label)' }}>
          {t('grid.time')}
        </div>
        {board.columns.map((col) => (
          <div
            key={col.staff_id}
            className="border-b border-l px-2 py-1.5"
            style={{ borderColor: 'var(--spa-border)', background: 'var(--spa-surface-2)' }}
          >
            <p className="truncate text-[12px] font-semibold" style={{ color: 'var(--spa-fg)' }}>{col.staff_name}</p>
            <p className="spa-num text-[10px]" style={{ color: 'var(--spa-fg-muted)' }}>
              {col.staff_code ?? ''} · {col.items.length}
            </p>
          </div>
        ))}

        {/* cột giờ */}
        <div className="sticky left-0 z-10" style={{ height, background: 'var(--spa-surface)' }}>
          {Array.from({ length: rows }, (_, i) => (
            <div
              key={i}
              className="spa-num border-b pr-1.5 text-right text-[10px]"
              style={{ height: ROW_H, borderColor: 'var(--spa-border-sub)', color: 'var(--spa-fg-label)' }}
            >
              {fromMinute(board.open_min + i * slot)}
            </div>
          ))}
        </div>

        {/* mỗi cột là một KTV */}
        {board.columns.map((col) => (
          <div key={col.staff_id} className="relative border-l" style={{ height, borderColor: 'var(--spa-border)' }}>
            {Array.from({ length: rows }, (_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`${col.staff_name} ${fromMinute(board.open_min + i * slot)}`}
                onClick={() => onCreate(col.staff_id, board.open_min + i * slot)}
                className="block w-full border-b transition-colors hover:bg-[var(--spa-hover)]"
                style={{ height: ROW_H, borderColor: 'var(--spa-border-sub)' }}
              />
            ))}
            {col.items.map((a) => {
              const start = Math.max(board.open_min, minuteOfDay(a.start_at))
              const end = Math.min(board.close_min, minuteOfDay(a.end_at) || board.close_min)
              const top = ((start - board.open_min) / slot) * ROW_H
              const h = Math.max(ROW_H - 4, ((end - start) / slot) * ROW_H - 4)
              return <ApptCard key={a.id} appt={a} onOpen={onOpen} style={{ top: top + 2, height: h }} />
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Trạng thái rỗng tử tế: nói rõ vì sao trống và việc nên làm tiếp. */
export function BoardEmpty({ date, onCreate }: { date: string; onCreate: () => void }) {
  const t = spaApptI18n.useT()
  return (
    <div className="rounded-[12px] border border-dashed p-10 text-center" style={{ borderColor: 'var(--spa-border)' }}>
      <CalendarClock className="mx-auto size-7" style={{ color: 'var(--spa-gold)' }} aria-hidden />
      <p className="mt-3 text-sm font-semibold" style={{ color: 'var(--spa-fg)' }}>
        {t('state.emptyDayTitle', { date: ddmmyyyy(date) })}
      </p>
      <p className="mx-auto mt-1 max-w-md text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
        {t('state.emptyDayBody')}
      </p>
      <Button className="mt-4" onClick={onCreate}>
        <CalendarClock className="size-4" /> {t('bar.newAppointment')}
      </Button>
    </div>
  )
}
