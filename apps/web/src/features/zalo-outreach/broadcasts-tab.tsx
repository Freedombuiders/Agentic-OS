import { useState } from 'react'
import { Eye, Pause, Pencil, Play, Plus, Rocket, Send, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { ZgGroupBroadcast } from '@aios/shared'
import { useNickMap, nickName } from '@/features/care/nick-utils'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { BroadcastDetail } from './broadcast-detail'
import { BroadcastEditor } from './broadcast-editor'
import { useDeleteGroupBroadcast, useGroupBroadcastAction, useGroupBroadcasts } from './outreach-api'
import { scheduleSummary } from './schedule'
import { BroadcastStateBadge, EmptyState, errText, fmtDateTime, NotConnected, RunStateBadge } from './shared-ui'

function IconBtn({ tip, onClick, children, danger }: { tip: string; onClick: () => void; children: React.ReactNode; danger?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" className={`size-8 ${danger ? 'text-destructive' : ''}`} aria-label={tip} onClick={onClick}>{children}</Button>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  )
}

/** editor: undefined = đóng; null = tin mới; object = sửa. */
export function BroadcastsTab({ accountId, connected, prefill, onPrefillUsed }: { accountId: string; connected: boolean; prefill: string[] | null; onPrefillUsed: () => void }) {
  const list = useGroupBroadcasts()
  const act = useGroupBroadcastAction()
  const del = useDeleteGroupBroadcast()
  const nicks = useNickMap()
  const [editor, setEditor] = useState<ZgGroupBroadcast | null | undefined>(undefined)
  const [detail, setDetail] = useState<number | null>(null)
  const [deleting, setDeleting] = useState<ZgGroupBroadcast | null>(null)
  const items = list.data?.items ?? []
  const run = (id: number, action: 'activate' | 'pause' | 'run-now', ok: string) => act.mutate({ id, action }, { onSuccess: () => toast.success(ok), onError: (e) => toast.error(errText(e)) })
  const opening = prefill != null || editor !== undefined

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Một tin gửi vào nhiều nhóm, gửi ngay hoặc theo lịch.</p>
        <Button className="h-9" disabled={!connected} onClick={() => setEditor(null)}><Plus />Tin mới</Button>
      </div>
      {!connected ? <NotConnected /> : null}

      {list.isLoading ? <Skeleton className="h-40 w-full" /> : !items.length ? (
        connected ? <EmptyState icon={<Send className="size-8" />} title="Chưa có tin nào" hint="Bấm Tin mới để soạn tin và chọn các nhóm cần gửi." /> : null
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tên</TableHead><TableHead>Nick</TableHead><TableHead className="text-right">Nhóm</TableHead><TableHead>Lịch</TableHead>
                <TableHead>Trạng thái</TableHead><TableHead>Lần gửi tới</TableHead><TableHead>Lần gần nhất</TableHead><TableHead className="w-44" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((b) => {
                const nick = nicks.byId.get(b.accountId)
                return (
                  <TableRow key={b.id}>
                    <TableCell className="max-w-48 truncate text-sm font-medium">{b.name}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{nick ? nickName(nick) : b.accountId}</TableCell>
                    <TableCell className="text-right tabular-nums">{b.groups.length}</TableCell>
                    <TableCell className="text-xs">{scheduleSummary(b)}</TableCell>
                    <TableCell><BroadcastStateBadge state={b.state} /></TableCell>
                    <TableCell className="text-xs text-muted-foreground">{fmtDateTime(b.nextRunAt)}</TableCell>
                    <TableCell className="text-xs">
                      {b.lastRun ? (
                        <div className="flex flex-col gap-0.5">
                          <RunStateBadge state={b.lastRun.state} />
                          <span className="text-muted-foreground">Gửi {b.lastRun.sent}, lỗi {b.lastRun.failed}</span>
                        </div>
                      ) : '—'}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end">
                        {b.state === 'active' ? <IconBtn tip="Tạm dừng" onClick={() => run(b.id, 'pause', 'Đã tạm dừng')}><Pause /></IconBtn>
                          : b.state !== 'completed' && b.state !== 'cancelled' ? <IconBtn tip="Bật" onClick={() => run(b.id, 'activate', 'Đã bật')}><Play /></IconBtn> : null}
                        <IconBtn tip="Gửi ngay một lượt" onClick={() => run(b.id, 'run-now', 'Đã bắt đầu gửi')}><Rocket /></IconBtn>
                        <IconBtn tip="Xem các lượt gửi" onClick={() => setDetail(b.id)}><Eye /></IconBtn>
                        <IconBtn tip="Sửa" onClick={() => setEditor(b)}><Pencil /></IconBtn>
                        <IconBtn tip="Xoá" danger onClick={() => setDeleting(b)}><Trash2 /></IconBtn>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {opening && connected ? (
        <BroadcastEditor
          key={editor?.id ?? (prefill ? 'pre' : 'new')}
          accountId={editor?.accountId ?? accountId}
          initial={editor ?? null}
          prefillGroupIds={prefill ?? []}
          onClose={() => { setEditor(undefined); onPrefillUsed() }}
        />
      ) : null}
      {detail != null ? <BroadcastDetail id={detail} onClose={() => setDetail(null)} /> : null}

      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xoá "{deleting?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>Tin này sẽ không gửi nữa và lịch sử gửi cũng mất.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Không</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleting && del.mutate(deleting.id, { onSuccess: () => toast.success('Đã xoá'), onError: (e) => toast.error(errText(e)) })}>Xoá</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
