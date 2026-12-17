// Màn Lịch hẹn (/spa/appointments) — artboard LichHen-Lich + LichHen-DanhSach.
// Kiểu Calendly: lịch tháng nhỏ bên trái; bên phải xem Ngày (cột KTV), Tuần, Tháng hoặc dạng bảng.
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useNavigate } from 'react-router'
import { CalendarClock, CalendarDays, CalendarRange, ChevronLeft, ChevronRight, LayoutGrid, List, Plus, RefreshCw, TriangleAlert } from 'lucide-react'
import type { SpaAppointment } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { spaApptI18n } from '@/i18n/spa-appointment'
import { SpaShell } from './spa-shell'
import { useApptBoard, useApptList, useApptStaff, type ApptListFilters } from './appointment/api'
import { BoardEmpty, SpaApptBoardGrid, UnassignedLane } from './appointment/board'
import { SpaApptEditor, type ApptEditorSeed } from './appointment/editor'
import { SpaApptFilters, SpaApptTable } from './appointment/list'
import { SpaApptLegend } from './appointment/status'
import { DayAgenda, MiniMonth, MonthView, WeekView, groupByDay, rangeFor, shiftMonth } from './appointment/calendar'
import { ddmmyyyy, fromMinute, shiftDay, todayVn } from './appointment/util'

