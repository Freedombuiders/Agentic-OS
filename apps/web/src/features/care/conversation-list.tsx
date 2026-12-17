import { useEffect, useState } from 'react'
import { FileText, Image as ImageIcon, Search, Sparkles, Users, X } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select'
import type { CareThread, CareThreadTag, ZaloAccount } from '@aios/shared'
import { cn } from '@/lib/utils'
import { useLocale } from '@/lib/i18n'
import { careI18n } from '@/i18n/care'
import { channelOfAccount, formatTime, useOverview, useTags, useThreads, type Tab, type ThreadFilter } from './care-api'
import { PLATFORM_NAME } from './pancake-pages'
import { ThreadFilterPanel } from './thread-filter-panel'
import { ZaloAvatar } from './zalo-avatar'
import { nickName, useNickMap } from './nick-utils'

const TABS: { key: Tab; labelKey: 'list.tab.needs' | 'list.tab.reply' | 'list.tab.waiting' | 'list.tab.done' }[] = [
  { key: 'needs', labelKey: 'list.tab.needs' },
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

/** Chip thẻ nhỏ (màu theo thẻ Pancake). */
export function TagChip({ tag, className }: { tag: Pick<CareThreadTag, 'name' | 'color'>; className?: string }) {
  return (
    <span
      className={cn('inline-flex max-w-28 shrink-0 items-center truncate rounded-[4px] px-1 py-px text-[10px] font-medium leading-tight text-white', className)}
      style={{ backgroundColor: tag.color ?? '#64748b' }}
      title={tag.name}
    >
      {tag.name}
    </span>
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
        {c.tags.length || c.pancake?.assignees.length ? (
          <span className="flex items-center gap-1 overflow-hidden">
            {c.tags.slice(0, 4).map((tg) => <TagChip key={tg.id} tag={tg} />)}
            {c.tags.length > 4 ? <span className="text-[10px] text-muted-foreground">+{c.tags.length - 4}</span> : null}
            {c.pancake?.assignees.length ? <span className="ml-auto shrink-0 truncate text-[10px] text-muted-foreground">{c.pancake.assignees.map((a) => a.name).join(', ')}</span> : null}
          </span>
        ) : null}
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
  const [filter, setFilter] = useState<ThreadFilter>({})
  // Thẻ và nhân viên là của từng page: đổi page thì bỏ hai mục đó.
  useEffect(() => setFilter((f) => ({ ...f, tags: undefined, tagMode: undefined, noTag: undefined, assignee: undefined })), [account])
  const tags = (useTags(account).data?.tags ?? []).filter((x) => !x.archived)
  const threads = useThreads(tab, query.trim(), unread, account, filter)
  const needsCount = useOverview().data?.needsHuman ?? 0 // số ca bot đã chuyển người, hiện cạnh tab Cần bạn
  const selTags = filter.tags ?? []
  const toggleTag = (id: number) => setFilter((f) => ({ ...f, noTag: undefined, tags: selTags.includes(id) ? selTags.filter((x) => x !== id) : [...selTags, id] }))
  const nicks = useNickMap()
  // Nhiều nick và đang xem tất cả: mỗi dòng ghi rõ hội thoại thuộc nick nào.
  const showNick = account == null && nicks.list.length > 1
  // Zalo và Facebook luôn có nút; kênh khác (Instagram, TikTok…) hiện khi đã nối nick/page của kênh đó.
  const channels = [...new Set(['zalo', 'facebook', ...nicks.list.map(channelOfAccount)])]
  const selCh = filter.channels ?? []
  const toggleCh = (c: string) => setFilter((f) => ({ ...f, channels: selCh.includes(c) ? selCh.filter((x) => x !== c) : [...selCh, c] }))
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
        <ThreadFilterPanel value={filter} onChange={setFilter} account={account} tags={tags} />
      </div>
      <div className="border-b px-2.5 pb-2">
        {account == null ? (
          <div className="mb-2 flex gap-1 overflow-x-auto" role="group" aria-label={tr('filter.channel')}>
            <button
              type="button"
              onClick={() => setFilter((f) => ({ ...f, channels: undefined }))}
              className={cn('h-7 shrink-0 rounded-[8px] border px-2.5 text-[12px]', !selCh.length ? 'border-tint-border bg-tint text-tint-foreground' : 'bg-inner text-muted-foreground hover:bg-muted')}
            >
              {tr('filter.allChannels')}
            </button>
            {channels.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={selCh.includes(c)}
                onClick={() => toggleCh(c)}
                className={cn('h-7 shrink-0 rounded-[8px] border px-2.5 text-[12px] font-medium', selCh.includes(c) ? 'border-tint-border bg-tint text-tint-foreground' : 'bg-inner text-muted-foreground hover:bg-muted')}
              >
                {PLATFORM_NAME[c] ?? c}
              </button>
            ))}
          </div>
        ) : null}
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
              {t.key === 'needs' && needsCount > 0 ? (
                <span className="ml-1 rounded-full bg-red-500 px-1.5 py-px text-[10px] font-semibold leading-none text-white tabular-nums">{needsCount}</span>
              ) : null}
            </button>
          ))}
        </div>
        {/* Lọc theo thẻ: chỉ khi đã chọn một nick/page (thẻ là của từng page). */}
        {account && tags.length ? (
          <div className="mt-2 flex gap-1 overflow-x-auto pb-0.5" role="group" aria-label={tr('tags.filter')}>
            <button
              type="button"
              onClick={() => setFilter((f) => ({ ...f, tags: undefined, noTag: undefined }))}
              className={cn('shrink-0 rounded-full border px-2 py-0.5 text-[11px]', !selTags.length && !filter.noTag ? 'border-tint-border bg-tint text-tint-foreground' : 'text-muted-foreground hover:bg-muted')}
            >
              {tr('tags.any')}
            </button>
            {tags.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => toggleTag(x.id)}
                aria-pressed={selTags.includes(x.id)}
                className={cn('shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-opacity', selTags.includes(x.id) ? 'border-transparent text-white' : 'bg-background text-foreground/80 hover:bg-muted')}
                style={selTags.includes(x.id) ? { backgroundColor: x.color ?? '#64748b' } : { borderColor: x.color ?? undefined }}
              >
                {x.name}
              </button>
            ))}
          </div>
        ) : null}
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
