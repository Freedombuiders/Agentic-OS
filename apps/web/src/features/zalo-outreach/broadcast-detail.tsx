import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useGroupBroadcast, useRunDetail } from './outreach-api'
import { scheduleSummary } from './schedule'
import { fmtDateTime, RunStateBadge, StateBadge, TARGET_STATE } from './shared-ui'

function RunView({ runId, onBack }: { runId: number; onBack: () => void }) {
  const d = useRunDetail(runId)
  if (!d.data) return <Skeleton className="m-4 h-40" />
  const { run, targets } = d.data
  return (
    <div className="space-y-3 px-4 pb-4">
      <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft />Về danh sách lượt gửi</Button>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <RunStateBadge state={run.state} />
        <span>{fmtDateTime(run.scheduledFor)}</span>
        <span className="text-muted-foreground">Gửi được {run.sent}/{run.total}, lỗi {run.failed}</span>
      </div>
      {run.skipReason ? <p className="text-xs text-muted-foreground">Bỏ qua vì: {run.skipReason}</p> : null}
      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader><TableRow><TableHead>Nhóm</TableHead><TableHead>Kết quả</TableHead></TableRow></TableHeader>
          <TableBody>
            {targets.map((t) => (
              <TableRow key={t.groupId}>
                <TableCell className="max-w-56 truncate text-sm">{t.groupName}</TableCell>
                <TableCell>
                  <div className="flex flex-col gap-0.5">
                    <StateBadge label={TARGET_STATE[t.state][0]} tone={TARGET_STATE[t.state][1]} className="w-fit" />
                    {t.error ? <span className="text-xs text-destructive">{t.error}</span> : t.sentAt ? <span className="text-xs text-muted-foreground">{fmtDateTime(t.sentAt)}</span> : null}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

export function BroadcastDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const d = useGroupBroadcast(id)
  const [runId, setRunId] = useState<number | null>(null)
  const item = d.data?.item
  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{item?.name ?? 'Chi tiết'}</SheetTitle>
          <SheetDescription>{item ? `${scheduleSummary(item)} · ${item.groups.length} nhóm` : ''}</SheetDescription>
        </SheetHeader>
        {runId != null ? <RunView runId={runId} onBack={() => setRunId(null)} /> : !d.data ? <Skeleton className="m-4 h-40" /> : (
          <div className="space-y-3 px-4 pb-4">
            {item?.text ? <p className="line-clamp-4 rounded-lg bg-muted p-3 text-sm whitespace-pre-wrap">{item.text}</p> : null}
            <p className="text-sm font-medium">Các lượt gửi</p>
            {!d.data.runs.length ? <p className="text-sm text-muted-foreground">Chưa có lượt gửi nào.</p> : (
              <div className="overflow-hidden rounded-lg border">
                <Table>
                  <TableHeader><TableRow><TableHead>Giờ</TableHead><TableHead>Trạng thái</TableHead><TableHead className="text-right">Gửi / lỗi</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {d.data.runs.map((r) => (
                      <TableRow key={r.id} className="cursor-pointer" onClick={() => setRunId(r.id)}>
                        <TableCell className="text-sm">{fmtDateTime(r.scheduledFor)}{r.triggeredBy === 'manual' ? <span className="ml-1 text-xs text-muted-foreground">(gửi tay)</span> : null}</TableCell>
                        <TableCell><RunStateBadge state={r.state} /></TableCell>
                        <TableCell className="text-right text-sm tabular-nums">{r.sent}/{r.total} · {r.failed}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
