import { useEffect, useState } from 'react'
import { Loader2, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { useAddTargets, useCampaign } from './outreach-api'
import { errText, fmtDateTime, Pager, StateBadge, TARGET_STATE } from './shared-ui'

const PAGE = 50

export function CampaignDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const d = useCampaign(id)
  const add = useAddTargets()
  const [state, setState] = useState('all')
  const [page, setPage] = useState(1)
  const [phones, setPhones] = useState('')
  useEffect(() => setPage(1), [state])
  const item = d.data?.item
  const all = d.data?.targets ?? []
  const rows = state === 'all' ? all : all.filter((t) => t.state === state)
  const shown = rows.slice((page - 1) * PAGE, page * PAGE)
  const c = item?.counts

  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{item?.name ?? 'Chi tiết chiến dịch'}</SheetTitle>
          <SheetDescription>{item?.pausedReason ? `Đang dừng: ${item.pausedReason}` : item ? `Khung giờ ${item.windowStart}–${item.windowEnd}` : ''}</SheetDescription>
        </SheetHeader>
        {!d.data || !c ? <Skeleton className="m-4 h-48" /> : (
          <div className="space-y-4 px-4 pb-4">
            <div className="space-y-1.5">
              <Progress value={c.total ? Math.round(((c.sent + c.failed + c.skipped) / c.total) * 100) : 0} />
              <p className="text-xs text-muted-foreground">
                Đã gửi {c.sent}/{c.total} · chờ {c.pending} · lỗi {c.failed} · bỏ qua {c.skipped} · hôm nay {c.sentToday}/{item.dailyCap}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">Thêm người nhận</p>
              <Textarea value={phones} onChange={(e) => setPhones(e.target.value)} rows={3} placeholder={'Mỗi dòng một số: 0901234567, Lan'} />
              <Button
                size="sm"
                disabled={!phones.trim() || add.isPending}
                onClick={() => add.mutate(
                  { id, body: { phones: phones.split('\n').map((l) => l.trim()).filter(Boolean) } },
                  { onSuccess: (r) => { toast.success(`Đã thêm ${r.added} người, ${r.duplicate} người trùng`); setPhones('') }, onError: (e) => toast.error(errText(e)) },
                )}
              >
                {add.isPending ? <Loader2 className="animate-spin" /> : <Plus />}Thêm
              </Button>
              <p className="text-xs text-muted-foreground">Muốn thêm người từ kết quả quét: vào tab Quét thành viên, chọn người rồi bấm Nhắn 1-1 hoặc Kết bạn hàng loạt.</p>
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Danh sách người nhận</p>
              <Select value={state} onValueChange={setState}>
                <SelectTrigger className="h-8 w-36"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả</SelectItem>
                  {(Object.keys(TARGET_STATE) as (keyof typeof TARGET_STATE)[]).map((k) => <SelectItem key={k} value={k}>{TARGET_STATE[k][0]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="overflow-hidden rounded-lg border">
              <Table>
                <TableHeader><TableRow><TableHead>Người nhận</TableHead><TableHead>Trạng thái</TableHead><TableHead>Lúc gửi</TableHead></TableRow></TableHeader>
                <TableBody>
                  {shown.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell>
                        <p className="max-w-52 truncate text-sm">{t.name || t.phone || t.uid}</p>
                        {t.phone ? <p className="text-xs text-muted-foreground">{t.phone}</p> : null}
                      </TableCell>
                      <TableCell>
                        <StateBadge label={TARGET_STATE[t.state][0]} tone={TARGET_STATE[t.state][1]} />
                        {t.error ? <p className="mt-0.5 max-w-48 text-xs text-destructive">{t.error}</p> : null}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{fmtDateTime(t.sentAt)}</TableCell>
                    </TableRow>
                  ))}
                  {!shown.length ? <TableRow><TableCell colSpan={3} className="py-6 text-center text-sm text-muted-foreground">Chưa có người nhận</TableCell></TableRow> : null}
                </TableBody>
              </Table>
            </div>
            {d.data.targetsTotal > all.length ? <p className="text-xs text-muted-foreground">Đang hiện {all.length} trong {d.data.targetsTotal} người.</p> : null}
            <Pager page={page} pageSize={PAGE} total={rows.length} onPage={setPage} />
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
