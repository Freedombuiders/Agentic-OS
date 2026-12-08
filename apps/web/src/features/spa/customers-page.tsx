// Lenxy SMP — màn Khách hàng (artboard KhachHang-DanhSach, route /spa/customers).
// Cột đầu là VIỆC CẦN LÀM chứ không phải tên: mở màn ra là biết hôm nay gọi ai.
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Plus, Search } from 'lucide-react'
import type { SpaCustomer, SpaCustomerListItem, SpaCustomerListQuery } from '@aios/shared'
import { spaCustomerI18n } from '@/i18n/spa-customer'
import { SpaShell } from './spa-shell'
import { useSpaCustomerMeta, useSpaCustomers } from './customer/api'
import { SpaCustomerFormSheet } from './customer/customer-form'
import {
  SpaButton,
  SpaCard,
  SpaEmpty,
  SpaErrorBox,
  SpaInput,
  SpaLabel,
  SpaPill,
  SpaSelect,
  SpaTableSkeleton,
  SpaTodoCell,
  spaDate,
  spaDaysSince,
  spaMoney,
} from './customer/ui'

/** Chip phân khúc: mỗi chip là một bộ lọc dựng sẵn theo đúng việc phòng khám hay làm. */
type Segment = 'all' | 'debt' | 'stale' | 'card' | 'new'
const SEGMENTS = [
  { id: 'all', labelKey: 'seg.all', query: {} },
  { id: 'debt', labelKey: 'seg.debt', query: { has_debt: true } },
  { id: 'stale', labelKey: 'seg.stale', query: { no_visit_days: 90 } },
  { id: 'card', labelKey: 'seg.card', query: { has_active_card: true } },
  { id: 'new', labelKey: 'seg.new', query: { new_days: 30 } },
] as const satisfies ReadonlyArray<{ id: Segment; labelKey: 'seg.all' | 'seg.debt' | 'seg.stale' | 'seg.card' | 'seg.new'; query: Partial<SpaCustomerListQuery> }>

const segmentOf = (id: Segment) => SEGMENTS.find((s) => s.id === id)!

const PAGE_SIZE = 20

