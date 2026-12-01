import { useState } from 'react'
import { Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatTime, useThreads, type Tab } from './care-api'

export function ConversationList({ selectedId, onSelect }: { selectedId: number | null; onSelect: (id: number) => void }) {
  const [tab, setTab] = useState<Tab>('reply')
  const [query, setQuery] = useState('')
  const [unread, setUnread] = useState(false)
  const threads = useThreads(tab, query.trim(), unread)
  const shown = threads.data?.threads ?? []
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-3 p-3">
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
          <TabsList className="w-full">
            <TabsTrigger value="reply">Cần trả lời</TabsTrigger>
            <TabsTrigger value="waiting">Chờ khách</TabsTrigger>
            <TabsTrigger value="done">Đã xong</TabsTrigger>
          </TabsList>
        </Tabs>
        <Input placeholder="Tìm khách…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <Switch checked={unread} onCheckedChange={setUnread} aria-label="Chỉ hiện chưa đọc" />
          Chỉ chưa đọc
        </label>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        {shown.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">{threads.isLoading ? 'Đang tải…' : 'Không có hội thoại nào.'}</p>
        ) : (
          <ul>
            {shown.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onSelect(c.id)}
                  className={`flex w-full flex-col gap-1 border-b px-4 py-3 text-left hover:bg-accent ${selectedId === c.id ? 'bg-accent' : ''}`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium">
                      {c.kind === 'group' ? <Users className="mr-1 inline size-3.5 align-[-2px] text-muted-foreground" aria-label="Nhóm" /> : null}
                      {c.name}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{formatTime(c.lastMessageAt)}</span>
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm text-muted-foreground">{c.preview}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {c.kind === 'group' ? <Badge variant="outline">Nhóm</Badge> : null}
                      {c.needsHuman ? <Badge variant="destructive">Cần bạn</Badge> : c.hasDraft ? <Badge variant="secondary">Có nháp</Badge> : null}
                      {c.unread > 0 ? <Badge>{c.unread}</Badge> : null}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </ScrollArea>
    </div>
  )
}
