import { useState } from 'react'
import { Loader2, RefreshCw, Search, Undo2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { ZaloAvatar } from '@/features/care/zalo-avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useFriends, useSentRequests, useSyncFriends, useUndoRequest } from './outreach-api'
import { EmptyState, errText, fmtDateTime, NotConnected } from './shared-ui'

export function FriendsTab({ accountId, connected }: { accountId: string; connected: boolean }) {
  const [q, setQ] = useState('')
  const friends = useFriends(accountId, q.trim())
  const sent = useSentRequests(accountId)
  const sync = useSyncFriends()
  const undo = useUndoRequest()
  if (!connected) return <NotConnected />
  const list = friends.data?.friends ?? []
  const reqs = sent.data?.requests ?? []

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm bạn bè" className="h-9 pl-8" />
          </div>
          <Button
            variant="outline"
            className="h-9"
            disabled={sync.isPending}
            onClick={() => sync.mutate(accountId, { onSuccess: (r) => toast.success(`Đã đồng bộ ${r.count} bạn bè`), onError: (e) => toast.error(errText(e)) })}
          >
            {sync.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />}Đồng bộ bạn bè
          </Button>
          <span className="ml-auto text-xs text-muted-foreground">{list.length} bạn bè</span>
        </div>
        {friends.isLoading ? <Skeleton className="h-40 w-full" /> : !list.length ? (
          <EmptyState icon={<Users className="size-8" />} title={q ? 'Không tìm thấy bạn nào' : 'Chưa có bạn bè nào'} hint={q ? undefined : 'Bấm Đồng bộ bạn bè để lấy danh sách từ Zalo.'} />
        ) : (
          <div className="max-h-[28rem] overflow-y-auto rounded-lg border">
            <Table>
              <TableHeader><TableRow><TableHead>Bạn bè</TableHead><TableHead>Số điện thoại</TableHead></TableRow></TableHeader>
              <TableBody>
                {list.map((f) => (
                  <TableRow key={f.uid}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <ZaloAvatar src={f.avatar} name={f.name} size={32} />
                        <div className="min-w-0">
                          <p className="max-w-64 truncate text-sm font-medium">{f.name}</p>
                          {f.zaloName && f.zaloName !== f.name ? <p className="max-w-64 truncate text-xs text-muted-foreground">{f.zaloName}</p> : null}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{f.phone ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <p className="text-sm font-medium">Lời mời kết bạn đã gửi</p>
        {sent.isLoading ? <Skeleton className="h-24 w-full" /> : !reqs.length ? (
          <p className="text-sm text-muted-foreground">Không có lời mời nào đang chờ.</p>
        ) : (
          <div className="overflow-hidden rounded-lg border">
            <Table>
              <TableHeader><TableRow><TableHead>Người nhận</TableHead><TableHead>Lời nhắn</TableHead><TableHead>Đã gửi lúc</TableHead><TableHead className="w-28" /></TableRow></TableHeader>
              <TableBody>
                {reqs.map((r) => (
                  <TableRow key={r.uid}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <ZaloAvatar src={r.avatar} name={r.name} size={32} />
                        <span className="max-w-48 truncate text-sm font-medium">{r.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="max-w-64 truncate text-xs text-muted-foreground">{r.message || '—'}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{fmtDateTime(r.sentAt)}</TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={undo.isPending}
                        onClick={() => undo.mutate({ accountId, uid: r.uid }, { onSuccess: () => toast.success('Đã thu hồi lời mời'), onError: (e) => toast.error(errText(e)) })}
                      >
                        <Undo2 />Thu hồi
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  )
}
