import { useState } from 'react'
import { FileText, Image as ImageIcon, Search, Sparkles, Users, X } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select'
import type { CareThread, ZaloAccount } from '@aios/shared'
import { cn } from '@/lib/utils'
import { useLocale } from '@/lib/i18n'
import { careI18n } from '@/i18n/care'
import { formatTime, useThreads, type Tab } from './care-api'
import { ZaloAvatar } from './zalo-avatar'
import { nickName, useNickMap } from './nick-utils'

const TABS: { key: Tab; labelKey: 'list.tab.reply' | 'list.tab.waiting' | 'list.tab.done' }[] = [
  { key: 'reply', labelKey: 'list.tab.reply' },
  { key: 'waiting', labelKey: 'list.tab.waiting' },
  { key: 'done', labelKey: 'list.tab.done' },
]

/** Dòng xem trước kiểu Zalo: tin ảnh/tệp có icon nhỏ phía trước. */
function Preview({ text }: { text: string }) {
  const t = careI18n.useT()
  const m = /^\[(Ảnh|Tệp|Image|File)\]\s*(.*)$/.exec(text)
  if (!m) return <>{text || t('list.noMessages')}</>
  const isImg = m[1] === 'Ảnh' || m[1] === 'Image'
  const Icon = isImg ? ImageIcon : FileText
  return (
    <>
      <Icon className="mr-1 inline size-3.5 align-[-2px]" />
      {m[2] || (isImg ? t('media.image') : t('media.file'))}
    </>
  )
}

function Row({ c, nick, active, onSelect }: { c: CareThread; nick?: ZaloAccount; active: boolean; onSelect: () => void }) {
  const locale = useLocale()
  const t = careI18n.useT()
  const unread = c.unread > 0
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors',
        active ? 'bg-tint' : 'hover:bg-muted/70',
      )}
    >
      <ZaloAvatar src={c.avatar} name={c.name} isGroup={c.kind === 'group'} collage={c.memberAvatars} memberCount={c.memberCount} size={48} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className={cn('min-w-0 flex-1 truncate text-[15px]', unread ? 'font-semibold' : 'font-medium')}>{c.name}</span>
          {nick ? (
            <span className="flex max-w-24 shrink-0 items-center gap-1 rounded-full bg-muted px-1.5 py-px text-[10px] text-muted-foreground" title={t('list.accountTitle', { name: nickName(nick) })}>
              <ZaloAvatar src={nick.avatar} name={nickName(nick)} size={12} />
              <span className="truncate">{nickName(nick)}</span>
            </span>
          ) : null}
          <span className={cn('shrink-0 text-xs', unread ? 'font-medium text-foreground' : 'text-muted-foreground')}>{formatTime(c.lastMessageAt, locale)}</span>
        </span>
        <span className="flex items-center gap-2">
          <span className={cn('min-w-0 flex-1 truncate text-[13px]', unread ? 'font-medium text-foreground' : 'text-muted-foreground')}>
            <Preview text={c.preview} />
          </span>
          {c.needsHuman ? (
            <span className="shrink-0 rounded-full border border-warn-border bg-warn px-1.5 py-px text-[11px] font-medium text-warn-foreground">{t('list.needsYou')}</span>
          ) : c.hasDraft ? (
            <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-tint px-1.5 py-px text-[11px] font-medium text-tint-foreground">
              <Sparkles className="size-3" />
              {t('list.draft')}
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
  const t = careI18n.useT()
  const cur = nicks.find((a) => a.id === value)
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? null : v)}>
      <SelectTrigger size="sm" className="h-8 max-w-36 shrink-0 gap-1.5 rounded-[8px] border bg-inner px-2 shadow-none" aria-label={t('list.filterAccountAria')}>
        {cur ? <ZaloAvatar src={cur.avatar} name={nickName(cur)} size={18} /> : <Users className="size-3.5 text-muted-foreground" />}
        <span className="truncate text-[12.5px]">{cur ? nickName(cur) : t('list.allAccounts')}</span>
      </SelectTrigger>
      <SelectContent align="end" position="popper">
        <SelectItem value={ALL}>
          <Users className="size-4" />
          {t('list.allAccounts')}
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
  const tr = careI18n.useT()
  const [tab, setTab] = useState<Tab>('reply')
  const [query, setQuery] = useState('')
  const [unread, setUnread] = useState(false)
  const threads = useThreads(tab, query.trim(), unread, account)
  const nicks = useNickMap()
  // Nhiều nick và đang xem tất cả: mỗi dòng ghi rõ hội thoại thuộc nick nào.
  const showNick = account == null && nicks.list.length > 1
  const shown = threads.data?.threads ?? []
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex gap-1.5 px-2.5 pt-2 pb-2">
        <label className="flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-[8px] border bg-inner px-2.5 focus-within:ring-2 focus-within:ring-violet-500/30">
          <Search className="size-3.5 shrink-0 text-muted-foreground" />
          <input
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground"
            placeholder={tr('list.searchPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query ? (
            <button type="button" aria-label={tr('list.clearSearch')} onClick={() => setQuery('')} className="text-muted-foreground hover:text-foreground">
              <X className="size-3.5" />
            </button>
          ) : null}
        </label>
        {nicks.list.length > 0 ? <NickFilter value={account} onChange={onAccountChange} nicks={nicks.list} /> : null}
        {/* "Chưa đọc" ở hàng tìm kiếm: cột danh sách hẹp (19rem, còn hẹp hơn khi phóng to chữ) nên hàng tab dưới
            phải dành trọn cho 3 tab, nếu không chữ tab bị bẻ hai dòng và nút này lệch hàng. */}
        <button
          type="button"
          onClick={() => setUnread((v) => !v)}
          aria-pressed={unread}
          className={cn(
            'h-8 shrink-0 rounded-[8px] border px-2 text-[12px] whitespace-nowrap transition-colors',
            unread ? 'border-tint-border bg-tint text-tint-foreground' : 'bg-inner text-muted-foreground hover:bg-muted',
          )}
        >
          {tr('list.unread')}
        </button>
      </div>
      <div className="border-b px-2.5 pb-2">
        <div className="flex w-full gap-0.5 rounded-[9px] border bg-muted p-[2px]">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={cn(
                'h-[26px] min-w-0 flex-auto truncate rounded-[6px] px-1 text-[12px] font-medium whitespace-nowrap transition-colors',
                tab === t.key ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tr(t.labelKey)}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {shown.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">{threads.isLoading ? tr('common.loading') : tr('list.empty')}</p>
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
