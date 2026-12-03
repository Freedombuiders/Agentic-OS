import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import type { ZgGroup } from '@aios/shared'
import { ZaloAvatar } from '@/features/care/zalo-avatar'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { zaloOutreachI18n } from '@/i18n/zalo-outreach'

/** Danh sách nhóm có ô tìm và ô chọn; value = các groupId đã chọn. */
export function GroupPicker({ groups, value, onChange, max = 300 }: { groups: ZgGroup[]; value: string[]; onChange: (v: string[]) => void; max?: number }) {
  const t = zaloOutreachI18n.useT()
  const [q, setQ] = useState('')
  const rows = useMemo(() => { const k = q.trim().toLowerCase(); return k ? groups.filter((g) => g.name.toLowerCase().includes(k)) : groups }, [groups, q])
  const on = new Set(value)
  const toggle = (id: string) => onChange(on.has(id) ? value.filter((x) => x !== id) : [...value, id].slice(0, max))
  const allOn = rows.length > 0 && rows.every((g) => on.has(g.groupId))
  return (
    <div className="space-y-2 rounded-[14px] border bg-card p-2">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('groups.searchPlaceholder')} className="h-9 pl-8" />
        </div>
        <label className="flex shrink-0 items-center gap-1.5 text-xs">
          <Checkbox
            checked={allOn}
            onCheckedChange={(v) => {
              const ids = rows.map((g) => g.groupId)
              onChange(v ? [...new Set([...value, ...ids])].slice(0, max) : value.filter((x) => !ids.includes(x)))
            }}
          />
          {t('common.selectAll')}
        </label>
      </div>
      <ScrollArea className="h-56">
        <div className="space-y-0.5 pr-3">
          {rows.map((g) => (
            <label key={g.groupId} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted">
              <Checkbox checked={on.has(g.groupId)} onCheckedChange={() => toggle(g.groupId)} />
              <ZaloAvatar src={g.avatar} name={g.name} isGroup size={28} />
              <span className="min-w-0 flex-1 truncate text-sm">{g.name}</span>
              <span className="text-xs text-muted-foreground tabular-nums">{g.totalMember}</span>
            </label>
          ))}
          {!rows.length ? <p className="py-6 text-center text-xs text-muted-foreground">{groups.length ? t('groups.noMatch') : t('groups.pickerEmpty')}</p> : null}
        </div>
      </ScrollArea>
      <p className="text-xs text-muted-foreground">{t('groups.selectedCount', { count: value.length })}</p>
    </div>
  )
}
