// Màn Dịch vụ (/spa/services). Cột đầu là Thời lượng và sửa được ngay trong dòng:
// 27/27 dịch vụ nạp từ hệ thống cũ đều thiếu thời lượng nên việc đầu tiên của chủ phòng khám là điền cột này.
import { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Loader2, Pencil, Plus } from 'lucide-react'
import { toast } from 'sonner'
import type { SpaService } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { spaCatalogI18n } from '@/i18n/spa-catalog'
import { SpaShell } from './spa-shell'
import {
  useSaveSpaDurations,
  useSpaServiceCategories,
  useSpaServices,
  type SpaServiceFilters,
} from './catalog/api'
import { SpaServiceForm } from './catalog/service-form'
import { SpaThumb } from './catalog/image-gallery'
import {
  SpaCard,
  SpaEmptyState,
  SpaErrorState,
  SpaFilteredEmptyState,
  SpaHiddenColumnsNote,
  SpaTableFrame,
  SpaTableSkeleton,
  spaFieldStyle,
  spaMoney,
  uniformColumns,
} from './catalog/ui'

const { useT } = spaCatalogI18n

export function SpaServicesPage() {
  const t = useT()
  const [filters, setFilters] = useState<SpaServiceFilters>({ page: 1, size: 100 })
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [editing, setEditing] = useState<SpaService | null>(null)
  const [formOpen, setFormOpen] = useState(false)

  const list = useSpaServices(filters)
  const categories = useSpaServiceCategories()
  const saveDurations = useSaveSpaDurations()

  const rows = list.data?.items ?? []
  const summary = list.data?.summary

  // Cột mà mọi dòng cùng một giá trị thì ẩn đi, có ghi chú ở chân bảng.
  const { hidden, notes } = useMemo(
    () =>
      uniformColumns(rows, [
        { key: 'category', label: t('common.category'), show: (r) => r.category_name ?? '—' },
        { key: 'sale', label: t('common.salePrice'), show: (r) => String(r.sale_price) },
        { key: 'status', label: t('common.status'), show: (r) => (r.status === 'active' ? t('common.active') : t('common.blocked')) },
        { key: 'bookable', label: t('svc.bookable'), show: (r) => (r.bookable ? '✓' : '—') },
      ]),
    [rows, t],
  )

  // Dòng nào người dùng đã gõ số khác số đang lưu thì nằm trong lô chờ lưu.
  const pending = useMemo(
    () =>
      Object.entries(edits)
        .map(([id, raw]) => ({ id, duration_min: Math.round(Number(raw)) }))
        .filter((r) => Number.isFinite(r.duration_min) && r.duration_min > 0)
        .filter((r) => {
          const row = rows.find((x) => x.id === r.id)
          return row ? row.needs_duration || row.duration_min !== r.duration_min : false
        }),
    [edits, rows],
  )

  const activeFilterLabels = [
    filters.q ? `“${filters.q}”` : null,
    filters.category_id ? categories.data?.find((c) => c.id === filters.category_id)?.name ?? filters.category_id : null,
    filters.needs_duration ? t('svc.onlyMissingDuration') : null,
    filters.no_category ? t('svc.onlyMissingCategory') : null,
  ].filter(Boolean) as string[]

  const clearFilters = () => setFilters({ page: 1, size: 100 })

  async function saveBatch() {
    const r = await saveDurations.mutateAsync(pending)
    setEdits({})
    if (r.saved) toast.success(t('svc.bulkDone', { n: r.saved }))
    if (r.failed) toast.error(t('svc.bulkFailed', { n: r.failed }))
  }

  const openForm = (s: SpaService | null) => {
    setEditing(s)
    setFormOpen(true)
  }

  return (
    <SpaShell title={t('svc.title')}>
      {/* Dải cảnh báo: hai con số tính trên toàn bộ bảng, không chỉ trang đang xem. */}
      {summary ? (
        <SpaCard className="mb-4">
          <div className="flex flex-wrap items-start gap-3">
            {summary.missing_duration || summary.missing_category ? (
              <AlertTriangle className="mt-0.5 size-5 shrink-0" style={{ color: 'var(--spa-warn)' }} aria-hidden />
            ) : (
              <CheckCircle2 className="mt-0.5 size-5 shrink-0" style={{ color: 'var(--spa-ok)' }} aria-hidden />
            )}
            <div className="flex-1">
              <p className="font-medium" style={{ color: 'var(--spa-fg)' }}>
                {summary.missing_duration || summary.missing_category ? t('svc.warnTitle') : t('svc.warnOk')}
              </p>
              <ul className="mt-1 space-y-1 text-sm" style={{ color: 'var(--spa-fg-body)' }}>
                {summary.missing_duration ? <li>{t('svc.warnDuration', { n: summary.missing_duration })}</li> : null}
                {summary.missing_category ? <li>{t('svc.warnCategory', { n: summary.missing_category })}</li> : null}
              </ul>
              {summary.missing_duration || summary.missing_category ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {summary.missing_duration ? (
                    <Button
                      size="sm"
                      variant={filters.needs_duration ? 'default' : 'outline'}
                      onClick={() => setFilters((f) => ({ ...f, needs_duration: !f.needs_duration, page: 1 }))}
                    >
                      {t('svc.onlyMissingDuration')}
                    </Button>
                  ) : null}
                  {summary.missing_category ? (
                    <Button
                      size="sm"
                      variant={filters.no_category ? 'default' : 'outline'}
                      onClick={() => setFilters((f) => ({ ...f, no_category: !f.no_category, page: 1 }))}
                    >
                      {t('svc.onlyMissingCategory')}
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </SpaCard>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input
          className="max-w-xs"
          style={spaFieldStyle}
          placeholder={t('common.search')}
          value={filters.q ?? ''}
          onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value, page: 1 }))}
          aria-label={t('common.search')}
        />
        <div className="flex-1" />
        {pending.length ? (
          <>
            <Button variant="ghost" size="sm" onClick={() => setEdits({})}>
              {t('svc.bulkDiscard')}
            </Button>
            <Button size="sm" onClick={() => void saveBatch()} disabled={saveDurations.isPending}>
              {saveDurations.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {t('svc.bulkSave', { n: pending.length })}
            </Button>
          </>
        ) : null}
        <Button size="sm" onClick={() => openForm(null)}>
          <Plus className="size-4" aria-hidden /> {t('svc.new')}
        </Button>
      </div>

      {list.isPending ? (
        <SpaTableSkeleton cols={6} />
      ) : list.isError ? (
        <SpaErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : rows.length === 0 && activeFilterLabels.length ? (
        <SpaFilteredEmptyState filters={activeFilterLabels.join(' · ')} onClear={clearFilters} />
      ) : rows.length === 0 ? (
        <SpaEmptyState
          title={t('svc.emptyTitle')}
          desc={t('svc.emptyDesc')}
          action={
            <Button onClick={() => openForm(null)}>
              <Plus className="size-4" aria-hidden /> {t('svc.new')}
            </Button>
          }
        />
      ) : (
        <SpaTableFrame>
          <Table>
            <TableHeader>
              <TableRow style={{ background: 'var(--spa-surface-2)' }}>
                <TableHead className="w-44">{t('svc.duration')}</TableHead>
                <TableHead>{t('common.name')}</TableHead>
                <TableHead className="w-28">{t('common.code')}</TableHead>
                {hidden.category ? null : <TableHead className="w-44">{t('common.category')}</TableHead>}
                <TableHead className="w-32 text-right">{t('common.price')}</TableHead>
                {hidden.sale ? null : <TableHead className="w-32 text-right">{t('common.salePrice')}</TableHead>}
                {hidden.status ? null : <TableHead className="w-28">{t('common.status')}</TableHead>}
                {hidden.bookable ? null : <TableHead className="w-28">{t('svc.bookable')}</TableHead>}
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((s) => {
                const value = edits[s.id] ?? (s.needs_duration ? '' : String(s.duration_min))
                return (
                  <TableRow key={s.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Input
                          className="spa-num h-8 w-20"
                          style={spaFieldStyle}
                          inputMode="numeric"
                          placeholder="0"
                          aria-label={`${t('svc.durationShort')} — ${s.name}`}
                          value={value}
                          onChange={(e) => setEdits((m) => ({ ...m, [s.id]: e.target.value }))}
                        />
                        <span className="text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
                          {t('common.minutes')}
                        </span>
                        {s.needs_duration ? (
                          <Badge variant="destructive" title={t('svc.needsDurationHint')}>
                            <AlertTriangle className="size-3" aria-hidden /> {t('svc.needsDuration')}
                          </Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell style={{ color: 'var(--spa-fg)' }}>
                      <span className="flex items-center gap-2.5">
                        <SpaThumb url={s.cover_url} name={s.name} />
                        <span className="min-w-0">
                          <span className="block">{s.name}</span>
                          {(s.image_count ?? 0) > 1 ? (
                            <span className="block text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
                              {t('img.count', { n: s.image_count ?? 0 })}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="spa-num text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
                      {s.code}
                    </TableCell>
                    {hidden.category ? null : (
                      <TableCell>
                        {s.category_name ?? (
                          <span style={{ color: 'var(--spa-warn)' }}>{t('svc.onlyMissingCategory')}</span>
                        )}
                      </TableCell>
                    )}
                    <TableCell className="spa-num text-right">{spaMoney(s.price)}</TableCell>
                    {hidden.sale ? null : (
                      <TableCell className="spa-num text-right">{s.sale_price ? spaMoney(s.sale_price) : '—'}</TableCell>
                    )}
                    {hidden.status ? null : (
                      <TableCell>
                        <Badge variant={s.status === 'active' ? 'secondary' : 'outline'}>
                          {s.status === 'active' ? t('common.active') : t('common.blocked')}
                        </Badge>
                      </TableCell>
                    )}
                    {hidden.bookable ? null : <TableCell>{s.bookable ? '✓' : '—'}</TableCell>}
                    <TableCell>
                      <Button variant="ghost" size="icon" aria-label={t('svc.formEdit')} onClick={() => openForm(s)}>
                        <Pencil className="size-4" aria-hidden />
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <div className="border-t" style={{ borderColor: 'var(--spa-border-sub)' }}>
            <p className="px-3 pt-2 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
              {t('svc.inlineHint')}
            </p>
            <SpaHiddenColumnsNote notes={notes} />
            <p className="px-3 pb-2 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
              {t('common.page', { page: filters.page ?? 1, total: list.data?.total ?? rows.length })}
            </p>
          </div>
        </SpaTableFrame>
      )}

      <SpaServiceForm open={formOpen} service={editing} onOpenChange={setFormOpen} />
    </SpaShell>
  )
}
