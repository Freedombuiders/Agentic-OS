import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Link2, Loader2, LogOut, MessageSquare, RefreshCw, ScanSearch, Search, Send, Users } from 'lucide-react'
import { toast } from 'sonner'
import type { ZgGroup, ZgLinkPreview } from '@aios/shared'
import { ZaloAvatar } from '@/features/care/zalo-avatar'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { zaloOutreachI18n } from '@/i18n/zalo-outreach'
import { intlLocale, useLocale } from '@/lib/i18n'
import { useCreateScan, useGroups, useJoinGroup, useLeaveGroup, useLinkPreview, useSyncGroups } from './outreach-api'
import { EmptyState, errText, fmtDateTime, NotConnected } from './shared-ui'

function LinkJoin({ accountId, onScanStarted }: { accountId: string; onScanStarted: () => void }) {
  const t = zaloOutreachI18n.useT()
  const locale = useLocale()
  const [link, setLink] = useState('')
  const [prev, setPrev] = useState<ZgLinkPreview | null>(null)
  const preview = useLinkPreview()
  const scan = useCreateScan()
  const join = useJoinGroup()
  const look = () => {
    setPrev(null)
    preview.mutate({ accountId, link: link.trim() }, { onSuccess: setPrev, onError: (e) => toast.error(errText(e)) })
  }
  return (
    <Card>
      <CardHeader><CardTitle className="text-sm">{t('groups.joinByLink')}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-2">
          <Input value={link} onChange={(e) => { setLink(e.target.value); setPrev(null) }} placeholder="https://zalo.me/g/..." className="h-9" />
          <Button className="h-9" variant="outline" disabled={!link.trim() || preview.isPending} onClick={look}>
            {preview.isPending ? <Loader2 className="animate-spin" /> : <Link2 />}{t('groups.previewGroup')}
          </Button>
        </div>
        {prev ? (
          <div className="flex flex-wrap items-center gap-3 rounded-[10px] border bg-inner p-3">
            <ZaloAvatar src={prev.avatar} name={prev.name} isGroup size={44} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{prev.name}</p>
              <p className="text-xs text-muted-foreground">{t('groups.membersCount', { count: prev.totalMember.toLocaleString(intlLocale(locale)) })}{prev.joined ? t('groups.alreadyJoined') : ''}</p>
              {prev.desc ? <p className="line-clamp-2 text-xs text-muted-foreground">{prev.desc}</p> : null}
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={scan.isPending}
                onClick={() => scan.mutate({ accountId, source: 'link', link: link.trim() }, { onSuccess: () => { toast.success(t('groups.scanViaLinkToast')); onScanStarted() }, onError: (e) => toast.error(errText(e)) })}
              >
                <ScanSearch />{t('groups.scanViaLinkBtn')}
              </Button>
              {!prev.joined ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={join.isPending}
                  onClick={() => join.mutate({ accountId, link: link.trim() }, { onSuccess: () => { toast.success(t('groups.joinedToast')); setPrev({ ...prev, joined: true }) }, onError: (e) => toast.error(errText(e)) })}
                >
                  {t('groups.joinBtn')}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}

export function GroupsTab({ accountId, connected, onScanStarted, onBroadcast }: {
  accountId: string; connected: boolean; onScanStarted: () => void; onBroadcast: (groupIds: string[]) => void
}) {
  const t = zaloOutreachI18n.useT()
  const locale = useLocale()
  const groups = useGroups(accountId)
  const sync = useSyncGroups()
  const scan = useCreateScan()
  const leave = useLeaveGroup()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [leaving, setLeaving] = useState<ZgGroup | null>(null)

  const all = groups.data?.groups ?? []
  const rows = useMemo(() => {
    const k = q.trim().toLowerCase()
    return k ? all.filter((g) => g.name.toLowerCase().includes(k)) : all
  }, [all, q])
  const allOn = rows.length > 0 && rows.every((g) => sel.has(g.groupId))
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const picked = all.filter((g) => sel.has(g.groupId)).map((g) => g.groupId)

  if (!connected) return <NotConnected />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-64">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('groups.searchPlaceholder')} className="h-9 pl-8" />
        </div>
        <Button
          variant="outline"
          className="h-9"
          disabled={sync.isPending}
          onClick={() => sync.mutate(accountId, { onSuccess: (r) => toast.success(t('groups.syncedToast', { count: r.count })), onError: (e) => toast.error(errText(e)) })}
        >
          {sync.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />}{t('groups.syncBtn')}
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">{picked.length ? t('groups.selectedCount', { count: picked.length }) : t('groups.totalCount', { count: all.length })}</span>
          <Button
            className="h-9"
            disabled={!picked.length || scan.isPending}
            onClick={() => scan.mutate({ accountId, source: 'groups', groupIds: picked }, { onSuccess: () => { toast.success(t('groups.scanStartedToast')); setSel(new Set()); onScanStarted() }, onError: (e) => toast.error(errText(e)) })}
          >
            <ScanSearch />{t('groups.scanMembersBtn')}
          </Button>
          <Button className="h-9" variant="outline" disabled={!picked.length} onClick={() => onBroadcast(picked)}>
            <Send />{t('groups.sendToSelectedBtn')}
          </Button>
        </div>
      </div>

      {groups.isLoading ? (
        <div className="space-y-2">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
      ) : !all.length ? (
        <EmptyState icon={<Users className="size-8" />} title={t('groups.emptyTitle')} hint={t('groups.emptyHint')}>
          <Button size="sm" disabled={sync.isPending} onClick={() => sync.mutate(accountId, { onError: (e) => toast.error(errText(e)) })}><RefreshCw />{t('groups.syncBtn')}</Button>
        </EmptyState>
      ) : (
        <div className="overflow-hidden rounded-[14px] border bg-card shadow-xs">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10"><Checkbox checked={allOn} onCheckedChange={(v) => setSel(v ? new Set(rows.map((g) => g.groupId)) : new Set())} aria-label={t('common.selectAll')} /></TableHead>
                <TableHead>{t('groups.colGroup')}</TableHead>
                <TableHead className="text-right">{t('groups.colMembers')}</TableHead>
                <TableHead className="text-right">{t('groups.colScanned')}</TableHead>
                <TableHead>{t('groups.colLastScan')}</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((g) => (
                <TableRow key={g.groupId} data-state={sel.has(g.groupId) ? 'selected' : undefined}>
                  <TableCell><Checkbox checked={sel.has(g.groupId)} onCheckedChange={() => toggle(g.groupId)} aria-label={t('groups.selectRowAria', { name: g.name })} /></TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <ZaloAvatar src={g.avatar} name={g.name} isGroup size={36} />
                      <span className="max-w-72 truncate text-sm font-medium">{g.name}</span>
                      {g.isAdmin ? <Badge variant="secondary">{t('common.admin')}</Badge> : null}
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{g.totalMember.toLocaleString(intlLocale(locale))}</TableCell>
                  <TableCell className="text-right tabular-nums">{g.scannedMembers ? g.scannedMembers.toLocaleString(intlLocale(locale)) : '—'}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{fmtDateTime(g.lastScannedAt, locale)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      {g.conversationId != null ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button asChild variant="ghost" size="icon" className="size-8"><Link to={`/care?c=${g.conversationId}`} aria-label={t('groups.openInbox')}><MessageSquare /></Link></Button>
                          </TooltipTrigger>
                          <TooltipContent>{t('groups.openInbox')}</TooltipContent>
                        </Tooltip>
                      ) : null}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button variant="ghost" size="icon" className="size-8 text-destructive" onClick={() => setLeaving(g)} aria-label={t('groups.leaveGroup')}><LogOut /></Button>
                        </TooltipTrigger>
                        <TooltipContent>{t('groups.leaveGroup')}</TooltipContent>
                      </Tooltip>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {!rows.length ? <TableRow><TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">{t('groups.noMatch')}</TableCell></TableRow> : null}
            </TableBody>
          </Table>
        </div>
      )}

      <LinkJoin accountId={accountId} onScanStarted={onScanStarted} />

      <AlertDialog open={!!leaving} onOpenChange={(o) => { if (!o) setLeaving(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('groups.leaveTitle', { name: leaving?.name ?? '' })}</AlertDialogTitle>
            <AlertDialogDescription>{t('groups.leaveDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => leaving && leave.mutate({ accountId, groupId: leaving.groupId }, { onSuccess: () => toast.success(t('groups.leftToast')), onError: (e) => toast.error(errText(e)) })}
            >
              {t('groups.leaveGroup')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
