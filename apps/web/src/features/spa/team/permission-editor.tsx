// Ba lớp duyệt quyền, thay cho bãi hơn 400 ô tích của hệ thống cũ:
//   1. Mức luỹ tiến cho các mảng lớn — số cộng dồn của mức cuối luôn bằng tổng số quyền trong mảng.
//   2. Ma trận quyền nhạy cảm × nhóm người dùng — phần đáng soi bằng mắt.
//   3. Các mảng còn lại thu gọn thành dải chip, mở ra mới hiện ô tích chi tiết.
// Bật/tắt phân biệt bằng chữ + hình (OnOff), không chỉ bằng màu.
import { useState } from 'react'
import { ChevronDown, ChevronRight, ShieldAlert } from 'lucide-react'
import { SPA_PERM_LEVELS, type SpaPermGroup, type SpaPermission, type SpaRole } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { spaTeamI18n } from '@/i18n/spa-team'
import { OnOff, card, cardStyle, label as labelStyle, muted } from './ui'

export interface LevelView {
  id: string
  label: string
  hint: string
  /** Khoá quyền riêng của mức này (không gồm mức trước). */
  keys: string[]
  /** Tổng số quyền khi chọn tới mức này. */
  cumulative: number
}

/**
 * Dựng mức luỹ tiến cho một nhóm. Mức cuối nhận **toàn bộ khoá còn lại** của nhóm,
 * nên `cumulative` của mức cuối luôn bằng `group.items.length`.
 */
export function levelsOf(group: SpaPermGroup): LevelView[] {
  const defs = SPA_PERM_LEVELS[group.key]
  if (!defs) return []
  const all = group.items.map((i) => i.key)
  const seen: string[] = []
  return defs.map((d, i) => {
    const own =
      i === defs.length - 1
        ? all.filter((k) => !seen.includes(k))
        : d.keys.filter((k) => all.includes(k) && !seen.includes(k))
    seen.push(...own)
    return { id: d.id, label: d.label, hint: d.hint, keys: own, cumulative: seen.length }
  })
}

/** Mức đang khớp với bộ quyền hiện tại; -1 = tuỳ chỉnh, không khớp mức nào. */
export function matchedLevel(levels: LevelView[], group: SpaPermGroup, on: Set<string>): number {
  const inGroup = group.items.filter((i) => on.has(i.key)).length
  const acc: string[] = []
  for (let i = 0; i < levels.length; i++) {
    acc.push(...levels[i]!.keys)
    if (acc.length === inGroup && acc.every((k) => on.has(k))) return i
  }
  if (inGroup === 0) return -2 // không bật gì
  return -1
}

/** Khoá quyền của mọi mức từ 0 đến i. */
export const keysUpTo = (levels: LevelView[], i: number): string[] => levels.slice(0, i + 1).flatMap((l) => l.keys)

// ---------- lớp 1: mức luỹ tiến ----------

