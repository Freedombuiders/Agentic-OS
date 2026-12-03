import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { zaloOutreachI18n } from '@/i18n/zalo-outreach'
import { useLocale } from '@/lib/i18n'
import { useGroupBroadcast, useRunDetail } from './outreach-api'
import { scheduleSummary } from './schedule'
import { fmtDateTime, RunStateBadge, TargetStateBadge } from './shared-ui'

function RunView({ runId, onBack }: { runId: number; onBack: () => void }) {
  const tr = zaloOutreachI18n.useT()
  const locale = useLocale()
  const d = useRunDetail(runId)
  if (!d.data) return <Skeleton className="m-4 h-40" />
  const { run, targets } = d.data
  return (
    <div className="space-y-3 px-4 pb-4">
      <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft />{tr('bc.detail.backToRuns')}</Button>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <RunStateBadge state={run.state} />
        <span>{fmtDateTime(run.scheduledFor, locale)}</span>
        <span className="text-muted-foreground">{tr('bc.detail.runStats', { sent: run.sent, total: run.total, failed: run.failed })}</span>
      </div>
      {run.skipReason ? <p className="text-xs text-muted-foreground">{tr('bc.detail.skipReason', { reason: run.skipReason })}</p> : null}
      <div className="overflow-hidden rounded-[14px] border bg-card shadow-xs">
        <Table>
          <TableHeader><TableRow><TableHead>{tr('groups.colGroup')}</TableHead><TableHead>{tr('bc.detail.colResult')}</TableHead></TableRow></TableHeader>
          <TableBody>
            {targets.map((t) => (
              <TableRow key={t.groupId}>
                <TableCell className="max-w-56 truncate text-sm">{t.groupName}</TableCell>
                <TableCell>
                  <div className="flex flex-col gap-0.5">
                    <TargetStateBadge state={t.state} className="w-fit" />
                    {t.error ? <span className="text-xs text-destructive">{t.error}</span> : t.sentAt ? <span className="text-xs text-muted-foreground">{fmtDateTime(t.sentAt, locale)}</span> : null}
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
  const tr = zaloOutreachI18n.useT()
  const locale = useLocale()
  const d = useGroupBroadcast(id)
  const [runId, setRunId] = useState<number | null>(null)
  const item = d.data?.item
  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{item?.name ?? tr('bc.detail.titleFallback')}</SheetTitle>
          <SheetDescription>{item ? tr('bc.detail.desc', { schedule: scheduleSummary(item, locale), count: item.groups.length }) : ''}</SheetDescription>
        </SheetHeader>
        {runId != null ? <RunView runId={runId} onBack={() => setRunId(null)} /> : !d.data ? <Skeleton className="m-4 h-40" /> : (
          <div className="space-y-3 px-4 pb-4">
            {item?.text ? <p className="line-clamp-4 rounded-lg bg-muted p-3 text-sm whitespace-pre-wrap">{item.text}</p> : null}
            <p className="text-sm font-medium">{tr('bc.detail.runs')}</p>
            {!d.data.runs.length ? <p className="text-sm text-muted-foreground">{tr('bc.detail.noRuns')}</p> : (
              <div className="overflow-hidden rounded-[14px] border bg-card shadow-xs">
                <Table>
                  <TableHeader><TableRow><TableHead>{tr('bc.detail.colTime')}</TableHead><TableHead>{tr('bc.colStatus')}</TableHead><TableHead className="text-right">{tr('bc.detail.colSentFailed')}</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {d.data.runs.map((r) => (
                      <TableRow key={r.id} className="cursor-pointer" onClick={() => setRunId(r.id)}>
                        <TableCell className="text-sm">{fmtDateTime(r.scheduledFor, locale)}{r.triggeredBy === 'manual' ? <span className="ml-1 text-xs text-muted-foreground">{tr('bc.detail.manual')}</span> : null}</TableCell>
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
