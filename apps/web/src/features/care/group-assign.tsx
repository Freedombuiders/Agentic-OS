import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Bot, Search, X } from 'lucide-react'
import type { CareThread, ZaloAccount } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { BotSelect } from './bot-select'
import { formatTime, useCareMutations, useGroupThreads } from './care-api'
import { nickName } from './nick-utils'
import { ZaloAvatar } from './zalo-avatar'

const UNASSIGNED = '__none__'

/** Bot đang lo nhóm: giao riêng cho nhóm, hoặc bot nhóm chung của nick (nếu nick có đặt). */
const botOf = (t: CareThread) => (t.effective.botId ? { id: t.effective.botId, name: t.effective.botName ?? 'Bot', own: t.effective.botSource === 'conversation' } : null)

/** Phân nhóm Zalo cho từng bot: mỗi bot ôm một danh sách nhóm; nhóm chưa giao thì bot không soạn. */
export function GroupAssign({ account }: { account: ZaloAccount }) {
  const q = useGroupThreads(account.id)
  const { assignThreads } = useCareMutations()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<string | null>(null) // null = tất cả, UNASSIGNED, hoặc id bot
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [bulkBot, setBulkBot] = useState<string | null>(null)
  const groups = useMemo(() => q.data?.threads ?? [], [q.data])

  // Đếm số nhóm mỗi bot đang lo (chip lọc ở đầu bảng).
  const counts = useMemo(() => {
    const m = new Map<string, { name: string; n: number }>()
    let none = 0
    for (const g of groups) {
      const b = botOf(g)
      if (!b) { none++; continue }
      const cur = m.get(b.id) ?? { name: b.name, n: 0 }
      cur.n++
      m.set(b.id, cur)
    }
    return { bots: [...m.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.n - a.n), none }
  }, [groups])

  const shown = groups.filter((g) => {
    if (query && !g.name.toLowerCase().includes(query.trim().toLowerCase())) return false
    const b = botOf(g)
    if (filter === UNASSIGNED) return !b
    if (filter) return b?.id === filter
    return true
  })
  const allShownPicked = shown.length > 0 && shown.every((g) => picked.has(g.id))

  const toggle = (id: number) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const toggleAll = () => setPicked((s) => {
    const n = new Set(s)
    if (allShownPicked) shown.forEach((g) => n.delete(g.id))
    else shown.forEach((g) => n.add(g.id))
    return n
  })

  const assign = (ids: number[], botId: string | null, done?: () => void) =>
    assignThreads.mutate(
      { ids, botId },
      {
        onSuccess: (r) => { toast.success(botId ? `Đã giao ${r.changed} nhóm cho bot.` : `Đã bỏ giao ${r.changed} nhóm.`); done?.() },
        onError: (e) => toast.error(e.message),
      },
    )

  const chip = (active: boolean) =>
    cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors', active ? 'border-zalo bg-zalo-soft text-zalo' : 'hover:bg-muted')

  return (
    <Card>
      <CardHeader>
        <CardTitle>Phân nhóm cho bot · {nickName(account)}</CardTitle>
        <CardDescription>
          Mỗi nhóm giao cho một bot. Nhóm chưa giao thì bot không soạn gì. Trong nhóm, bot chỉ soạn nháp khi có người @nhắc nick hoặc trả lời tin của nick.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={chip(filter == null)} onClick={() => setFilter(null)}>Tất cả · {groups.length}</button>
          {counts.bots.map((b) => (
            <button key={b.id} type="button" className={chip(filter === b.id)} onClick={() => setFilter(b.id)}>
              <Bot className="size-3.5" />{b.name} · {b.n}
            </button>
          ))}
          <button type="button" className={chip(filter === UNASSIGNED)} onClick={() => setFilter(UNASSIGNED)}>Chưa giao · {counts.none}</button>
          <label className="ml-auto flex h-8 w-56 items-center gap-2 rounded-md bg-muted px-2.5">
            <Search className="size-4 text-muted-foreground" />
            <input className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder="Tìm nhóm" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>

        {picked.size > 0 ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-zalo/40 bg-zalo-soft px-3 py-2 text-sm">
            <span className="font-medium">Đã chọn {picked.size} nhóm</span>
            <span className="text-muted-foreground">→ giao cho</span>
            <div className="w-64"><BotSelect value={bulkBot} onChange={setBulkBot} noneLabel="Chọn bot…" /></div>
            <Button size="sm" disabled={!bulkBot || assignThreads.isPending} onClick={() => assign([...picked], bulkBot, () => setPicked(new Set()))}>Giao</Button>
            <Button size="sm" variant="outline" disabled={assignThreads.isPending} onClick={() => assign([...picked], null, () => setPicked(new Set()))}>Bỏ giao</Button>
            <Button size="icon-sm" variant="ghost" className="ml-auto" aria-label="Bỏ chọn" onClick={() => setPicked(new Set())}><X /></Button>
          </div>
        ) : null}

        <div className="overflow-hidden rounded-lg border">
          <div className="flex items-center gap-3 border-b bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground">
            <Checkbox checked={allShownPicked} onCheckedChange={toggleAll} aria-label="Chọn tất cả nhóm đang hiện" />
            <span className="flex-1">Nhóm</span>
            <span className="hidden w-20 text-right sm:block">Tin cuối</span>
            <span className="w-64">Bot phụ trách</span>
          </div>
          {q.isLoading ? <p className="p-6 text-center text-sm text-muted-foreground">Đang tải…</p> : null}
          {!q.isLoading && shown.length === 0 ? <p className="p-6 text-center text-sm text-muted-foreground">Không có nhóm nào.</p> : null}
          <ul className="max-h-[28rem] divide-y overflow-y-auto">
            {shown.map((g) => {
              const b = botOf(g)
              return (
                <li key={g.id} className={cn('flex items-center gap-3 px-3 py-2', picked.has(g.id) && 'bg-zalo-soft/60')}>
                  <Checkbox checked={picked.has(g.id)} onCheckedChange={() => toggle(g.id)} aria-label={`Chọn ${g.name}`} />
                  <ZaloAvatar src={g.avatar} name={g.name} isGroup collage={g.memberAvatars} memberCount={g.memberCount} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{g.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {g.memberCount ? `${g.memberCount} thành viên` : 'Nhóm'}
                      {b && !b.own ? ' · theo bot nhóm chung của nick' : ''}
                    </span>
                  </span>
                  <span className="hidden w-20 text-right text-xs text-muted-foreground sm:block">{formatTime(g.lastMessageAt)}</span>
                  <div className="w-64">
                    <BotSelect value={g.botId} onChange={(botId) => assign([g.id], botId)} noneLabel={b && !b.own ? `Theo nick (${b.name})` : 'Chưa giao bot'} />
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      </CardContent>
    </Card>
  )
}