export function LevelPicker({
  group,
  on,
  canEdit,
  onPick,
}: {
  group: SpaPermGroup
  on: Set<string>
  canEdit: boolean
  onPick: (keys: string[], groupKeys: string[]) => void
}) {
  const t = spaTeamI18n.useT()
  const levels = levelsOf(group)
  if (!levels.length) return null
  const cur = matchedLevel(levels, group, on)
  const groupKeys = group.items.map((i) => i.key)
  const total = groupKeys.length
  const onCount = group.items.filter((i) => on.has(i.key)).length

  return (
    <div className={card} style={cardStyle}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold" style={{ color: 'var(--spa-fg)' }}>{group.label}</h3>
        <span className="spa-num text-xs" style={muted}>{t('layer1.count', { n: onCount, total })}</span>
      </div>
      <p className="mt-0.5 text-xs" style={muted}>{group.hint}</p>

      <div className="mt-3 grid gap-2 md:grid-cols-2">
        {levels.map((lv, i) => {
          const active = cur === i
          const names = group.items.filter((p) => lv.keys.includes(p.key)).map((p) => p.label)
          return (
            <button
              key={lv.id}
              type="button"
              disabled={!canEdit}
              aria-pressed={active}
              onClick={() => onPick(keysUpTo(levels, i), groupKeys)}
              className="rounded-[var(--spa-radius)] border p-3 text-left transition-colors disabled:opacity-60"
              style={{
                borderColor: active ? 'var(--spa-gold)' : 'var(--spa-border)',
                background: active ? 'color-mix(in srgb, var(--spa-gold) 10%, transparent)' : 'var(--spa-surface-2)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium" style={{ color: active ? 'var(--spa-gold)' : 'var(--spa-fg)' }}>
                  {active ? '● ' : '○ '}
                  {lv.label}
                </span>
                <span className="spa-num text-xs" style={muted}>{lv.cumulative}/{total}</span>
              </div>
              <p className="mt-1 text-xs" style={muted}>{lv.hint}</p>
              {names.length ? (
                <p className="mt-1 text-[11px] leading-snug" style={labelStyle}>
                  {t('layer1.opens', { keys: names.join(' · ') })}
                </p>
              ) : null}
            </button>
          )
        })}
      </div>

      {cur === -1 ? (
        <p className="mt-2 text-xs" style={{ color: 'var(--spa-warn)' }}>
          ⚠ {t('layer1.custom')} — {t('layer1.customHint')}
        </p>
      ) : null}
    </div>
  )
}

// ---------- lớp 2: ma trận quyền nhạy cảm ----------

export function SensitiveMatrix({
  perms,
  roles,
  draft,
  canEdit,
  onToggle,
}: {
  perms: SpaPermission[]
  roles: SpaRole[]
  draft: Record<string, Set<string>>
  canEdit: boolean
  onToggle: (roleId: string, key: string) => void
}) {
  const t = spaTeamI18n.useT()
  return (
    <div className={card} style={cardStyle}>
      <div className="flex items-center gap-2">
        <ShieldAlert className="size-4" style={{ color: 'var(--spa-warn)' }} />
        <h3 className="font-semibold" style={{ color: 'var(--spa-fg)' }}>{t('layer2.title')}</h3>
      </div>
      <p className="mt-1 max-w-prose text-xs" style={muted}>{t('layer2.body')}</p>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 p-2 text-left text-xs font-medium" style={{ ...labelStyle, background: 'var(--spa-surface)' }}>
                {t('layer2.perm')}
              </th>
              {roles.map((r) => (
                <th key={r.id} className="p-2 text-center text-xs font-medium" style={labelStyle}>
                  {r.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {perms.map((p) => (
              <tr key={p.key} style={{ borderTop: '1px solid var(--spa-border-sub)' }}>
                <td className="sticky left-0 z-10 p-2" style={{ background: 'var(--spa-surface)' }}>
                  <div style={{ color: 'var(--spa-fg-body)' }}>{p.label}</div>
                  <code className="text-[11px]" style={muted}>{p.key}</code>
                </td>
                {roles.map((r) => {
                  const on = draft[r.id]?.has(p.key) ?? false
                  return (
                    <td key={r.id} className="p-2 text-center">
                      <button
                        type="button"
                        disabled={!canEdit}
                        aria-pressed={on}
                        aria-label={on ? t('layer2.cellOn', { role: r.name }) : t('layer2.cellOff', { role: r.name })}
                        onClick={() => onToggle(r.id, p.key)}
                        className="disabled:opacity-60"
                      >
                        <OnOff on={on} size="sm" />
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ---------- lớp 3: các mảng còn lại, thu gọn thành chip ----------

export function GroupChips({
  groups,
  on,
  canEdit,
  onSet,
}: {
  groups: SpaPermGroup[]
  on: Set<string>
  canEdit: boolean
  onSet: (key: string, value: boolean) => void
}) {
  const t = spaTeamI18n.useT()
  const [open, setOpen] = useState<string | null>(null)

  return (
    <div className={card} style={cardStyle}>
      <h3 className="font-semibold" style={{ color: 'var(--spa-fg)' }}>{t('layer3.title')}</h3>
      <p className="mt-1 text-xs" style={muted}>{t('layer3.body')}</p>

      <div className="mt-3 flex flex-wrap gap-2">
        {groups.map((g) => {
          const count = g.items.filter((i) => on.has(i.key)).length
          const isOpen = open === g.key
          return (
            <button
              key={g.key}
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : g.key)}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs"
              style={{
                borderColor: isOpen ? 'var(--spa-gold)' : 'var(--spa-border)',
                color: isOpen ? 'var(--spa-gold)' : 'var(--spa-fg-body)',
                background: isOpen ? 'color-mix(in srgb, var(--spa-gold) 10%, transparent)' : 'var(--spa-surface-2)',
              }}
            >
              {isOpen ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
              {g.label}
              <span className="spa-num" style={muted}>{count}/{g.items.length}</span>
            </button>
          )
        })}
      </div>

      {groups
        .filter((g) => g.key === open)
        .map((g) => (
          <div key={g.key} className="mt-3 rounded-[var(--spa-radius)] border p-3" style={{ borderColor: 'var(--spa-border)', background: 'var(--spa-surface-2)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs" style={muted}>{g.hint}</p>
              {canEdit ? (
                <div className="flex gap-2">
                  <Button size="xs" variant="outline" onClick={() => g.items.forEach((i) => onSet(i.key, true))}>
                    {t('layer3.allOn')}
                  </Button>
                  <Button size="xs" variant="outline" onClick={() => g.items.forEach((i) => onSet(i.key, false))}>
                    {t('layer3.allOff')}
                  </Button>
                </div>
              ) : null}
            </div>
            <div className="mt-3 grid gap-2 md:grid-cols-2">
              {g.items.map((p) => {
                const checked = on.has(p.key)
                return (
                  <label key={p.key} className="flex items-start gap-2 text-sm">
                    <Checkbox
                      className="mt-0.5"
                      checked={checked}
                      disabled={!canEdit}
                      onCheckedChange={(v) => onSet(p.key, v === true)}
                    />
                    <span>
                      <span style={{ color: 'var(--spa-fg-body)' }}>{p.label}</span>
                      {p.sensitive === 1 ? (
                        <span className="ml-1 text-[11px]" style={{ color: 'var(--spa-warn)' }}>⚠ nhạy cảm</span>
                      ) : null}
                      <br />
                      <code className="text-[11px]" style={muted}>{p.key}</code>
                    </span>
                  </label>
                )
              })}
            </div>
          </div>
        ))}
    </div>
  )
}