export function SpaAppointmentsPage() {
  const t = spaApptI18n.useT()
  const navigate = useNavigate()

  const [view, setView] = useState<View>('week')
  const [date, setDate] = useState(todayVn())
  const [filters, setFilters] = useState<ApptListFilters>({ page: 1, size: 50 })
  const [seed, setSeed] = useState<ApptEditorSeed | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)

  const board = useApptBoard(date)
  const list = useApptList(filters, view === 'table')
  const staff = useApptStaff()

  // Lịch kiểu Calendly: một lần tải cho lưới tháng (6 tuần, cũng phủ lịch tháng nhỏ) và một lần cho tuần.
  const monthRange = rangeFor('month', date)
  const weekRange = rangeFor('week', date)
  const monthQ = useApptList({ ...monthRange, size: CAL_SIZE }, view !== 'table')
  const weekQ = useApptList({ ...weekRange, size: CAL_SIZE }, view === 'week')
  const monthByDay = useMemo(() => groupByDay(monthQ.data?.items ?? []), [monthQ.data])
  const weekByDay = useMemo(() => groupByDay(weekQ.data?.items ?? []), [weekQ.data])
  const counts = useMemo(() => new Map([...monthByDay].map(([d, arr]) => [d, arr.length])), [monthByDay])
  const rangeQ = view === 'week' ? weekQ : monthQ

  const step = (dir: 1 | -1) => {
    if (view === 'month') setDate(shiftMonth(date, dir))
    else if (view === 'week') setDate(shiftDay(date, 7 * dir))
    else setDate(shiftDay(date, dir))
  }
  const refetchAll = () => {
    if (view === 'table') return void list.refetch()
    void board.refetch()
    void monthQ.refetch()
    if (view === 'week') void weekQ.refetch()
  }

  const openCreate = (staffId?: string, minute?: number, onDate: string = date) => {
    setSeed({ date: onDate, time: minute === undefined ? undefined : fromMinute(minute), staffId })
    setEditorOpen(true)
  }
  // Mở thẳng form tạo lịch từ thanh Tạo mới hoặc từ hồ sơ khách: ?new=1&customer_id=…&customer_name=…
  const [params, setParams] = useSearchParams()
  useEffect(() => {
    if (params.get('new') !== '1') return
    const id = params.get('customer_id')
    setSeed({ date, customer: id ? { id, name: params.get('customer_name') ?? '' } : undefined })
    setEditorOpen(true)
    setParams({}, { replace: true })
  }, [params])

  const openEdit = (a: SpaAppointment) => {
    setSeed({ appt: a, date: a.start_at.slice(0, 10) })
    setEditorOpen(true)
  }

  const missing = (view === 'table' ? list.data?.missing_duration : board.data?.missing_duration) ?? { count: 0, names: [] }
  const hasFilters = useMemo(
    () => Boolean(filters.from || filters.to || filters.staff_id || filters.status || filters.kind || filters.q || filters.unassigned),
    [filters],
  )

  return (
    <SpaShell title={t('page.title')}>
      <div className="space-y-3">
        <p className="text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{t('page.subtitle')}</p>

        {/* Cảnh báo dịch vụ thiếu thời lượng: không đặt được lịch khi còn dịch vụ 0 phút. */}
        {missing.count > 0 && (
          <div className="flex flex-wrap items-start gap-3 rounded-[12px] border p-3" style={{ borderColor: 'var(--spa-warn)', background: 'var(--spa-surface)' }}>
            <TriangleAlert className="mt-0.5 size-5 shrink-0" style={{ color: 'var(--spa-warn)' }} aria-hidden />
            <div className="min-w-[220px] flex-1">
              <p className="text-[13px] font-semibold" style={{ color: 'var(--spa-fg)' }}>
                {t('warn.durationTitle', { n: missing.count })}
              </p>
              <p className="mt-0.5 text-[12px]" style={{ color: 'var(--spa-fg-body)' }}>{t('warn.durationBody')}</p>
              {missing.names.length > 0 && (
                <p className="mt-0.5 text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
                  {t('warn.durationNames', { names: missing.names.join(', ') })}
                </p>
              )}
            </div>
            <Button variant="outline" size="sm" onClick={() => navigate('/spa/services')}>{t('warn.goServices')}</Button>
          </div>
        )}

        {/* Thanh điều khiển */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" className="h-8 w-8 p-0" aria-label={view === 'board' ? t('bar.prevDay') : t('bar.prev')} onClick={() => step(-1)}>
              <ChevronLeft className="size-4" />
            </Button>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value || todayVn())} className="h-8 w-[150px] text-[12px]" aria-label={t('bar.date')} />
            <Button variant="outline" size="sm" className="h-8 w-8 p-0" aria-label={view === 'board' ? t('bar.nextDay') : t('bar.next')} onClick={() => step(1)}>
              <ChevronRight className="size-4" />
            </Button>
            <Button variant="ghost" size="sm" className="h-8 text-[12px]" onClick={() => setDate(todayVn())}>{t('bar.today')}</Button>
          </div>

          <div className="flex overflow-hidden rounded-[9px] border" style={{ borderColor: 'var(--spa-border)' }}>
            {VIEWS.map(({ id, icon: Icon, label }, i) => (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                aria-pressed={view === id}
                className={`flex items-center gap-1 px-2.5 py-1.5 text-[12px]${i ? ' border-l' : ''}`}
                style={{ borderColor: 'var(--spa-border)', background: view === id ? 'var(--spa-surface-2)' : 'transparent', color: view === id ? 'var(--spa-gold)' : 'var(--spa-fg-muted)' }}
              >
                <Icon className="size-3.5" /> {t(label)}
              </button>
            ))}
          </div>

          <Button
            variant="ghost"
            size="sm"
            className="h-8"
            aria-label={t('bar.refresh')}
            onClick={refetchAll}
          >
            <RefreshCw className="size-3.5" />
          </Button>

          <div className="ml-auto flex items-center gap-2">
            {(view === 'week' || view === 'month') && rangeQ.data && (
              <span className="spa-num text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
                {t('bar.countForRange', { n: rangeQ.data.total })}
              </span>
            )}
            {view === 'board' && board.data && (
              <span className="spa-num text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
                {t('bar.countForDay', { n: board.data.total, date: ddmmyyyy(board.data.date) })}
              </span>
            )}
            <Button size="sm" onClick={() => openCreate()}>
              <Plus className="size-4" /> {t('bar.newAppointment')}
            </Button>
          </div>
        </div>

        {board.data?.scoped_to_self && (
          <p className="text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('bar.scopedToSelf')}</p>
        )}

        {view !== 'table' ? (
          <div className="grid gap-3 lg:grid-cols-[260px_minmax(0,1fr)]">
            {/* cột trái kiểu Calendly: lịch tháng nhỏ + danh sách lịch ngày đang chọn */}
            <aside className="spa-schedule space-y-3">
              <MiniMonth date={date} onPick={setDate} counts={counts} />
              <DayAgenda date={date} items={monthByDay.get(date) ?? []} onOpen={openEdit} onCreate={() => openCreate()} />
            </aside>
            <div className="min-w-0">
              {view === 'board' ? (
                <BoardView date={date} board={board} onOpen={openEdit} onCreate={openCreate} />
              ) : (
                <RangeView
                  q={rangeQ}
                  render={() =>
                    view === 'week' ? (
                      <WeekView
                        date={date}
                        byDay={weekByDay}
                        onPickDay={(d) => { setDate(d); setView('board') }}
                        onOpen={openEdit}
                        onCreate={(d, m) => openCreate(undefined, m, d)}
                      />
                    ) : (
                      <MonthView
                        date={date}
                        byDay={monthByDay}
                        onPickDay={(d) => { setDate(d); setView('board') }}
                        onOpen={openEdit}
                        onCreate={(d) => { setDate(d); openCreate(undefined, undefined, d) }}
                      />
                    )
                  }
                />
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <SpaApptFilters filters={filters} setFilters={setFilters} staffOptions={staff.data ?? []} />
            <SpaApptTable
              data={list.data}
              isLoading={list.isLoading}
              error={(list.error as Error | null) ?? null}
              onRetry={() => void list.refetch()}
              onOpen={openEdit}
              onCreate={() => openCreate()}
              hasFilters={hasFilters}
              page={filters.page ?? 1}
              setPage={(n) => setFilters({ ...filters, page: n })}
            />
          </div>
        )}
      </div>

      <SpaApptEditor seed={seed} open={editorOpen} onOpenChange={setEditorOpen} />
    </SpaShell>
  )
}

