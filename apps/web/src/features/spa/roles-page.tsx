// Màn Nhóm quyền (/spa/roles). Ba lớp duyệt quyền, xem permission-editor.tsx.
// Mọi thay đổi gom vào một bản nháp trong bộ nhớ rồi áp dụng một lần qua AlertDialog nói rõ ảnh hưởng mấy người.
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Loader2, ShieldCheck } from 'lucide-react'
import type { SpaPermGroup, SpaRole } from '@aios/shared'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { spaTeamI18n } from '@/i18n/spa-team'
import { SpaShell } from './spa-shell'
import { SpaApiError, usePermissionTree, useSetRolePermissions } from './team/api'
import { GroupChips, LevelPicker, SensitiveMatrix } from './team/permission-editor'
import { BlockSkeleton, EmptyState, ErrorState, card, cardStyle, label as labelStyle, muted } from './team/ui'

type Draft = Record<string, Set<string>>

const toDraft = (matrix: Record<string, string[]>, roles: SpaRole[]): Draft => {
  const d: Draft = {}
  for (const r of roles) d[r.id] = new Set(matrix[r.id] ?? [])
  return d
}

export function SpaRolesPage() {
  const t = spaTeamI18n.useT()
  const tree = usePermissionTree()
  const save = useSetRolePermissions()
  const [draft, setDraft] = useState<Draft>({})
  const [roleId, setRoleId] = useState<string>('')
  const [confirming, setConfirming] = useState(false)

  // Nạp lại bản nháp mỗi khi dữ liệu máy chủ đổi (sau khi lưu, hoặc lần tải đầu).
  useEffect(() => {
    if (!tree.data) return
    setDraft(toDraft(tree.data.matrix, tree.data.roles))
    setRoleId((cur) => cur || (tree.data.roles.find((r) => r.kind !== 'khach_hang')?.id ?? ''))
  }, [tree.data])

  const roles = tree.data?.roles ?? []
  const loginRoles = useMemo(() => roles.filter((r) => r.kind !== 'khach_hang'), [roles])
  const role = roles.find((r) => r.id === roleId) ?? null
  const on = draft[roleId] ?? new Set<string>()
  const isCustomerTier = role?.kind === 'khach_hang'
  const canEdit = !!role && !isCustomerTier

  const groups = tree.data?.groups ?? []
  const levelGroups = groups.filter((g) => ['order', 'customer', 'card', 'report'].includes(g.key))
  const restGroups = groups.filter((g) => !levelGroups.some((x) => x.key === g.key))

  // Nhóm nào đã đổi so với máy chủ, và đổi những gì.
  const changes = useMemo(() => {
    if (!tree.data) return []
    return roles
      .map((r) => {
        const before = new Set(tree.data!.matrix[r.id] ?? [])
        const after = draft[r.id] ?? new Set<string>()
        const added = [...after].filter((k) => !before.has(k))
        const removed = [...before].filter((k) => !after.has(k))
        return { role: r, added, removed, keys: [...after] }
      })
      .filter((c) => c.added.length || c.removed.length)
  }, [draft, roles, tree.data])

  const setKey = (key: string, value: boolean) => {
    if (!canEdit) return
    setDraft((p) => {
      const next = new Set(p[roleId] ?? [])
      if (value) next.add(key)
      else next.delete(key)
      return { ...p, [roleId]: next }
    })
  }

  const pickLevel = (keys: string[], groupKeys: string[]) => {
    if (!canEdit) return
    setDraft((p) => {
      const next = new Set(p[roleId] ?? [])
      for (const k of groupKeys) next.delete(k)
      for (const k of keys) next.add(k)
      return { ...p, [roleId]: next }
    })
  }

  const toggleCell = (rid: string, key: string) => {
    const target = roles.find((r) => r.id === rid)
    if (!target || target.kind === 'khach_hang') return
    setDraft((p) => {
      const next = new Set(p[rid] ?? [])
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return { ...p, [rid]: next }
    })
  }

  async function apply() {
    setConfirming(false)
    let okCount = 0
    for (const c of changes) {
      try {
        await save.mutateAsync({ roleId: c.role.id, keys: c.keys })
        okCount += 1
      } catch (e) {
        const err = e as SpaApiError
        toast.error(err.status === 403 ? t('save.noPerm') : err.message)
        return
      }
    }
    if (okCount) toast.success(t('save.done'))
    else toast.info(t('save.none'))
  }

  if (tree.isLoading) {
    return (
      <SpaShell title={t('roles.title')}>
        <div className="space-y-3">
          <BlockSkeleton lines={2} />
          <div className={card} style={cardStyle}><BlockSkeleton lines={4} /></div>
          <div className={card} style={cardStyle}><BlockSkeleton lines={6} /></div>
        </div>
      </SpaShell>
    )
  }
  if (tree.isError) {
    return (
      <SpaShell title={t('roles.title')}>
        <ErrorState error={tree.error} onRetry={() => void tree.refetch()} />
      </SpaShell>
    )
  }
  if (!groups.length) {
    return (
      <SpaShell title={t('roles.title')}>
        <EmptyState
          title={t('error.title')}
          body="Danh mục quyền đang trống. Chạy migration 067_spa_team.sql để nạp bộ quyền mặc định."
        />
      </SpaShell>
    )
  }

  const onCount = on.size
  const total = tree.data?.total ?? 0

  return (
    <SpaShell title={t('roles.title')}>
      <p className="max-w-prose text-sm" style={muted}>{t('roles.subtitle')}</p>

      {/* chọn nhóm đang sửa */}
      <div className="mt-4">
        <p className="mb-2 text-xs font-medium uppercase" style={labelStyle}>{t('roles.pick')}</p>
        <div className="flex flex-wrap gap-2">
          {roles.map((r) => {
            const active = r.id === roleId
            const dirty = changes.some((c) => c.role.id === r.id)
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={active}
                onClick={() => setRoleId(r.id)}
                className="rounded-full border px-3 py-1 text-xs"
                style={{
                  borderColor: active ? 'var(--spa-gold)' : 'var(--spa-border)',
                  color: active ? 'var(--spa-gold)' : 'var(--spa-fg-body)',
                  background: active ? 'color-mix(in srgb, var(--spa-gold) 12%, transparent)' : 'var(--spa-surface-2)',
                }}
              >
                {r.name}
                <span className="spa-num ml-1" style={muted}>{(draft[r.id]?.size ?? 0)}</span>
                {dirty ? <span className="ml-1" style={{ color: 'var(--spa-warn)' }}>• đã sửa</span> : null}
              </button>
            )
          })}
        </div>
      </div>

      {role ? (
        <div className="mt-3 flex items-center gap-2 text-xs" style={muted}>
          <ShieldCheck className="size-4" />
          <span>{t(`roles.kind.${role.kind}` as 'roles.kind.quan_tri')}</span>
          <span>·</span>
          <span className="spa-num">{t('roles.summary', { on: onCount, total, staff: role.staff_count ?? 0 })}</span>
        </div>
      ) : null}

      {isCustomerTier ? (
        <div className="mt-4">
          <EmptyState title={role?.name ?? ''} body={t('roles.customerNote')} />
        </div>
      ) : null}

      {/* lớp 1 */}
      <section className="mt-5">
        <h2 className="text-sm font-semibold" style={{ color: 'var(--spa-fg)' }}>{t('layer1.title')}</h2>
        <p className="mt-0.5 max-w-prose text-xs" style={muted}>{t('layer1.body')}</p>
        <div className="mt-3 grid gap-3">
          {levelGroups.map((g: SpaPermGroup) => (
            <LevelPicker key={g.key} group={g} on={on} canEdit={canEdit} onPick={pickLevel} />
          ))}
        </div>
      </section>

      {/* lớp 2 */}
      <section className="mt-5">
        <SensitiveMatrix
          perms={tree.data?.sensitive ?? []}
          roles={loginRoles}
          draft={draft}
          canEdit={!!tree.data}
          onToggle={toggleCell}
        />
      </section>

      {/* lớp 3 */}
      <section className="mt-5">
        <GroupChips groups={restGroups} on={on} canEdit={canEdit} onSet={setKey} />
      </section>

      {/* thanh lưu */}
      {changes.length ? (
        <div
          className="sticky bottom-3 z-20 mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[var(--spa-radius)] border p-3"
          style={{ background: 'var(--spa-surface-2)', borderColor: 'var(--spa-gold)' }}
        >
          <span className="text-sm" style={{ color: 'var(--spa-fg)' }}>
            {t('save.bar', { roles: changes.length })}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => tree.data && setDraft(toDraft(tree.data.matrix, tree.data.roles))}
              disabled={save.isPending}
            >
              {t('save.discard')}
            </Button>
            <Button onClick={() => setConfirming(true)} disabled={save.isPending}>
              {save.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              {t('common.save')}
            </Button>
          </div>
        </div>
      ) : null}

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('save.confirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div>
                <ul className="mt-1 space-y-1 text-sm">
                  {changes.map((c) => (
                    <li key={c.role.id}>
                      {t('save.confirmLine', {
                        role: c.role.name,
                        added: c.added.length,
                        removed: c.removed.length,
                        staff: c.role.staff_count ?? 0,
                      })}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs">{t('save.confirmFoot')}</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void apply()}>{t('save.apply')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SpaShell>
  )
}
