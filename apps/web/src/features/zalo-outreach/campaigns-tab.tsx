import { useEffect, useState } from 'react'
import { Eye, Pause, Pencil, Play, Plus, Trash2, UserRoundPlus } from 'lucide-react'
import { toast } from 'sonner'
import type { ZgCampaign } from '@aios/shared'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CampaignDetail } from './campaign-detail'
import { CampaignEditor, SafetyNote } from './campaign-editor'
import type { CampaignPrefill } from './members-tab'
import { useCampaignAction, useCampaigns, useDeleteCampaign } from './outreach-api'
import { BroadcastStateBadge, EmptyState, errText, fmtDateTime, NotConnected } from './shared-ui'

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

export function CampaignsTab({ accountId, connected, prefill, onPrefillUsed }: { accountId: string; connected: boolean; prefill: CampaignPrefill | null; onPrefillUsed: () => void }) {
  const list = useCampaigns()
  const act = useCampaignAction()
  const del = useDeleteCampaign()
  const [editor, setEditor] = useState<ZgCampaign | null | undefined>(undefined)
  const [detail, setDetail] = useState<number | null>(null)
  const [deleting, setDeleting] = useState<ZgCampaign | null>(null)
  const [pre, setPre] = useState<CampaignPrefill | null>(null)
  useEffect(() => { if (prefill) { setPre(prefill); setEditor(null); onPrefillUsed() } }, [prefill, onPrefillUsed])
  const items = (list.data?.items ?? []).filter((c) => c.accountId === accountId)
  const run = (id: number, action: 'activate' | 'pause', ok: string) => act.mutate({ id, action }, { onSuccess: () => toast.success(ok), onError: (e) => toast.error(errText(e)) })

  return (
    <div className="space-y-4">
      <SafetyNote />
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Nhắn tin hoặc kết bạn lần lượt từng người, trong khung giờ và mức tối đa mỗi ngày.</p>
        <Button className="h-9" disabled={!connected} onClick={() => { setPre(null); setEditor(null) }}><Plus />Chiến dịch mới</Button>
      </div>
      {!connected ? <NotConnected /> : null}

      {list.isLoading ? <Skeleton className="h-40 w-full" /> : !items.length ? (
        connected ? <EmptyState icon={<UserRoundPlus className="size-8" />} title="Chưa có chiến dịch nào" hint="Tạo chiến dịch mới, hoặc chọn người ở tab Quét thành viên rồi bấm Nhắn 1-1 / Kết bạn hàng loạt." /> : null
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tên</TableHead><TableHead>Loại</TableHead><TableHead className="w-48">Tiến độ</TableHead><TableHead>Hôm nay</TableHead>
                <TableHead>Trạng thái</TableHead><TableHead>Lần gửi tới</TableHead><TableHead className="w-36" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((c) => {
                const pct = c.counts.total ? Math.round((c.counts.sent / c.counts.total) * 100) : 0
                return (
                  <TableRow key={c.id}>
                    <TableCell className="max-w-48 truncate text-sm font-medium">{c.name}</TableCell>
                    <TableCell><Badge variant="outline">{c.kind === 'message' ? 'Nhắn tin' : 'Kết bạn'}</Badge></TableCell>
                    <TableCell>
                      <Progress value={pct} />
                      <p className="mt-1 text-xs text-muted-foreground tabular-nums">{c.counts.sent}/{c.counts.total}{c.counts.failed ? ` · lỗi ${c.counts.failed}` : ''}</p>
                    </TableCell>
                    <TableCell className="text-sm tabular-nums">{c.counts.sentToday}/{c.dailyCap}</TableCell>
                    <TableCell>
                      <BroadcastStateBadge state={c.state} />
                      {c.pausedReason ? <p className="mt-0.5 max-w-40 text-xs text-destructive">{c.pausedReason}</p> : null}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{fmtDateTime(c.nextSendAt)}</TableCell>
                    <TableCell>
                      <div className="flex justify-end">
                        {c.state === 'active' ? <IconBtn tip="Tạm dừng" onClick={() => run(c.id, 'pause', 'Đã tạm dừng')}><Pause /></IconBtn>
                          : c.state !== 'completed' && c.state !== 'cancelled' ? <IconBtn tip="Bật" onClick={() => run(c.id, 'activate', 'Đã bật')}><Play /></IconBtn> : null}
                        <IconBtn tip="Xem người nhận" onClick={() => setDetail(c.id)}><Eye /></IconBtn>
                        <IconBtn tip="Sửa" onClick={() => { setPre(null); setEditor(c) }}><Pencil /></IconBtn>
                        <IconBtn tip="Xoá" danger onClick={() => setDeleting(c)}><Trash2 /></IconBtn>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {editor !== undefined && connected ? (
        <CampaignEditor key={editor?.id ?? 'new'} accountId={accountId} initial={editor} prefill={pre} onClose={() => { setEditor(undefined); setPre(null) }} />
      ) : null}
      {detail != null ? <CampaignDetail id={detail} onClose={() => setDetail(null)} /> : null}

      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xoá "{deleting?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>Chiến dịch dừng lại và danh sách người nhận bị xoá.</AlertDialogDescription>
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
