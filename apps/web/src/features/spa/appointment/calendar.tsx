// Dạng lịch kiểu Calendly cho màn Lịch hẹn: lịch tháng nhỏ bên trái để chọn ngày,
// bên phải xem theo Tuần (cột là ngày, hàng là giờ) hoặc Tháng (ô ngày kèm thẻ lịch).
// Dạng Ngày dùng lại lưới cột KTV ở board.tsx. Tự dựng bằng CSS grid, không thư viện lịch.
import type { CSSProperties } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { SpaAppointment } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { spaApptI18n } from '@/i18n/spa-appointment'
import { useLocale } from '@/lib/i18n'
import { SPA_APPT_STATUS_META, SpaApptStatusBadge } from './status'
import { dayOf, displayName, fromMinute, hhmm, minuteOfDay, shiftDay, todayVn } from './util'

// ---------- tiện ích ngày ----------

/** Thứ trong tuần, 0 = Thứ Hai … 6 = Chủ nhật (tuần Việt Nam bắt đầu từ Thứ Hai). */
export function weekdayMon(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return (new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1)).getUTCDay() + 6) % 7
}

/** Thứ Hai của tuần chứa `date`. */
export const weekStart = (date: string): string => shiftDay(date, -weekdayMon(date))

/** Ngày 1 của tháng chứa `date`. */
export const monthStart = (date: string): string => `${date.slice(0, 7)}-01`

/** Ngày cuối của tháng chứa `date`. */
export function monthEnd(date: string): string {
  const [y, m] = date.split('-').map(Number)
  const last = new Date(Date.UTC(y, m ?? 1, 0)).getUTCDate()
  return `${date.slice(0, 7)}-${String(last).padStart(2, '0')}`
}

/** Cộng/trừ tháng, giữ ngày trong giới hạn tháng mới. */
export function shiftMonth(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const t = new Date(Date.UTC(y, (m ?? 1) - 1 + n, 1))
  const ym = `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`
  const last = Number(monthEnd(`${ym}-01`).slice(8))
  return `${ym}-${String(Math.min(d ?? 1, last)).padStart(2, '0')}`
}

/** 42 ô (6 tuần) phủ trọn tháng, bắt đầu từ Thứ Hai. */
export function monthCells(date: string): string[] {
  const first = weekStart(monthStart(date))
  return Array.from({ length: 42 }, (_, i) => shiftDay(first, i))
}

/** Khoảng ngày cần tải cho mỗi kiểu xem (lưới tháng lấy đủ 6 tuần). */
export function rangeFor(view: 'week' | 'month', date: string): { from: string; to: string } {
  if (view === 'week') {
    const s = weekStart(date)
    return { from: s, to: shiftDay(s, 6) }
  }
  const cells = monthCells(date)
  return { from: cells[0]!, to: cells[41]! }
}

/** Gom lịch theo ngày bắt đầu, mỗi ngày sắp theo giờ. */
export function groupByDay(items: SpaAppointment[]): Map<string, SpaAppointment[]> {
  const m = new Map<string, SpaAppointment[]>()
  for (const a of items) {
    const k = dayOf(a.start_at)
    const arr = m.get(k)
    if (arr) arr.push(a)
    else m.set(k, [a])
  }
  for (const arr of m.values()) arr.sort((x, y) => x.start_at.localeCompare(y.start_at))
  return m
}

const WEEKDAYS = {
  vi: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
}

function useWeekdays(): string[] {
  return useLocale() === 'vi' ? WEEKDAYS.vi : WEEKDAYS.en
}

/** Phút hiện tại theo giờ Việt Nam, cho vạch "bây giờ" ở dạng Tuần. */
function nowMinuteVn(): number {
  const now = new Date()
  const vn = new Date(now.getTime() + (7 * 60 + now.getTimezoneOffset()) * 60_000)
  return vn.getHours() * 60 + vn.getMinutes()
}

