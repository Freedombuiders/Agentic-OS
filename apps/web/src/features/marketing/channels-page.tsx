import { useLocale } from '@/lib/i18n'
import { Link } from 'react-router'
import { PlatformIcon } from '@/components/social-icons'
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ExternalLink } from 'lucide-react'
import { toast } from 'sonner'
import { MKT_ROCKET_DEFAULT_URL, type MktChannel } from '@aios/shared'
import { Page, PageTitle } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { marketingI18n } from '@/i18n/marketing'
import { ErrorCard, PlatformAvatar, SyncButton } from './mkt-common'
import { platformName, ROCKET_URL, fmtDateTime, mktApi, useChannels, useConnection, useMktSync } from './marketing-api'

const PART_LABEL_KEY = { channels: 'channels.part.channels', posts: 'channels.part.posts', ads: 'channels.part.ads' } as const

function ConnectDialog({ open, onOpenChange, reconnect }: { open: boolean; onOpenChange: (o: boolean) => void; reconnect: boolean }) {
  const t = marketingI18n.useT()
  const qc = useQueryClient()
  const { start } = useMktSync()
  const [token, setToken] = useState('')
  const [url, setUrl] = useState('')
  const save = useMutation({
    mutationFn: () => mktApi.saveConnection({ token: token.trim(), ...(url.trim() ? { url: url.trim() } : {}) }),
    onSuccess: () => {
      toast.success(t('channels.connectedToast'))
      setToken('')
      onOpenChange(false)
      void qc.invalidateQueries({ queryKey: ['mkt'] })
      start(undefined)
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{reconnect ? t('channels.changeToken') : t('channels.connectTitle')}</DialogTitle>
          <DialogDescription>{t('channels.connectDesc')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="mkt-token">{t('channels.tokenLabel')}</Label>
            <Textarea id="mkt-token" rows={3} autoComplete="off" spellCheck={false} value={token} onChange={(e) => setToken(e.target.value)}
              className="font-mono text-xs [-webkit-text-security:disc]" />
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">{t('channels.advanced')}</summary>
            <div className="mt-2 space-y-1.5">
              <Label htmlFor="mkt-url">{t('channels.mcpAddress')}</Label>
              <Input id="mkt-url" value={url} placeholder={MKT_ROCKET_DEFAULT_URL} onChange={(e) => setUrl(e.target.value)} />
            </div>
          </details>
        </div>
        <DialogFooter>
          <Button variant="outline" className="h-9" onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
          <Button className="h-9" disabled={token.trim().length < 8 || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? t('common.checking') : t('common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function SourceCard() {
  const t = marketingI18n.useT()
  const qc = useQueryClient()
  const vi = useLocale() === 'vi'
  const conn = useConnection()
  const { status } = useMktSync()
  const [dlg, setDlg] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const del = useMutation({
    mutationFn: mktApi.deleteConnection,
    onSuccess: () => { toast.success(t('channels.disconnectedToast')); void qc.invalidateQueries({ queryKey: ['mkt'] }) },
    onError: (e: Error) => toast.error(e.message),
  })
  if (conn.isPending) return <Skeleton className="h-32" />
  if (conn.isError) return <ErrorCard error={conn.error} onRetry={() => void conn.refetch()} />
  const c = conn.data
  return (
    <Card className="rounded-[14px] border bg-card shadow-xs">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <CardTitle>{t('channels.sourceTitle')}</CardTitle>
          <div className="flex items-center gap-2 text-sm">
            <span className={`size-2 rounded-full ${c.connected ? 'bg-emerald-500' : c.lastError ? 'bg-destructive' : 'bg-muted-foreground/40'}`} />
            {c.connected ? (
              <span>{t('strip.connected')}{c.keyLast4 ? t('channels.keySuffix', { last4: c.keyLast4 }) : ''}{c.lastCheckedAt ? t('channels.checkedSuffix', { time: fmtDateTime(c.lastCheckedAt) }) : ''}</span>
            ) : c.lastError ? (
              <span className="text-destructive">{c.lastError}</span>
            ) : (
              <span className="text-muted-foreground">{t('channels.notConnected')}</span>
            )}
          </div>
          {c.connected && c.lastError ? <p className="text-sm text-destructive">{c.lastError}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {c.connected ? <SyncButton /> : null}
          <Button variant={c.connected ? 'outline' : 'default'} className="h-9" onClick={() => setDlg(true)}>{c.connected ? t('channels.changeToken') : t('sync.connectBtn')}</Button>
          {c.connected ? <Button variant="outline" className="h-9 text-destructive" onClick={() => setConfirm(true)}>{t('channels.disconnect')}</Button> : null}
        </div>
      </CardHeader>
      {c.connected && status ? (
        <CardContent>
          <details open={status.parts.some(p => !!p.lastError)}>
            <summary className="cursor-pointer text-sm font-medium text-muted-foreground">{vi ? 'Chi tiết đồng bộ' : 'Sync details'}</summary>
          <div className="mt-3 divide-y rounded-[10px] border text-sm">
            {status.parts.map((p) => (
              <div key={p.part} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2">
                <span className="font-medium">{t(PART_LABEL_KEY[p.part])}</span>
                <span className="text-muted-foreground">{t('channels.lastRun', { time: fmtDateTime(p.lastRunAt) })}</span>
                {p.lastError ? <span className="w-full text-destructive wrap-anywhere">{p.lastError}</span> : null}
              </div>
            ))}
          </div>
          </details>
        </CardContent>
      ) : null}
      <ConnectDialog open={dlg} onOpenChange={setDlg} reconnect={c.connected} />
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('channels.disconnectTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('channels.disconnectDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => del.mutate()}>{t('channels.disconnect')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}

function LabelEditor({ channel }: { channel: MktChannel }) {
  const t = marketingI18n.useT()
  const qc = useQueryClient()
  const [v, setV] = useState(channel.label ?? '')
  const patch = useMutation({
    mutationFn: (label: string | null) => mktApi.patchChannel(channel.id, { label }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['mkt', 'channels'] }),
    onError: (e: Error) => toast.error(e.message),
  })
  const commit = () => {
    const next = v.trim() || null
    if (next !== (channel.label ?? null)) patch.mutate(next)
  }
  return (
    <Input value={v} maxLength={60} placeholder={t('channels.addLabelPlaceholder')} className="h-8 w-36" onChange={(e) => setV(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
  )
}

function StatusBadge({ c }: { c: MktChannel }) {
  const t = marketingI18n.useT()
  if (c.status === 'active') return <Badge variant="secondary">{t('channels.status.active')}</Badge>
  if (c.status === 'disconnected') return <Badge variant="destructive">{t('channels.status.disconnected')}</Badge>
  const b = <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400">{t('channels.status.needsReconnect')}</Badge>
  return c.statusNote ? <Tooltip><TooltipTrigger asChild>{b}</TooltipTrigger><TooltipContent>{c.statusNote}</TooltipContent></Tooltip> : b
}

function ChannelRow({ c }: { c: MktChannel }) {
  const t = marketingI18n.useT()
  const qc = useQueryClient()
  const patch = useMutation({
    mutationFn: (enabled: boolean) => mktApi.patchChannel(c.id, { enabled }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['mkt'] }),
    onError: (e: Error) => toast.error(e.message),
  })
  return (
    <TableRow>
      <TableCell>
        <div className="flex items-center gap-2">
          <PlatformAvatar url={c.avatarUrl} name={c.name} />
          <Link className="font-medium hover:text-primary hover:underline" to={`/channels/${encodeURIComponent(c.id)}`}>{c.name}</Link>
          {c.url && /^https?:\/\//i.test(c.url) && <a href={c.url} target="_blank" rel="noreferrer" aria-label={c.name} className="text-muted-foreground hover:text-primary"><ExternalLink className="size-3.5" /></a>}
        </div>
      </TableCell>
      <TableCell>
        <div className="flex gap-1">
          {c.canPublish ? <Badge variant="outline">{t('channels.feature.publishing')}</Badge> : null}
          {c.canMessage ? <Badge variant="outline">{t('channels.feature.inbox')}</Badge> : null}
        </div>
      </TableCell>
      <TableCell>
        <div className="flex flex-col items-start gap-1">
          <StatusBadge c={c} />
          {c.status === 'needs_reconnect' ? (
            <a href={ROCKET_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              {t('channels.reconnectLink')} <ExternalLink className="size-3" />
            </a>
          ) : null}
        </div>
      </TableCell>
      <TableCell><LabelEditor key={c.label ?? ''} channel={c} /></TableCell>
      <TableCell className="text-right">
        <Switch checked={c.enabled} onCheckedChange={(v) => patch.mutate(v)} aria-label={t('channels.trackAria')} />
      </TableCell>
    </TableRow>
  )
}

function ChannelsList() {
  const t = marketingI18n.useT()
  const q = useChannels()
  if (q.isPending) return <Skeleton className="h-48" />
  if (q.isError) return <ErrorCard error={q.error} onRetry={() => void q.refetch()} />
  if (q.data.length === 0) {
    return <Card className="rounded-[14px] border bg-card shadow-xs"><CardContent className="text-sm text-muted-foreground">{t('channels.empty')}</CardContent></Card>
  }
  const groups = new Map<string, MktChannel[]>()
  for (const c of q.data) groups.set(c.platform, [...(groups.get(c.platform) ?? []), c])
  return (
    <div className="grid items-start gap-4 @min-[1440px]:grid-cols-2">
      {[...groups].map(([platform, list]) => (
        <Card key={platform} className="rounded-[14px] border bg-card shadow-xs">
          <CardHeader><CardTitle className="flex items-center gap-2"><PlatformIcon colored platform={platform} className="size-5" />{platformName(platform)} <span className="text-sm font-normal text-muted-foreground">· {list.length}</span></CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('channels.col.channel')}</TableHead><TableHead>{t('channels.col.features')}</TableHead><TableHead>{t('channels.col.status')}</TableHead><TableHead>{t('channels.col.label')}</TableHead>
                  <TableHead className="text-right">{t('channels.col.track')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>{list.map((c) => <ChannelRow key={c.id} c={c} />)}</TableBody>
            </Table>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

export function MarketingChannelsPage() {
  const t = marketingI18n.useT()
  return (
    <Page className="@container">
      <PageTitle title={t('channels.title')} description={t('channels.description')} />
      <SourceCard />
      <ChannelsList />
    </Page>
  )
}
