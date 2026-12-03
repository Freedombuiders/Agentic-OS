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
import { zaloOutreachI18n } from '@/i18n/zalo-outreach'
import { useLocale } from '@/lib/i18n'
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
  const t = zaloOutreachI18n.useT()
  const locale = useLocale()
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
        <p className="text-xs text-muted-foreground">{t('bc.subtitle')}</p>
        <Button className="h-9" disabled={!connected} onClick={() => setEditor(null)}><Plus />{t('bc.newBtn')}</Button>
      </div>
      {!connected ? <NotConnected /> : null}

      {list.isLoading ? <Skeleton className="h-40 w-full" /> : !items.length ? (
        connected ? <EmptyState icon={<Send className="size-8" />} title={t('bc.emptyTitle')} hint={t('bc.emptyHint')} /> : null
      ) : (
        <div className="overflow-x-auto rounded-[14px] border bg-card shadow-xs">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('bc.colName')}</TableHead><TableHead>{t('bc.colAccount')}</TableHead><TableHead className="text-right">{t('bc.colGroups')}</TableHead><TableHead>{t('bc.colSchedule')}</TableHead>
                <TableHead>{t('bc.colStatus')}</TableHead><TableHead>{t('bc.colNextSend')}</TableHead><TableHead>{t('bc.colLastRun')}</TableHead><TableHead className="w-44" />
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
                    <TableCell className="text-xs">{scheduleSummary(b, locale)}</TableCell>
                    <TableCell><BroadcastStateBadge state={b.state} /></TableCell>
                    <TableCell className="text-xs text-muted-foreground">{fmtDateTime(b.nextRunAt, locale)}</TableCell>
                    <TableCell className="text-xs">
                      {b.lastRun ? (
                        <div className="flex flex-col gap-0.5">
                          <RunStateBadge state={b.lastRun.state} />
                          <span className="text-muted-foreground">{t('bc.lastRunSummary', { sent: b.lastRun.sent, failed: b.lastRun.failed })}</span>
                        </div>
                      ) : '—'}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end">
                        {b.state === 'active' ? <IconBtn tip={t('common.pause')} onClick={() => run(b.id, 'pause', t('common.paused'))}><Pause /></IconBtn>
                          : b.state !== 'completed' && b.state !== 'cancelled' ? <IconBtn tip={t('common.activate')} onClick={() => run(b.id, 'activate', t('common.activated'))}><Play /></IconBtn> : null}
                        <IconBtn tip={t('bc.runNowTip')} onClick={() => run(b.id, 'run-now', t('bc.runNowToast'))}><Rocket /></IconBtn>
                        <IconBtn tip={t('bc.viewRunsTip')} onClick={() => setDetail(b.id)}><Eye /></IconBtn>
                        <IconBtn tip={t('common.edit')} onClick={() => setEditor(b)}><Pencil /></IconBtn>
                        <IconBtn tip={t('common.delete')} danger onClick={() => setDeleting(b)}><Trash2 /></IconBtn>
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
            <AlertDialogTitle>{t('bc.deleteTitle', { name: deleting?.name ?? '' })}</AlertDialogTitle>
            <AlertDialogDescription>{t('bc.deleteDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleting && del.mutate(deleting.id, { onSuccess: () => toast.success(t('common.deleted')), onError: (e) => toast.error(errText(e)) })}>{t('common.delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
