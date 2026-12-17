// Màn Đội ngũ (/spa/staff): bảng nhân viên 6 cột + khối "vai trò nào đã có người".
// Một hành động chính duy nhất là "Thêm nhân viên"; form 21 trường nằm ở panel riêng, không nhồi vào màn này.
import { useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import type { SpaStaff, SpaStaffDetail } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { spaTeamI18n } from '@/i18n/spa-team'
import { SpaShell } from './spa-shell'
import { useRoles, useStaff, useStaffList, useUnlinkGoogle } from './team/api'
import { SpaStaffFormPanel } from './team/staff-form'
import { EmptyState, ErrorState, OnOff, TableSkeleton, card, cardStyle, dmy, label as labelStyle, muted } from './team/ui'

export function SpaStaffPage() {
  const t = spaTeamI18n.useT()
  const [q, setQ] = useState('')
  const [roleId, setRoleId] = useState('')
  const [status, setStatus] = useState<'active' | 'blocked' | ''>('')
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  const list = useStaffList({ q: q.trim() || undefined, role_id: roleId || undefined, status: status || undefined })
  const roles = useRoles()
  const editing = useStaff(formOpen ? editingId : null)

  const items = list.data?.items ?? []
  const coverage = list.data?.role_coverage ?? []
  const hasFilter = !!(q.trim() || roleId || status)

  const filterNames = useMemo(() => {
    const out: string[] = []
    if (q.trim()) out.push(`"${q.trim()}"`)
    if (roleId) out.push(coverage.find((r) => r.id === roleId)?.name ?? roleId)
    if (status) out.push(status === 'active' ? t('staff.state.active') : t('staff.state.blocked'))
    return out.join(', ')
  }, [q, roleId, status, coverage, t])

  const openNew = () => {
    setEditingId(null)
    setFormOpen(true)
  }
  const openEdit = (id: string) => {
    setEditingId(id)
    setFormOpen(true)
  }
  const clearFilters = () => {
    setQ('')
    setRoleId('')
    setStatus('')
  }

  const emptyRoles = coverage.filter((r) => r.staff_count === 0)

  return (
    <SpaShell title={t('staff.title')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-prose text-sm" style={muted}>{t('staff.subtitle')}</p>
        <Button onClick={openNew}>
          <Plus className="size-4" /> {t('staff.add')}
        </Button>
      </div>

      {/* vai trò nào đã có người — đếm từ dữ liệu thật */}
      <section data-spa-panel className={`${card} mt-4`} style={cardStyle}>
        <h2 className="font-semibold" style={{ color: 'var(--spa-fg)' }}>{t('coverage.title')}</h2>
        <p className="mt-0.5 text-xs" style={muted}>{t('coverage.body')}</p>
        {list.isLoading ? (
          <div className="mt-3 h-6 w-2/3 animate-pulse rounded" style={{ background: 'var(--spa-surface-2)' }} />
        ) : (
          <>
            <div className="mt-3 flex flex-wrap gap-2">
              {coverage.map((r) => (
                <span
                  key={r.id}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs"
                  style={{
                    borderColor: r.staff_count ? 'var(--spa-border)' : 'var(--spa-warn)',
                    color: r.staff_count ? 'var(--spa-fg-body)' : 'var(--spa-warn)',
                    background: 'var(--spa-surface-2)',
                  }}
                >
                  {r.staff_count ? '●' : '○'} {r.name}
                  <span className="spa-num" style={muted}>
                    {r.staff_count ? t('common.people', { n: r.staff_count }) : t('coverage.empty')}
                  </span>
                </span>
              ))}
            </div>
            <p className="mt-3 max-w-prose text-xs" style={{ color: emptyRoles.length ? 'var(--spa-warn)' : 'var(--spa-ok)' }}>
              {emptyRoles.length
                ? t('coverage.gap', { roles: emptyRoles.map((r) => r.name).join(', ') })
                : t('coverage.full')}
            </p>
          </>
        )}
      </section>

      {/* bộ lọc */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2 size-4" style={muted} />
          <Input
            className="w-64 pl-8"
            placeholder={t('common.search')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <button
          type="button"
          onClick={() => setRoleId('')}
          aria-pressed={!roleId}
          className="rounded-full border px-3 py-1 text-xs"
          style={{ borderColor: roleId ? 'var(--spa-border)' : 'var(--spa-gold)', color: roleId ? 'var(--spa-fg-muted)' : 'var(--spa-gold)' }}
        >
          {t('common.all')}
        </button>
        {(roles.data?.items ?? []).filter((r) => r.kind !== 'khach_hang').map((r) => (
          <button
            key={r.id}
            type="button"
            aria-pressed={roleId === r.id}
            onClick={() => setRoleId(roleId === r.id ? '' : r.id)}
            className="rounded-full border px-3 py-1 text-xs"
            style={{
              borderColor: roleId === r.id ? 'var(--spa-gold)' : 'var(--spa-border)',
              color: roleId === r.id ? 'var(--spa-gold)' : 'var(--spa-fg-body)',
            }}
          >
            {r.name}
          </button>
        ))}
        <select
          className="h-8 rounded-md border bg-transparent px-2 text-xs"
          style={{ borderColor: 'var(--spa-border)', color: 'var(--spa-fg-body)' }}
          value={status}
          onChange={(e) => setStatus(e.target.value as 'active' | 'blocked' | '')}
        >
          <option value="">{t('common.all')}</option>
          <option value="active">{t('staff.state.active')}</option>
          <option value="blocked">{t('staff.state.blocked')}</option>
        </select>
      </div>

      {/* bảng */}
      <div className="mt-3">
        {list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : (
          <div className="overflow-x-auto rounded-[var(--spa-radius)] border" style={{ borderColor: 'var(--spa-border)' }}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('staff.col.person')}</TableHead>
                  <TableHead>{t('staff.col.contact')}</TableHead>
                  <TableHead>{t('staff.col.roles')}</TableHead>
                  <TableHead>{t('staff.col.branch')}</TableHead>
                  <TableHead>{t('staff.col.state')}</TableHead>
                  <TableHead className="text-right">{t('staff.profile')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.isLoading ? <TableSkeleton rows={6} cols={6} /> : null}
                {!list.isLoading && items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="p-0">
                      {hasFilter ? (
                        <EmptyState
                          title={t('staff.emptyFilter.title')}
                          body={t('staff.emptyFilter.body', { filters: filterNames })}
                          action={<Button variant="outline" onClick={clearFilters}>{t('common.clearFilter')}</Button>}
                        />
                      ) : (
                        <EmptyState
                          title={t('staff.empty.title')}
                          body={t('staff.empty.body')}
                          action={<Button onClick={openNew}><Plus className="size-4" /> {t('staff.add')}</Button>}
                        />
                      )}
                    </TableCell>
                  </TableRow>
                ) : null}
                {items.map((s) => (
                  <StaffRow key={s.id} s={s} onOpen={() => openEdit(s.id)} />
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <SpaStaffFormPanel
        open={formOpen}
        onOpenChange={setFormOpen}
        roles={roles.data?.items ?? []}
        editing={(editingId ? (editing.data as SpaStaffDetail | undefined) : undefined) ?? null}
      />
    </SpaShell>
  )
}

/** Một hàng nhân viên. Hai cột bật/tắt của hệ thống cũ (đăng nhập, cho đặt lịch) gom vào một ô trạng thái. */
function StaffRow({ s, onOpen }: { s: SpaStaff; onOpen: () => void }) {
  const t = spaTeamI18n.useT()
  const blocked = s.status === 'blocked'
  const unlink = useUnlinkGoogle()
  const onUnlink = () => {
    if (!window.confirm(t('staff.google.confirm', { name: s.full_name }))) return
    unlink.mutate(s.id, {
      onSuccess: () => toast.success(t('staff.google.unlinked')),
      onError: (e) => toast.error(e.message),
    })
  }
  return (
    <TableRow>
      <TableCell>
        <div style={{ color: 'var(--spa-fg)' }}>{s.full_name}</div>
        <div className="spa-num text-xs" style={muted}>
          {s.code}
          {s.nickname ? ` · ${s.nickname}` : ''}
        </div>
      </TableCell>
      <TableCell>
        <div className="spa-num text-sm" style={{ color: 'var(--spa-fg-body)' }}>{s.phone}</div>
        <div className="text-xs" style={muted}>{s.email}</div>
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap gap-1">
          {(s.roles ?? []).length === 0 ? (
            <span className="text-xs" style={{ color: 'var(--spa-warn)' }}>— {t('coverage.empty')}</span>
          ) : (
            (s.roles ?? []).map((r) => (
              <span
                key={r.id}
                className="rounded-full border px-2 py-0.5 text-[11px]"
                style={{ borderColor: 'var(--spa-border)', color: 'var(--spa-fg-body)' }}
              >
                {r.name}
              </span>
            ))
          )}
        </div>
      </TableCell>
      <TableCell>
        <div className="text-sm" style={{ color: 'var(--spa-fg-body)' }}>{s.branch_name ?? '—'}</div>
        <div className="spa-num text-xs" style={muted}>{dmy(s.joined_at)}</div>
      </TableCell>
      <TableCell>
        {/* chữ + hình, không chỉ màu */}
        <div className="flex flex-col gap-1">
          <span className="text-xs" style={{ color: blocked ? 'var(--spa-danger)' : 'var(--spa-ok)' }}>
            {blocked ? `✕ ${t('staff.state.blocked')}` : `✓ ${t('staff.state.active')}`}
          </span>
          <span className="flex flex-wrap items-center gap-1 text-[11px]" style={labelStyle}>
            <OnOff on={s.can_login === 1} size="sm" />
            {s.can_login === 1 ? t('staff.state.login') : t('staff.state.noLogin')}
          </span>
          <span className="flex flex-wrap items-center gap-1 text-[11px]" style={labelStyle}>
            <OnOff on={s.bookable === 1} size="sm" />
            {s.bookable === 1 ? t('staff.state.bookable') : t('staff.state.notBookable')}
          </span>
          {/* Đăng nhập Google (Better Auth): liên kết tự ghi lần đầu nhân viên đăng nhập bằng email trong hồ sơ. */}
          {s.google_email ? (
            <span className="flex flex-wrap items-center gap-1 text-[11px]" style={{ color: 'var(--spa-ok)' }}>
              G ✓ {t('staff.google.linked', { email: s.google_email })}
              <button type="button" className="underline" style={labelStyle} disabled={unlink.isPending} onClick={onUnlink}>
                {t('staff.google.unlink')}
              </button>
            </span>
          ) : s.can_login === 1 ? (
            <span className="text-[11px]" style={labelStyle}>G – {t('staff.google.none')}</span>
          ) : null}
          {s.can_login === 1 && s.has_login === false && !s.google_email ? (
            <span className="text-[11px]" style={{ color: 'var(--spa-warn)' }}>⚠ {t('staff.state.noPassword')}</span>
          ) : null}
        </div>
      </TableCell>
      <TableCell className="text-right">
        <Button variant="outline" size="sm" onClick={onOpen}>{t('staff.profile')}</Button>
      </TableCell>
    </TableRow>
  )
}
