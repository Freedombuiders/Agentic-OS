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
import { zaloOutreachI18n } from '@/i18n/zalo-outreach'
import { useLocale } from '@/lib/i18n'
import { useAddTargets, useCampaign } from './outreach-api'
import { errText, fmtDateTime, Pager, TARGET_STATE, TargetStateBadge } from './shared-ui'

const PAGE = 50

export function CampaignDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const tr = zaloOutreachI18n.useT()
  const locale = useLocale()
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
          <SheetTitle>{item?.name ?? tr('camp.detail.titleFallback')}</SheetTitle>
          <SheetDescription>{item?.pausedReason ? tr('camp.detail.paused', { reason: item.pausedReason }) : item ? tr('camp.detail.window', { start: item.windowStart, end: item.windowEnd }) : ''}</SheetDescription>
        </SheetHeader>
        {!d.data || !c ? <Skeleton className="m-4 h-48" /> : (
          <div className="space-y-4 px-4 pb-4">
            <div className="space-y-1.5">
              <Progress value={c.total ? Math.round(((c.sent + c.failed + c.skipped) / c.total) * 100) : 0} />
              <p className="text-xs text-muted-foreground">
                {tr('camp.detail.stats', { sent: c.sent, total: c.total, pending: c.pending, failed: c.failed, skipped: c.skipped, today: c.sentToday, cap: item.dailyCap })}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">{tr('camp.detail.addRecipients')}</p>
              <Textarea value={phones} onChange={(e) => setPhones(e.target.value)} rows={3} placeholder={tr('camp.detail.addPlaceholder')} />
              <Button
                size="sm"
                disabled={!phones.trim() || add.isPending}
                onClick={() => add.mutate(
                  { id, body: { phones: phones.split('\n').map((l) => l.trim()).filter(Boolean) } },
                  { onSuccess: (r) => { toast.success(tr('camp.detail.addedToast', { added: r.added, duplicate: r.duplicate })); setPhones('') }, onError: (e) => toast.error(errText(e)) },
                )}
              >
                {add.isPending ? <Loader2 className="animate-spin" /> : <Plus />}{tr('camp.detail.addBtn')}
              </Button>
              <p className="text-xs text-muted-foreground">{tr('camp.detail.addFromScanHint')}</p>
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">{tr('camp.editor.recipients')}</p>
              <Select value={state} onValueChange={setState}>
                <SelectTrigger className="h-8 w-36"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{tr('common.all')}</SelectItem>
                  {(Object.keys(TARGET_STATE) as (keyof typeof TARGET_STATE)[]).map((k) => <SelectItem key={k} value={k}>{tr(TARGET_STATE[k][0])}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="overflow-hidden rounded-[14px] border bg-card shadow-xs">
              <Table>
                <TableHeader><TableRow><TableHead>{tr('friends.colRecipient')}</TableHead><TableHead>{tr('bc.colStatus')}</TableHead><TableHead>{tr('friends.colSentAt')}</TableHead></TableRow></TableHeader>
                <TableBody>
                  {shown.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell>
                        <p className="max-w-52 truncate text-sm">{t.name || t.phone || t.uid}</p>
                        {t.phone ? <p className="text-xs text-muted-foreground">{t.phone}</p> : null}
                      </TableCell>
                      <TableCell>
                        <TargetStateBadge state={t.state} />
                        {t.error ? <p className="mt-0.5 max-w-48 text-xs text-destructive">{t.error}</p> : null}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{fmtDateTime(t.sentAt, locale)}</TableCell>
                    </TableRow>
                  ))}
                  {!shown.length ? <TableRow><TableCell colSpan={3} className="py-6 text-center text-sm text-muted-foreground">{tr('camp.detail.noRecipients')}</TableCell></TableRow> : null}
                </TableBody>
              </Table>
            </div>
            {d.data.targetsTotal > all.length ? <p className="text-xs text-muted-foreground">{tr('camp.detail.showingOf', { shown: all.length, total: d.data.targetsTotal })}</p> : null}
            <Pager page={page} pageSize={PAGE} total={rows.length} onPage={setPage} />
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