type View = 'board' | 'week' | 'month' | 'table'

/** Số lịch tối đa tải cho một khoảng tuần/tháng (giới hạn size của API). */
const CAL_SIZE = 500

const VIEWS = [
  { id: 'board', icon: LayoutGrid, label: 'bar.viewDay' },
  { id: 'week', icon: CalendarRange, label: 'bar.viewWeek' },
  { id: 'month', icon: CalendarDays, label: 'bar.viewMonth' },
  { id: 'table', icon: List, label: 'bar.viewTable' },
] as const satisfies readonly { id: View; icon: unknown; label: string }[]

/** Vỏ tải / lỗi chung cho dạng Tuần và Tháng. */
function RangeView({ q, render }: { q: ReturnType<typeof useApptList>; render: () => React.ReactNode }) {
  const t = spaApptI18n.useT()
  if (q.isLoading) {
    return (
      <div aria-busy>
        <span className="sr-only">{t('state.loading')}</span>
        <Skeleton className="h-[560px] w-full rounded-[12px]" />
      </div>
    )
  }
  if (q.isError) {
    return (
      <div className="rounded-[12px] border p-8 text-center" style={{ borderColor: 'var(--spa-danger)' }}>
        <TriangleAlert className="mx-auto size-6" style={{ color: 'var(--spa-danger)' }} aria-hidden />
        <p className="mt-2 text-sm font-semibold" style={{ color: 'var(--spa-fg)' }}>{t('state.errorTitle')}</p>
        <p className="mt-1 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{(q.error as Error)?.message}</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => void q.refetch()}>
          <RefreshCw className="size-3.5" /> {t('state.retry')}
        </Button>
      </div>
    )
  }
  return (
    <div className="space-y-2">
      <SpaApptLegend />
      {q.data && q.data.total > q.data.items.length && (
        <p className="text-[11px]" style={{ color: 'var(--spa-warn)' }}>{t('cal.tooMany', { n: q.data.items.length })}</p>
      )}
      {render()}
    </div>
  )
}

/** Dạng lịch: dải khách tự đặt + lưới cột KTV, kèm đủ 3 trạng thái tải / rỗng / lỗi. */
function BoardView({
  date,
  board,
  onOpen,
  onCreate,
}: {
  date: string
  board: ReturnType<typeof useApptBoard>
  onOpen: (a: SpaAppointment) => void
  onCreate: (staffId?: string, minute?: number) => void
}) {
  const t = spaApptI18n.useT()

  if (board.isLoading) {
    return (
      <div className="space-y-2" aria-busy>
        <span className="sr-only">{t('state.loading')}</span>
        <Skeleton className="h-24 w-full rounded-[12px]" />
        <Skeleton className="h-[420px] w-full rounded-[12px]" />
      </div>
    )
  }
  if (board.isError) {
    return (
      <div className="rounded-[12px] border p-8 text-center" style={{ borderColor: 'var(--spa-danger)' }}>
        <TriangleAlert className="mx-auto size-6" style={{ color: 'var(--spa-danger)' }} aria-hidden />
        <p className="mt-2 text-sm font-semibold" style={{ color: 'var(--spa-fg)' }}>{t('state.errorTitle')}</p>
        <p className="mt-1 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{(board.error as Error)?.message}</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => void board.refetch()}>
          <RefreshCw className="size-3.5" /> {t('state.retry')}
        </Button>
      </div>
    )
  }
  const data = board.data
  if (!data) return null

  return (
    <div className="space-y-3">
      <UnassignedLane items={data.unassigned} onOpen={onOpen} onClaim={onOpen} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SpaApptLegend counts={data.by_status} />
        <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
          <CalendarClock className="size-3" aria-hidden /> {ddmmyyyy(data.date)}
        </span>
      </div>
      {data.total === 0 ? (
        <BoardEmpty date={date} onCreate={() => onCreate()} />
      ) : (
        <SpaApptBoardGrid board={data} onOpen={onOpen} onCreate={(staffId, minute) => onCreate(staffId, minute)} />
      )}
    </div>
  )
}
