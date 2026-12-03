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
import { zaloOutreachI18n } from '@/i18n/zalo-outreach'
import { useLocale } from '@/lib/i18n'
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
  const t = zaloOutreachI18n.useT()
  const locale = useLocale()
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
        <p className="text-xs text-muted-foreground">{t('camp.subtitle')}</p>
        <Button className="h-9" disabled={!connected} onClick={() => { setPre(null); setEditor(null) }}><Plus />{t('camp.newBtn')}</Button>
      </div>
      {!connected ? <NotConnected /> : null}

      {list.isLoading ? <Skeleton className="h-40 w-full" /> : !items.length ? (
        connected ? <EmptyState icon={<UserRoundPlus className="size-8" />} title={t('camp.emptyTitle')} hint={t('camp.emptyHint')} /> : null
      ) : (
        <div className="overflow-x-auto rounded-[14px] border bg-card shadow-xs">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('bc.colName')}</TableHead><TableHead>{t('camp.colType')}</TableHead><TableHead className="w-48">{t('camp.colProgress')}</TableHead><TableHead>{t('camp.colToday')}</TableHead>
                <TableHead>{t('bc.colStatus')}</TableHead><TableHead>{t('bc.colNextSend')}</TableHead><TableHead className="w-36" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((c) => {
                const pct = c.counts.total ? Math.round((c.counts.sent / c.counts.total) * 100) : 0
                return (
                  <TableRow key={c.id}>
                    <TableCell className="max-w-48 truncate text-sm font-medium">{c.name}</TableCell>
                    <TableCell><Badge variant="outline">{c.kind === 'message' ? t('camp.kind.message') : t('camp.kind.friendRequest')}</Badge></TableCell>
                    <TableCell>
                      <Progress value={pct} />
                      <p className="mt-1 text-xs text-muted-foreground tabular-nums">{c.counts.sent}/{c.counts.total}{c.counts.failed ? t('camp.failedSuffix', { count: c.counts.failed }) : ''}</p>
                    </TableCell>
                    <TableCell className="text-sm tabular-nums">{c.counts.sentToday}/{c.dailyCap}</TableCell>
                    <TableCell>
                      <BroadcastStateBadge state={c.state} />
                      {c.pausedReason ? <p className="mt-0.5 max-w-40 text-xs text-destructive">{c.pausedReason}</p> : null}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{fmtDateTime(c.nextSendAt, locale)}</TableCell>
                    <TableCell>
                      <div className="flex justify-end">
                        {c.state === 'active' ? <IconBtn tip={t('common.pause')} onClick={() => run(c.id, 'pause', t('common.paused'))}><Pause /></IconBtn>
                          : c.state !== 'completed' && c.state !== 'cancelled' ? <IconBtn tip={t('common.activate')} onClick={() => run(c.id, 'activate', t('common.activated'))}><Play /></IconBtn> : null}
                        <IconBtn tip={t('camp.viewRecipientsTip')} onClick={() => setDetail(c.id)}><Eye /></IconBtn>
                        <IconBtn tip={t('common.edit')} onClick={() => { setPre(null); setEditor(c) }}><Pencil /></IconBtn>
                        <IconBtn tip={t('common.delete')} danger onClick={() => setDeleting(c)}><Trash2 /></IconBtn>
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
            <AlertDialogTitle>{t('bc.deleteTitle', { name: deleting?.name ?? '' })}</AlertDialogTitle>
            <AlertDialogDescription>{t('camp.deleteDesc')}</AlertDialogDescription>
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
