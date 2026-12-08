// Màn Lịch hẹn (/spa/appointments) — artboard LichHen-Lich + LichHen-DanhSach.
// Lịch theo ngày, cột là KTV, hàng là khung 30 phút; chuyển đổi được sang dạng bảng.
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { CalendarClock, ChevronLeft, ChevronRight, LayoutGrid, List, Plus, RefreshCw, TriangleAlert } from 'lucide-react'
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
import { ddmmyyyy, fromMinute, shiftDay, todayVn } from './appointment/util'

export function SpaAppointmentsPage() {
  const t = spaApptI18n.useT()
  const navigate = useNavigate()

  const [view, setView] = useState<'board' | 'table'>('board')
  const [date, setDate] = useState(todayVn())
  const [filters, setFilters] = useState<ApptListFilters>({ page: 1, size: 50 })
  const [seed, setSeed] = useState<ApptEditorSeed | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)

  const board = useApptBoard(date)
  const list = useApptList(filters, view === 'table')
  const staff = useApptStaff()

  const openCreate = (staffId?: string, minute?: number) => {
    setSeed({ date, time: minute === undefined ? undefined : fromMinute(minute), staffId })
    setEditorOpen(true)
  }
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
            <Button variant="outline" size="sm" className="h-8 w-8 p-0" aria-label={t('bar.prevDay')} onClick={() => setDate(shiftDay(date, -1))}>
              <ChevronLeft className="size-4" />
            </Button>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value || todayVn())} className="h-8 w-[150px] text-[12px]" aria-label={t('bar.date')} />
            <Button variant="outline" size="sm" className="h-8 w-8 p-0" aria-label={t('bar.nextDay')} onClick={() => setDate(shiftDay(date, 1))}>
              <ChevronRight className="size-4" />
            </Button>
            <Button variant="ghost" size="sm" className="h-8 text-[12px]" onClick={() => setDate(todayVn())}>{t('bar.today')}</Button>
          </div>

          <div className="flex overflow-hidden rounded-[9px] border" style={{ borderColor: 'var(--spa-border)' }}>
            <button
              type="button"
              onClick={() => setView('board')}
              aria-pressed={view === 'board'}
              className="flex items-center gap-1 px-2.5 py-1.5 text-[12px]"
              style={{ background: view === 'board' ? 'var(--spa-surface-2)' : 'transparent', color: view === 'board' ? 'var(--spa-gold)' : 'var(--spa-fg-muted)' }}
            >
              <LayoutGrid className="size-3.5" /> {t('bar.viewCalendar')}
            </button>
            <button
              type="button"
              onClick={() => setView('table')}
              aria-pressed={view === 'table'}
              className="flex items-center gap-1 border-l px-2.5 py-1.5 text-[12px]"
              style={{ borderColor: 'var(--spa-border)', background: view === 'table' ? 'var(--spa-surface-2)' : 'transparent', color: view === 'table' ? 'var(--spa-gold)' : 'var(--spa-fg-muted)' }}
            >
              <List className="size-3.5" /> {t('bar.viewTable')}
            </button>
          </div>

          <Button
            variant="ghost"
            size="sm"
            className="h-8"
            aria-label={t('bar.refresh')}
            onClick={() => void (view === 'board' ? board.refetch() : list.refetch())}
          >
            <RefreshCw className="size-3.5" />
          </Button>

          <div className="ml-auto flex items-center gap-2">
            {board.data && (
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

        {view === 'board' ? (
          <BoardView
            date={date}
            board={board}
            onOpen={openEdit}
            onCreate={openCreate}
          />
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
