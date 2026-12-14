// Dạng bảng của màn Lịch hẹn + bộ lọc nâng cao gom vào phần mở rộng.
import { useState } from 'react'
import { ChevronLeft, ChevronRight, RefreshCw, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import type { SpaAppointment, SpaAppointmentListResult } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { spaApptI18n } from '@/i18n/spa-appointment'
import type { ApptListFilters, ApptStaffOption } from './api'
import { SpaApptStatusBadge, SPA_APPT_KIND_ORDER, SPA_APPT_STATUS_ORDER } from './status'
import { ddmmyyyy, displayName, hhmm } from './util'

const SELECT_CLASS =
  'h-8 rounded-[9px] border px-2 text-[12px] outline-none focus-visible:ring-2'
const selectStyle = { borderColor: 'var(--spa-border)', background: 'var(--spa-surface-2)', color: 'var(--spa-fg-body)' }

export function SpaApptFilters({
  filters,
  setFilters,
  staffOptions,
}: {
  filters: ApptListFilters
  setFilters: (f: ApptListFilters) => void
  staffOptions: ApptStaffOption[]
}) {
  const t = spaApptI18n.useT()
  const [open, setOpen] = useState(false)
  const active =
    [filters.from, filters.to, filters.staff_id, filters.status, filters.kind, filters.q].filter(Boolean).length +
    (filters.unassigned ? 1 : 0)

  const put = (p: Partial<ApptListFilters>) => setFilters({ ...filters, ...p, page: 1 })

  return (
    <div className="rounded-[12px] border" style={{ borderColor: 'var(--spa-border)', background: 'var(--spa-surface)' }}>
      <div className="flex flex-wrap items-center gap-2 p-2">
        <Input
          value={filters.q ?? ''}
          onChange={(e) => put({ q: e.target.value })}
          placeholder={t('filter.search')}
          className="h-8 max-w-[260px] text-[12px]"
        />
        <Button variant="outline" size="sm" className="h-8" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          <SlidersHorizontal className="size-3.5" />
          {open ? t('filter.hide') : t('filter.advanced')}
          {active > 0 && <span className="spa-num ml-1 rounded-full px-1.5 text-[10px]" style={{ background: 'var(--spa-gold-fill)', color: 'var(--spa-on-gold)' }}>{active}</span>}
        </Button>
        {active > 0 && (
          <Button variant="ghost" size="sm" className="h-8 text-[12px]" onClick={() => setFilters({ page: 1, size: filters.size })}>
            {t('filter.clear')}
          </Button>
        )}
      </div>
      {open && (
        <div className="grid gap-2 border-t p-2 sm:grid-cols-2 lg:grid-cols-5" style={{ borderColor: 'var(--spa-border)' }}>
          <label className="flex flex-col gap-1 text-[11px]" style={{ color: 'var(--spa-fg-label)' }}>
            {t('filter.from')}
            <Input type="date" value={filters.from ?? ''} onChange={(e) => put({ from: e.target.value })} className="h-8 text-[12px]" />
          </label>
          <label className="flex flex-col gap-1 text-[11px]" style={{ color: 'var(--spa-fg-label)' }}>
            {t('filter.to')}
            <Input type="date" value={filters.to ?? ''} onChange={(e) => put({ to: e.target.value })} className="h-8 text-[12px]" />
          </label>
          <label className="flex flex-col gap-1 text-[11px]" style={{ color: 'var(--spa-fg-label)' }}>
            {t('filter.staff')}
            <select className={SELECT_CLASS} style={selectStyle} value={filters.staff_id ?? ''} onChange={(e) => put({ staff_id: e.target.value })}>
              <option value="">{t('filter.all')}</option>
              {staffOptions.map((s) => (
                <option key={s.id} value={s.id}>{s.full_name}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[11px]" style={{ color: 'var(--spa-fg-label)' }}>
            {t('filter.status')}
            <select className={SELECT_CLASS} style={selectStyle} value={filters.status ?? ''} onChange={(e) => put({ status: e.target.value })}>
              <option value="">{t('filter.all')}</option>
              {SPA_APPT_STATUS_ORDER.map((s) => (
                <option key={s} value={s}>{t(`status.${s}`)}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[11px]" style={{ color: 'var(--spa-fg-label)' }}>
            {t('filter.kind')}
            <select className={SELECT_CLASS} style={selectStyle} value={filters.kind ?? ''} onChange={(e) => put({ kind: e.target.value })}>
              <option value="">{t('filter.all')}</option>
              {SPA_APPT_KIND_ORDER.map((k) => (
                <option key={k} value={k}>{t(`kind.${k}`)}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-[12px]" style={{ color: 'var(--spa-fg-body)' }}>
            <input type="checkbox" checked={!!filters.unassigned} onChange={(e) => put({ unassigned: e.target.checked })} />
            {t('filter.unassigned')}
          </label>
        </div>
      )}
    </div>
  )
}

export function SpaApptTable({
  data,
  isLoading,
  error,
  onRetry,
  onOpen,
  onCreate,
  hasFilters,
  page,
  setPage,
}: {
  data?: SpaAppointmentListResult
  isLoading: boolean
  error: Error | null
  onRetry: () => void
  onOpen: (a: SpaAppointment) => void
  onCreate: () => void
  hasFilters: boolean
  page: number
  setPage: (n: number) => void
}) {
  const t = spaApptI18n.useT()

  if (isLoading) {
    // Skeleton đúng hình dạng bảng, không phải spinner giữa màn.
    return (
      <div className="space-y-1.5 rounded-[12px] border p-2" style={{ borderColor: 'var(--spa-border)' }} aria-busy>
        <span className="sr-only">{t('state.loading')}</span>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
    )
  }
  if (error) {
    return (
      <div className="rounded-[12px] border p-6 text-center" style={{ borderColor: 'var(--spa-danger)' }}>
        <TriangleAlert className="mx-auto size-6" style={{ color: 'var(--spa-danger)' }} aria-hidden />
        <p className="mt-2 text-sm font-semibold" style={{ color: 'var(--spa-fg)' }}>{t('state.errorTitle')}</p>
        <p className="mt-1 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{error.message}</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
          <RefreshCw className="size-3.5" /> {t('state.retry')}
        </Button>
      </div>
    )
  }
  const items = data?.items ?? []
  if (items.length === 0) {
    return (
      <div className="rounded-[12px] border border-dashed p-10 text-center" style={{ borderColor: 'var(--spa-border)' }}>
        <p className="text-sm font-semibold" style={{ color: 'var(--spa-fg)' }}>
          {hasFilters ? t('state.emptyFilterTitle') : t('state.emptyListTitle')}
        </p>
        <p className="mx-auto mt-1 max-w-md text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
          {hasFilters ? t('state.emptyFilterBody') : t('state.emptyListBody')}
        </p>
        {!hasFilters && (
          <Button className="mt-4" onClick={onCreate}>{t('bar.newAppointment')}</Button>
        )}
      </div>
    )
  }

  const size = data?.size ?? 50
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / size))

  return (
    <div className="rounded-[12px] border" style={{ borderColor: 'var(--spa-border)', background: 'var(--spa-surface)' }}>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-[11px]">{t('table.code')}</TableHead>
              <TableHead className="text-[11px]">{t('table.time')}</TableHead>
              <TableHead className="text-[11px]">{t('table.customer')}</TableHead>
              <TableHead className="text-[11px]">{t('table.services')}</TableHead>
              <TableHead className="text-[11px]">{t('table.staff')}</TableHead>
              <TableHead className="text-[11px]">{t('table.kind')}</TableHead>
              <TableHead className="text-[11px]">{t('table.status')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((a) => (
              <TableRow key={a.id} className="cursor-pointer" onClick={() => onOpen(a)}>
                <TableCell className="spa-num text-[12px] font-semibold">{a.code}</TableCell>
                <TableCell className="spa-num text-[12px] whitespace-nowrap">
                  {ddmmyyyy(a.start_at.slice(0, 10))} · {hhmm(a.start_at)}–{hhmm(a.end_at)}
                  <span className="ml-1 text-[10px]" style={{ color: 'var(--spa-fg-muted)' }}>
                    {t('table.minutes', { n: a.duration_min })}
                  </span>
                </TableCell>
                <TableCell className="text-[12px]">
                  {displayName(a, t('table.walkin'))}
                  {a.customer_phone && (
                    <span className="spa-num ml-1 text-[10px]" style={{ color: 'var(--spa-fg-muted)' }}>{a.customer_phone}</span>
                  )}
                </TableCell>
                <TableCell className="max-w-[240px] truncate text-[12px]">
                  {a.services.map((s) => s.service_name).filter(Boolean).join(', ') || '—'}
                </TableCell>
                <TableCell className="text-[12px]">
                  {a.staff.length > 0 ? a.staff.map((s) => s.staff_name).filter(Boolean).join(', ') : (
                    <span style={{ color: 'var(--spa-warn)' }}>{t('table.noStaff')}</span>
                  )}
                </TableCell>
                <TableCell className="text-[12px]">{t(`kind.${a.kind}`)}</TableCell>
                <TableCell><SpaApptStatusBadge status={a.status} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className="flex items-center justify-between border-t px-2 py-1.5" style={{ borderColor: 'var(--spa-border)' }}>
        <span className="spa-num text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
          {t('table.page', { page, pages })}
        </span>
        <div className="flex gap-1">
          <Button variant="ghost" size="sm" className="h-7" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label={t('bar.prevDay')}>
            <ChevronLeft className="size-3.5" />
          </Button>
          <Button variant="ghost" size="sm" className="h-7" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label={t('bar.nextDay')}>
            <ChevronRight className="size-3.5" />
          </Button>
        </div>
      </div>
    </div>
  )
}
