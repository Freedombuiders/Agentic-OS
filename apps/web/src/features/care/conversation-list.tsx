import { useState } from 'react'
import { FileText, Image as ImageIcon, Search, Sparkles, Users, X } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select'
import type { CareThread, ZaloAccount } from '@aios/shared'
import { cn } from '@/lib/utils'
import { formatTime, useThreads, type Tab } from './care-api'
import { ZaloAvatar } from './zalo-avatar'
import { nickName, useNickMap } from './nick-utils'

const TABS: { key: Tab; label: string }[] = [
  { key: 'reply', label: 'Cần trả lời' },
  { key: 'waiting', label: 'Chờ khách' },
  { key: 'done', label: 'Đã xong' },
]

/** Dòng xem trước kiểu Zalo: tin ảnh/tệp có icon nhỏ phía trước. */
function Preview({ text }: { text: string }) {
  const m = /^\[(Ảnh|Tệp)\]\s*(.*)$/.exec(text)
  if (!m) return <>{text || 'Chưa có tin nhắn'}</>
  const Icon = m[1] === 'Ảnh' ? ImageIcon : FileText
  return (
    <>
      <Icon className="mr-1 inline size-3.5 align-[-2px]" />
      {m[2] || m[1]}
    </>
  )
}

function Row({ c, nick, active, onSelect }: { c: CareThread; nick?: ZaloAccount; active: boolean; onSelect: () => void }) {
  const unread = c.unread > 0
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors',
        active ? 'bg-zalo-soft' : 'hover:bg-muted/70',
      )}
    >
      <ZaloAvatar src={c.avatar} name={c.name} isGroup={c.kind === 'group'} collage={c.memberAvatars} memberCount={c.memberCount} size={48} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className={cn('min-w-0 flex-1 truncate text-[15px]', unread ? 'font-semibold' : 'font-medium')}>{c.name}</span>
          {nick ? (
            <span className="flex max-w-24 shrink-0 items-center gap-1 rounded-full bg-muted px-1.5 py-px text-[10px] text-muted-foreground" title={`Nick ${nickName(nick)}`}>
              <ZaloAvatar src={nick.avatar} name={nickName(nick)} size={12} />
              <span className="truncate">{nickName(nick)}</span>
            </span>
          ) : null}
          <span className={cn('shrink-0 text-xs', unread ? 'font-medium text-foreground' : 'text-muted-foreground')}>{formatTime(c.lastMessageAt)}</span>
        </span>
        <span className="flex items-center gap-2">
          <span className={cn('min-w-0 flex-1 truncate text-[13px]', unread ? 'font-medium text-foreground' : 'text-muted-foreground')}>
            <Preview text={c.preview} />
          </span>
          {c.needsHuman ? (
            <span className="shrink-0 rounded-full bg-red-500/10 px-1.5 py-px text-[11px] font-medium text-red-600 dark:text-red-400">Cần bạn</span>
          ) : c.hasDraft ? (
            <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-zalo-soft px-1.5 py-px text-[11px] font-medium text-zalo">
              <Sparkles className="size-3" />
              Nháp
            </span>
          ) : null}
          {unread ? (
            <span className="flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-semibold text-white">
              {c.unread > 5 ? '5+' : c.unread}
            </span>
          ) : null}
        </span>
      </span>
    </button>
  )
}

const ALL = '__all__'

/** Lọc hội thoại theo nick: một ô chọn nhỏ cạnh ô tìm kiếm. */
function NickFilter({ value, onChange, nicks }: { value: string | null; onChange: (id: string | null) => void; nicks: ZaloAccount[] }) {
  const cur = nicks.find((a) => a.id === value)
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? null : v)}>
      <SelectTrigger size="sm" className="h-9 max-w-40 shrink-0 gap-1.5 rounded-lg border-none bg-muted px-2 shadow-none" aria-label="Lọc theo nick Zalo">
        {cur ? <ZaloAvatar src={cur.avatar} name={nickName(cur)} size={20} /> : <Users className="size-4 text-muted-foreground" />}
        <span className="truncate text-[13px]">{cur ? nickName(cur) : 'Tất cả nick'}</span>
      </SelectTrigger>
      <SelectContent align="end" position="popper">
        <SelectItem value={ALL}>
          <Users className="size-4" />
          Tất cả nick
        </SelectItem>
        {nicks.map((a) => (
          <SelectItem key={a.id} value={a.id}>
            <ZaloAvatar src={a.avatar} name={nickName(a)} size={20} />
            <span className="truncate">{nickName(a)}</span>
            {(a.unread ?? 0) > 0 ? <span className="ml-auto rounded-full bg-red-500 px-1.5 text-[10px] font-semibold text-white">{a.unread}</span> : null}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function ConversationList({
  account,
  onAccountChange,
  selectedId,
  onSelect,
}: {
  account: string | null
  onAccountChange: (id: string | null) => void
  selectedId: number | null
  onSelect: (id: number) => void
}) {
  const [tab, setTab] = useState<Tab>('reply')
  const [query, setQuery] = useState('')
  const [unread, setUnread] = useState(false)
  const threads = useThreads(tab, query.trim(), unread, account)
  const nicks = useNickMap()
  // Nhiều nick và đang xem tất cả: mỗi dòng ghi rõ hội thoại thuộc nick nào.
  const showNick = account == null && nicks.list.length > 1
  const shown = threads.data?.threads ?? []
  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex gap-2 px-3 pt-3 pb-2">
        <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg bg-muted px-3 focus-within:ring-2 focus-within:ring-zalo/40">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            placeholder="Tìm kiếm"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query ? (
            <button type="button" aria-label="Xoá tìm kiếm" onClick={() => setQuery('')} className="text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          ) : null}
        </label>
        {nicks.list.length > 0 ? <NickFilter value={account} onChange={onAccountChange} nicks={nicks.list} /> : null}
      </div>
      <div className="flex items-center gap-4 border-b px-3">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              '-mb-px border-b-2 py-2 text-[13px] font-medium transition-colors',
              tab === t.key ? 'border-zalo text-zalo' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setUnread((v) => !v)}
          aria-pressed={unread}
          className={cn(
            'ml-auto rounded-full px-2 py-0.5 text-xs transition-colors',
            unread ? 'bg-zalo text-white' : 'text-muted-foreground hover:bg-muted',
          )}
        >
          Chưa đọc
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {shown.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">{threads.isLoading ? 'Đang tải…' : 'Không có hội thoại nào.'}</p>
        ) : (
          <ul className="py-1">
            {shown.map((c) => (
              <li key={c.id}>
                <Row c={c} nick={showNick ? nicks.byId.get(c.accountId) : undefined} active={selectedId === c.id} onSelect={() => onSelect(c.id)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