function monthTitle(date: string, vi: boolean): string {
  const [y, m] = date.split('-').map(Number)
  if (vi) return `Tháng ${m}, ${y}`
  return new Date(Date.UTC(y, (m ?? 1) - 1, 1)).toLocaleString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

const staffLine = (a: SpaAppointment): string => a.staff.map((s) => s.staff_name).filter(Boolean).join(', ')

// ---------- lịch tháng nhỏ (cột trái) ----------

export function MiniMonth({
  date,
  onPick,
  counts,
}: {
  date: string
  onPick: (d: string) => void
  /** Số lịch mỗi ngày, để chấm dưới ngày có lịch. */
  counts: Map<string, number>
}) {
  const t = spaApptI18n.useT()
  const vi = useLocale() === 'vi'
  const days = useWeekdays()
  const today = todayVn()
  const month = date.slice(0, 7)
  return (
    <div className="rounded-[12px] border p-3" style={{ borderColor: 'var(--spa-border)', background: 'var(--spa-surface)' }}>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[13px] font-semibold" style={{ color: 'var(--spa-fg)' }}>{monthTitle(date, vi)}</span>
        <span className="flex gap-1">
          <Button variant="ghost" size="sm" className="h-7 w-7 p-0" aria-label={t('cal.prevMonth')} onClick={() => onPick(shiftMonth(date, -1))}>
            <ChevronLeft className="size-4" />
          </Button>
          <Button variant="ghost" size="sm" className="h-7 w-7 p-0" aria-label={t('cal.nextMonth')} onClick={() => onPick(shiftMonth(date, 1))}>
            <ChevronRight className="size-4" />
          </Button>
        </span>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {days.map((d) => (
          <span key={d} className="text-[10px] font-medium uppercase" style={{ color: 'var(--spa-fg-label)' }}>{d}</span>
        ))}
        {monthCells(date).map((d) => {
          const inMonth = d.slice(0, 7) === month
          const selected = d === date
          const isToday = d === today
          const n = counts.get(d) ?? 0
          return (
            <button
              key={d}
              type="button"
              onClick={() => onPick(d)}
              aria-pressed={selected}
              aria-label={`${d}${n ? ` · ${n}` : ''}`}
              className="spa-num relative mx-auto flex size-8 flex-col items-center justify-center rounded-full text-[12px] transition-colors hover:bg-[var(--spa-hover)]"
              style={{
                background: selected ? 'var(--spa-gold-fill)' : n && inMonth ? 'var(--spa-surface-2)' : undefined,
                color: selected ? 'var(--spa-on-gold)' : inMonth ? 'var(--spa-fg)' : 'var(--spa-fg-label)',
                fontWeight: selected || isToday || n ? 600 : 400,
                outline: isToday && !selected ? '1px solid var(--spa-gold)' : undefined,
              }}
            >
              {Number(d.slice(8))}
              {n > 0 && !selected && (
                <span className="absolute bottom-0.5 size-1 rounded-full" style={{ background: 'var(--spa-gold)' }} aria-hidden />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Danh sách lịch của ngày đang chọn, đặt dưới lịch tháng nhỏ (giống cột khung giờ của Calendly). */
export function DayAgenda({ date, items, onOpen, onCreate }: { date: string; items: SpaAppointment[]; onOpen: (a: SpaAppointment) => void; onCreate: () => void }) {
  const t = spaApptI18n.useT()
  return (
    <div className="rounded-[12px] border p-3" style={{ borderColor: 'var(--spa-border)', background: 'var(--spa-surface)' }}>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[12px] font-semibold" style={{ color: 'var(--spa-fg)' }}>{t('cal.agendaTitle', { n: items.length })}</span>
        <Button variant="ghost" size="sm" className="h-7 text-[11px]" onClick={onCreate}>+ {t('cal.add')}</Button>
      </div>
      {items.length === 0 ? (
        <p className="text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('cal.agendaEmpty')}</p>
      ) : (
        <ul className="max-h-[360px] space-y-1.5 overflow-y-auto">
          {items.map((a) => {
            const meta = SPA_APPT_STATUS_META[a.status]
            return (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => onOpen(a)}
                  className="w-full rounded-[9px] border px-2 py-1.5 text-left transition-colors hover:bg-[var(--spa-hover)]"
                  style={{ borderColor: meta.color, borderStyle: meta.dashed ? 'dashed' : 'solid', borderLeftWidth: 3 }}
                >
                  <span className="flex items-center justify-between gap-1">
                    <span className="spa-num text-[11px] font-semibold" style={{ color: 'var(--spa-fg)' }}>{hhmm(a.start_at)}–{hhmm(a.end_at)}</span>
                    <SpaApptStatusBadge status={a.status} compact />
                  </span>
                  <span className="block truncate text-[12px]" style={{ color: 'var(--spa-fg)' }}>{displayName(a, t('table.walkin'))}</span>
                  {staffLine(a) && <span className="block truncate text-[10px]" style={{ color: 'var(--spa-fg-muted)' }}>{staffLine(a)}</span>}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <p className="mt-2 text-[10px]" style={{ color: 'var(--spa-fg-label)' }}>{date.split('-').reverse().join('/')}</p>
    </div>
  )
}

// ---------- thẻ lịch ----------

function EventChip({ appt, onOpen, style, compact }: { appt: SpaAppointment; onOpen: (a: SpaAppointment) => void; style?: CSSProperties; compact?: boolean }) {
  const t = spaApptI18n.useT()
  const meta = SPA_APPT_STATUS_META[appt.status]
  const name = displayName(appt, t('table.walkin'))
  const services = appt.services.map((s) => s.service_name).filter(Boolean).join(', ')
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onOpen(appt)
      }}
      title={`${hhmm(appt.start_at)}–${hhmm(appt.end_at)} · ${name}${services ? ` · ${services}` : ''}${staffLine(appt) ? ` · ${staffLine(appt)}` : ''} · ${t(`status.${appt.status}`)}`}
      className={
        compact
          ? 'flex w-full items-center gap-1 truncate rounded-[6px] px-1 py-0.5 text-left text-[11px] transition-colors hover:bg-[var(--spa-hover)]'
          : 'absolute overflow-hidden rounded-[8px] border p-1 text-left transition-colors hover:brightness-110 focus-visible:ring-2 focus-visible:outline-none'
      }
      style={
        compact
          ? { color: 'var(--spa-fg)', ...style }
          : {
              background: 'var(--spa-surface-2)',
              borderColor: meta.color,
              borderStyle: meta.dashed ? 'dashed' : 'solid',
              borderLeftWidth: 3,
              ...style,
            }
      }
    >
      {compact ? (
        <>
          <span className="size-1.5 shrink-0 rounded-full" style={{ background: meta.color }} aria-hidden />
          <span className="spa-num shrink-0" style={{ color: 'var(--spa-fg-muted)' }}>{hhmm(appt.start_at)}</span>
          <span className="truncate">{name}</span>
        </>
      ) : (
        <>
          <span className="spa-num block text-[10px] font-semibold" style={{ color: 'var(--spa-fg)' }}>{hhmm(appt.start_at)}–{hhmm(appt.end_at)}</span>
          <span className="block truncate text-[11px] font-medium" style={{ color: 'var(--spa-fg)' }}>{name}</span>
          {services && <span className="block truncate text-[10px]" style={{ color: 'var(--spa-fg-muted)' }}>{services}</span>}
        </>
      )}
    </button>
  )
}

// ---------- dạng Tuần ----------

const HOUR_H = 56

/** Xếp các lịch chồng giờ trong một ngày thành làn song song (như Google Calendar/Calendly). */
function layoutLanes(items: SpaAppointment[]): { appt: SpaAppointment; lane: number; lanes: number }[] {
  const out: { appt: SpaAppointment; lane: number; lanes: number; end: number }[] = []
  let cluster: typeof out = []
  let clusterEnd = -1
  const flush = () => {
    const n = Math.max(1, ...cluster.map((c) => c.lane + 1))
    for (const c of cluster) c.lanes = n
    cluster = []
  }
  for (const a of items) {
    const s = minuteOfDay(a.start_at)
    const e = Math.max(s + 15, minuteOfDay(a.end_at) || s + 30)
    if (s >= clusterEnd) {
      flush()
      clusterEnd = -1
    }
    const used = new Set(cluster.filter((c) => c.end > s).map((c) => c.lane))
    let lane = 0
    while (used.has(lane)) lane++
    const item = { appt: a, lane, lanes: 1, end: e }
    cluster.push(item)
    out.push(item)
    clusterEnd = Math.max(clusterEnd, e)
  }
  flush()
  return out
}

export function WeekView({
  date,
  byDay,
  onPickDay,
  onOpen,
  onCreate,
}: {
  date: string
  byDay: Map<string, SpaAppointment[]>
  onPickDay: (d: string) => void
  onOpen: (a: SpaAppointment) => void
  onCreate: (date: string, minute: number) => void
}) {
  const days = useWeekdays()
  const today = todayVn()
  const start = weekStart(date)
  const week = Array.from({ length: 7 }, (_, i) => shiftDay(start, i))

  // Khung giờ: mặc định 8h–21h, nới ra nếu có lịch ngoài khung.
  let open = 8 * 60
  let close = 21 * 60
  for (const d of week) {
    for (const a of byDay.get(d) ?? []) {
      open = Math.min(open, Math.floor(minuteOfDay(a.start_at) / 60) * 60)
      close = Math.max(close, Math.ceil((minuteOfDay(a.end_at) || 24 * 60) / 60) * 60)
    }
  }
  const hours = Math.max(1, (close - open) / 60)
  const nowMin = nowMinuteVn()
  const height = hours * HOUR_H

  return (
    <div className="overflow-x-auto rounded-[12px] border" style={{ borderColor: 'var(--spa-border)', background: 'var(--spa-surface)' }}>
      <div className="grid min-w-[760px]" style={{ gridTemplateColumns: '52px repeat(7, minmax(96px, 1fr))' }}>
        <div className="border-b" style={{ borderColor: 'var(--spa-border)', background: 'var(--spa-surface-2)' }} />
        {week.map((d, i) => {
          const isToday = d === today
          const selected = d === date
          return (
            <button
              key={d}
              type="button"
              onClick={() => onPickDay(d)}
              className="flex flex-col items-center border-b border-l py-1.5 transition-colors hover:bg-[var(--spa-hover)]"
              style={{ borderColor: 'var(--spa-border)', background: 'var(--spa-surface-2)' }}
            >
              <span className="text-[10px] font-medium uppercase" style={{ color: isToday ? 'var(--spa-gold)' : 'var(--spa-fg-label)' }}>{days[i]}</span>
              <span
                className="spa-num mt-0.5 flex size-7 items-center justify-center rounded-full text-[14px] font-semibold"
                style={{
                  background: isToday ? 'var(--spa-gold-fill)' : undefined,
                  color: isToday ? 'var(--spa-on-gold)' : 'var(--spa-fg)',
                  outline: selected && !isToday ? '1px solid var(--spa-gold)' : undefined,
                }}
              >
                {Number(d.slice(8))}
              </span>
            </button>
          )
        })}

        {/* cột giờ */}
        <div className="relative" style={{ height }}>
          {Array.from({ length: hours }, (_, i) => (
            <span key={i} className="spa-num absolute right-1.5 -translate-y-1/2 text-[10px]" style={{ top: i * HOUR_H, color: 'var(--spa-fg-label)' }}>
              {i === 0 ? '' : fromMinute(open + i * 60)}
            </span>
          ))}
        </div>

        {week.map((d) => {
          const items = layoutLanes(byDay.get(d) ?? [])
          const isToday = d === today
          return (
            <div key={d} className="relative border-l" style={{ height, borderColor: 'var(--spa-border)' }}>
              {Array.from({ length: hours * 2 }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`${d} ${fromMinute(open + i * 30)}`}
                  onClick={() => onCreate(d, open + i * 30)}
                  className="block w-full transition-colors hover:bg-[var(--spa-hover)]"
                  style={{
                    height: HOUR_H / 2,
                    borderBottom: `1px ${i % 2 ? 'solid' : 'dotted'} var(--spa-border-sub)`,
                  }}
                />
              ))}
              {isToday && nowMin >= open && nowMin <= close && (
                <div className="pointer-events-none absolute inset-x-0 z-10" style={{ top: ((nowMin - open) / 60) * HOUR_H }}>
                  <div className="h-0.5 w-full" style={{ background: 'var(--spa-danger)' }} />
                  <div className="absolute -top-[3px] -left-[4px] size-2 rounded-full" style={{ background: 'var(--spa-danger)' }} />
                </div>
              )}
              {items.map(({ appt, lane, lanes }) => {
                const s = Math.max(open, minuteOfDay(appt.start_at))
                const e = Math.min(close, minuteOfDay(appt.end_at) || close)
                const top = ((s - open) / 60) * HOUR_H
                const h = Math.max(22, ((e - s) / 60) * HOUR_H - 2)
                const w = 100 / lanes
                return (
                  <EventChip
                    key={appt.id}
                    appt={appt}
                    onOpen={onOpen}
                    style={{ top: top + 1, height: h, left: `calc(${lane * w}% + 2px)`, width: `calc(${w}% - 4px)` }}
                  />
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ---------- dạng Tháng ----------

const MAX_CHIPS = 3

export function MonthView({
  date,
  byDay,
  onPickDay,
  onOpen,
  onCreate,
}: {
  date: string
  byDay: Map<string, SpaAppointment[]>
  onPickDay: (d: string) => void
  onOpen: (a: SpaAppointment) => void
  onCreate: (date: string) => void
}) {
  const t = spaApptI18n.useT()
  const days = useWeekdays()
  const today = todayVn()
  const month = date.slice(0, 7)
  return (
    <div className="overflow-hidden rounded-[12px] border" style={{ borderColor: 'var(--spa-border)', background: 'var(--spa-surface)' }}>
      <div className="grid grid-cols-7">
        {days.map((d) => (
          <div key={d} className="border-b py-1.5 text-center text-[10px] font-medium uppercase" style={{ borderColor: 'var(--spa-border)', background: 'var(--spa-surface-2)', color: 'var(--spa-fg-label)' }}>
            {d}
          </div>
        ))}
        {monthCells(date).map((d, i) => {
          const items = byDay.get(d) ?? []
          const inMonth = d.slice(0, 7) === month
          const isToday = d === today
          const selected = d === date
          return (
            <div
              key={d}
              role="button"
              tabIndex={0}
              onClick={() => onCreate(d)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onCreate(d)
              }}
              className="min-h-[104px] cursor-pointer p-1 transition-colors hover:bg-[var(--spa-hover)]"
              style={{
                borderColor: 'var(--spa-border-sub)',
                borderTopWidth: i >= 7 ? 1 : 0,
                borderLeftWidth: i % 7 ? 1 : 0,
                opacity: inMonth ? 1 : 0.5,
                background: selected ? 'var(--spa-surface-2)' : undefined,
              }}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onPickDay(d)
                }}
                className="spa-num mb-0.5 flex size-6 items-center justify-center rounded-full text-[12px] font-semibold hover:underline"
                style={{ background: isToday ? 'var(--spa-gold-fill)' : undefined, color: isToday ? 'var(--spa-on-gold)' : 'var(--spa-fg)' }}
                aria-label={t('cal.openDay', { date: d.split('-').reverse().join('/') })}
              >
                {Number(d.slice(8))}
              </button>
              {items.slice(0, MAX_CHIPS).map((a) => (
                <EventChip key={a.id} appt={a} onOpen={onOpen} compact />
              ))}
              {items.length > MAX_CHIPS && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onPickDay(d)
                  }}
                  className="px-1 text-[10px] font-medium hover:underline"
                  style={{ color: 'var(--spa-gold)' }}
                >
                  {t('cal.more', { n: items.length - MAX_CHIPS })}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