export function SpaCustomersPage() {
  const t = spaCustomerI18n.useT()
  const navigate = useNavigate()
  const meta = useSpaCustomerMeta()

  const [segment, setSegment] = useState<Segment>('all')
  const [q, setQ] = useState('')
  const [groupId, setGroupId] = useState('')
  const [sourceId, setSourceId] = useState('')
  const [ownerId, setOwnerId] = useState('')
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)

  const query = useMemo<SpaCustomerListQuery>(
    () => ({
      ...segmentOf(segment).query,
      q: q.trim() || undefined,
      group_id: groupId || undefined,
      source_id: sourceId || undefined,
      owner_staff_id: ownerId || undefined,
      page,
      size: PAGE_SIZE,
    }),
    [segment, q, groupId, sourceId, ownerId, page],
  )

  const list = useSpaCustomers(query)
  const items = list.data?.items ?? []
  const total = list.data?.total ?? 0

  // Có đang lọc gì không — để phân biệt "rỗng lần đầu" với "rỗng do bộ lọc".
  const activeFilters = useMemo(() => {
    const names: string[] = []
    if (segment !== 'all') names.push(t(segmentOf(segment).labelKey))
    if (q.trim()) names.push(`"${q.trim()}"`)
    if (groupId) names.push(meta.data?.groups.find((g) => g.id === groupId)?.name ?? t('filter.group'))
    if (sourceId) names.push(meta.data?.sources.find((s) => s.id === sourceId)?.name ?? t('filter.source'))
    if (ownerId) names.push(meta.data?.staff.find((s) => s.id === ownerId)?.full_name ?? t('filter.owner'))
    return names
  }, [segment, q, groupId, sourceId, ownerId, meta.data, t])

  const resetFilters = () => {
    setSegment('all'); setQ(''); setGroupId(''); setSourceId(''); setOwnerId(''); setPage(1)
  }
  const onFilterChange = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPage(1) }

  const openCustomer = (c: SpaCustomer | SpaCustomerListItem) => navigate(`/spa/customers/${c.id}`)

  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <SpaShell title={t('page.list.title')}>
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="max-w-xl text-[13px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('page.list.desc')}</p>
          <SpaButton onClick={() => setFormOpen(true)}>
            <Plus className="size-4" aria-hidden />
            {t('form.new')}
          </SpaButton>
        </div>

        {/* Chip phân khúc */}
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('seg.all')}>
          {SEGMENTS.map((seg) => {
            const on = segment === seg.id
            return (
              <button
                key={seg.id}
                type="button"
                aria-pressed={on}
                onClick={() => { setSegment(seg.id); setPage(1) }}
                className="rounded-full border px-3 py-1 text-[12px] font-medium"
                style={{
                  borderColor: on ? 'var(--spa-gold)' : 'var(--spa-border)',
                  color: on ? 'var(--spa-gold)' : 'var(--spa-fg-body)',
                  background: on ? 'color-mix(in srgb, var(--spa-gold) 10%, transparent)' : 'transparent',
                }}
              >
                {t(seg.labelKey)}
              </button>
            )
          })}
        </div>

        {/* Bộ lọc */}
        <SpaCard className="flex flex-wrap items-end gap-3 p-3">
          <div className="min-w-[220px] flex-1">
            <label htmlFor="spa-cus-q" className="mb-1 block"><SpaLabel>{t('filter.search')}</SpaLabel></label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" aria-hidden style={{ color: 'var(--spa-fg-muted)' }} />
              <SpaInput
                id="spa-cus-q"
                value={q}
                onChange={(e) => onFilterChange(setQ)(e.target.value)}
                placeholder={t('filter.search')}
                className="pl-8"
              />
            </div>
          </div>
          <div className="w-[170px]">
            <label htmlFor="spa-cus-group" className="mb-1 block"><SpaLabel>{t('filter.group')}</SpaLabel></label>
            <SpaSelect id="spa-cus-group" value={groupId} onChange={(e) => onFilterChange(setGroupId)(e.target.value)}>
              <option value="">{t('filter.allGroups')}</option>
              {meta.data?.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </SpaSelect>
          </div>
          <div className="w-[170px]">
            <label htmlFor="spa-cus-source" className="mb-1 block"><SpaLabel>{t('filter.source')}</SpaLabel></label>
            <SpaSelect id="spa-cus-source" value={sourceId} onChange={(e) => onFilterChange(setSourceId)(e.target.value)}>
              <option value="">{t('filter.allSources')}</option>
              {meta.data?.sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </SpaSelect>
          </div>
          <div className="w-[180px]">
            <label htmlFor="spa-cus-owner" className="mb-1 block"><SpaLabel>{t('filter.owner')}</SpaLabel></label>
            <SpaSelect id="spa-cus-owner" value={ownerId} onChange={(e) => onFilterChange(setOwnerId)(e.target.value)}>
              <option value="">{t('filter.allOwners')}</option>
              {meta.data?.staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
            </SpaSelect>
          </div>
          {activeFilters.length > 0 ? (
            <SpaButton variant="outline" onClick={resetFilters}>{t('filter.clear')}</SpaButton>
          ) : null}
        </SpaCard>

        {/* Bảng + 4 trạng thái */}
        {list.isError ? (
          <SpaErrorBox
            title={t('state.error.title')}
            message={list.error instanceof Error ? list.error.message : undefined}
            onRetry={() => void list.refetch()}
            retryLabel={t('state.error.retry')}
          />
        ) : list.isLoading ? (
          <SpaCard className="p-0"><SpaTableSkeleton rows={8} cols={6} /></SpaCard>
        ) : items.length === 0 ? (
          activeFilters.length > 0 ? (
            <SpaEmpty
              title={t('state.filtered.title')}
              body={t('state.filtered.body', { filters: activeFilters.join(' · ') })}
              action={<SpaButton variant="outline" onClick={resetFilters}>{t('filter.clear')}</SpaButton>}
            />
          ) : (
            <SpaEmpty
              title={t('state.empty.title')}
              body={t('state.empty.body')}
              action={<SpaButton onClick={() => setFormOpen(true)}><Plus className="size-4" aria-hidden />{t('form.new')}</SpaButton>}
            />
          )
        ) : (
          <SpaCard className="overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-left text-[13px]">
                <thead>
                  <tr style={{ background: 'var(--spa-surface-2)' }}>
                    {[t('todo.column'), t('col.customer'), t('col.debt'), t('col.lastVisit'), t('col.spend'), t('col.cards')].map((h, i) => (
                      <th
                        key={h}
                        scope="col"
                        className={`px-3 py-2.5 text-[11px] font-medium tracking-wide uppercase ${i >= 2 && i !== 3 ? 'text-right' : ''}`}
                        style={{ color: 'var(--spa-fg-label)' }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map((c) => {
                    const days = spaDaysSince(c.last_visit_at)
                    const hint =
                      c.todo === 'thu_no'
                        ? t('todo.thu_no.hint', { amount: spaMoney(c.debt) })
                        : c.todo === 'moi_quay_lai'
                          ? t('todo.moi_quay_lai.hint', { days: days ?? 0 })
                          : t('todo.chua_toi_han.hint')
                    return (
                      <tr
                        key={c.id}
                        tabIndex={0}
                        role="link"
                        onClick={() => openCustomer(c)}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCustomer(c) } }}
                        className="cursor-pointer border-t outline-none focus-visible:ring-1"
                        style={{ borderColor: 'var(--spa-border-sub)' }}
                      >
                        <td className="px-3 py-2.5 align-top"><SpaTodoCell todo={c.todo} hint={hint} /></td>
                        <td className="px-3 py-2.5 align-top">
                          <div className="font-medium" style={{ color: 'var(--spa-fg)' }}>{c.full_name}</div>
                          <div className="spa-num text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
                            {c.code} · {c.phone}
                          </div>
                          {c.group_name ? <div className="mt-1"><SpaPill>{c.group_name}</SpaPill></div> : null}
                        </td>
                        <td className="spa-num px-3 py-2.5 text-right align-top" style={{ color: c.debt > 0 ? 'var(--spa-warn)' : 'var(--spa-fg-muted)' }}>
                          {c.debt > 0 ? spaMoney(c.debt) : '—'}
                        </td>
                        <td className="px-3 py-2.5 align-top" style={{ color: 'var(--spa-fg-body)' }}>
                          {c.last_visit_at ? (
                            <>
                              <div className="spa-num">{spaDate(c.last_visit_at)}</div>
                              <div className="text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
                                {days === 0 ? t('common.today') : t('common.days', { n: days ?? 0 })}
                              </div>
                            </>
                          ) : (
                            <span style={{ color: 'var(--spa-fg-muted)' }}>{t('common.never')}</span>
                          )}
                        </td>
                        <td className="spa-num px-3 py-2.5 text-right align-top" style={{ color: 'var(--spa-fg)' }}>{spaMoney(c.total_spend)}</td>
                        <td className="spa-num px-3 py-2.5 text-right align-top" style={{ color: c.active_card_count > 0 ? 'var(--spa-fg)' : 'var(--spa-fg-muted)' }}>
                          {c.active_card_count || '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Phân trang */}
            <div className="flex items-center justify-between border-t px-3 py-2.5" style={{ borderColor: 'var(--spa-border-sub)' }}>
              <span className="spa-num text-[12px]" style={{ color: 'var(--spa-fg-muted)' }}>
                {t('page.count', { from: (page - 1) * PAGE_SIZE + 1, to: Math.min(page * PAGE_SIZE, total), total })}
              </span>
              <div className="flex gap-2">
                <SpaButton variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>{t('page.prev')}</SpaButton>
                <SpaButton variant="outline" disabled={page >= lastPage} onClick={() => setPage((p) => p + 1)}>{t('page.next')}</SpaButton>
              </div>
            </div>
          </SpaCard>
        )}
      </div>

      <SpaCustomerFormSheet
        open={formOpen}
        onOpenChange={setFormOpen}
        onSaved={(c) => openCustomer(c)}
        onOpenDuplicate={(c) => openCustomer(c)}
      />
    </SpaShell>
  )
}
