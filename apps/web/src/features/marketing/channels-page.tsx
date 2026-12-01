import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ExternalLink } from 'lucide-react'
import { toast } from 'sonner'
import { MKT_ROCKET_DEFAULT_URL, type MktChannel } from '@aios/shared'
import { PageHeader } from '@/components/page-header'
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
import { ErrorCard, PlatformAvatar, SyncButton } from './mkt-common'
import { PLATFORM_NAME, ROCKET_URL, fmtDateTime, mktApi, useChannels, useConnection, useMktSync } from './marketing-api'

const PART_LABEL = { channels: 'Kênh', posts: 'Bài đăng', ads: 'Quảng cáo' } as const

function ConnectDialog({ open, onOpenChange, reconnect }: { open: boolean; onOpenChange: (o: boolean) => void; reconnect: boolean }) {
  const qc = useQueryClient()
  const { start } = useMktSync()
  const [token, setToken] = useState('')
  const [url, setUrl] = useState('')
  const save = useMutation({
    mutationFn: () => mktApi.saveConnection({ token: token.trim(), ...(url.trim() ? { url: url.trim() } : {}) }),
    onSuccess: () => {
      toast.success('Đã kết nối Rocket AI')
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
          <DialogTitle>{reconnect ? 'Đổi token' : 'Kết nối Rocket AI'}</DialogTitle>
          <DialogDescription>Lấy token MCP ở aios.rocketai.dev › Cài đặt › API.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="mkt-token">Token</Label>
            <Textarea id="mkt-token" rows={3} autoComplete="off" spellCheck={false} value={token} onChange={(e) => setToken(e.target.value)}
              className="font-mono text-xs [-webkit-text-security:disc]" />
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">Nâng cao</summary>
            <div className="mt-2 space-y-1.5">
              <Label htmlFor="mkt-url">Địa chỉ MCP</Label>
              <Input id="mkt-url" value={url} placeholder={MKT_ROCKET_DEFAULT_URL} onChange={(e) => setUrl(e.target.value)} />
            </div>
          </details>
        </div>
        <DialogFooter>
          <Button variant="outline" className="h-9" onClick={() => onOpenChange(false)}>Huỷ</Button>
          <Button className="h-9" disabled={token.trim().length < 8 || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Đang kiểm tra…' : 'Lưu'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function SourceCard() {
  const qc = useQueryClient()
  const conn = useConnection()
  const { status } = useMktSync()
  const [dlg, setDlg] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const del = useMutation({
    mutationFn: mktApi.deleteConnection,
    onSuccess: () => { toast.success('Đã ngắt kết nối'); void qc.invalidateQueries({ queryKey: ['mkt'] }) },
    onError: (e: Error) => toast.error(e.message),
  })
  if (conn.isPending) return <Skeleton className="h-32" />
  if (conn.isError) return <ErrorCard error={conn.error} onRetry={() => void conn.refetch()} />
  const c = conn.data
  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <CardTitle>Nguồn dữ liệu: Rocket AI</CardTitle>
          <div className="flex items-center gap-2 text-sm">
            <span className={`size-2 rounded-full ${c.connected ? 'bg-emerald-500' : c.lastError ? 'bg-destructive' : 'bg-muted-foreground/40'}`} />
            {c.connected ? (
              <span>Đã kết nối{c.keyLast4 ? ` · khoá …${c.keyLast4}` : ''}{c.lastCheckedAt ? ` · kiểm lúc ${fmtDateTime(c.lastCheckedAt)}` : ''}</span>
            ) : c.lastError ? (
              <span className="text-destructive">{c.lastError}</span>
            ) : (
              <span className="text-muted-foreground">Chưa kết nối</span>
            )}
          </div>
          {c.connected && c.lastError ? <p className="text-sm text-destructive">{c.lastError}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {c.connected ? <SyncButton /> : null}
          <Button variant={c.connected ? 'outline' : 'default'} className="h-9" onClick={() => setDlg(true)}>{c.connected ? 'Đổi token' : 'Kết nối'}</Button>
          {c.connected ? <Button variant="outline" className="h-9 text-destructive" onClick={() => setConfirm(true)}>Ngắt kết nối</Button> : null}
        </div>
      </CardHeader>
      {c.connected && status ? (
        <CardContent>
          <div className="divide-y rounded-lg border text-sm">
            {status.parts.map((p) => (
              <div key={p.part} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2">
                <span className="font-medium">{PART_LABEL[p.part]}</span>
                <span className="text-muted-foreground">Lần chạy: {fmtDateTime(p.lastRunAt)}</span>
                {p.lastError ? <span className="w-full text-destructive">{p.lastError}</span> : null}
              </div>
            ))}
          </div>
        </CardContent>
      ) : null}
      <ConnectDialog open={dlg} onOpenChange={setDlg} reconnect={c.connected} />
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ngắt kết nối Rocket AI?</AlertDialogTitle>
            <AlertDialogDescription>Token sẽ bị xoá. Dữ liệu đã đồng bộ vẫn giữ trên máy này.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Huỷ</AlertDialogCancel>
            <AlertDialogAction onClick={() => del.mutate()}>Ngắt kết nối</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}

function LabelEditor({ channel }: { channel: MktChannel }) {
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
    <Input value={v} maxLength={60} placeholder="Thêm nhãn" className="h-8 w-36" onChange={(e) => setV(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
  )
}

function StatusBadge({ c }: { c: MktChannel }) {
  if (c.status === 'active') return <Badge variant="secondary">Hoạt động</Badge>
  if (c.status === 'disconnected') return <Badge variant="destructive">Mất kết nối</Badge>
  const b = <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400">Cần kết nối lại</Badge>
  return c.statusNote ? <Tooltip><TooltipTrigger asChild>{b}</TooltipTrigger><TooltipContent>{c.statusNote}</TooltipContent></Tooltip> : b
}

function ChannelRow({ c }: { c: MktChannel }) {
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
          {c.url ? <a href={c.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">{c.name}</a> : <span className="font-medium">{c.name}</span>}
        </div>
      </TableCell>
      <TableCell>
        <div className="flex gap-1">
          {c.canPublish ? <Badge variant="outline">Đăng bài</Badge> : null}
          {c.canMessage ? <Badge variant="outline">Hộp thư</Badge> : null}
        </div>
      </TableCell>
      <TableCell>
        <div className="flex flex-col items-start gap-1">
          <StatusBadge c={c} />
          {c.status === 'needs_reconnect' ? (
            <a href={ROCKET_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              Kết nối lại trên Rocket AI <ExternalLink className="size-3" />
            </a>
          ) : null}
        </div>
      </TableCell>
      <TableCell><LabelEditor key={c.label ?? ''} channel={c} /></TableCell>
      <TableCell className="text-right">
        <Switch checked={c.enabled} onCheckedChange={(v) => patch.mutate(v)} aria-label="Theo dõi" />
      </TableCell>
    </TableRow>
  )
}

function ChannelsList() {
  const q = useChannels()
  if (q.isPending) return <Skeleton className="h-48" />
  if (q.isError) return <ErrorCard error={q.error} onRetry={() => void q.refetch()} />
  if (q.data.length === 0) {
    return <Card><CardContent className="text-sm text-muted-foreground">Chưa có kênh nào. Kết nối Rocket AI rồi bấm Đồng bộ.</CardContent></Card>
  }
  const groups = new Map<string, MktChannel[]>()
  for (const c of q.data) groups.set(c.platform, [...(groups.get(c.platform) ?? []), c])
  return (
    <div className="space-y-4">
      {[...groups].map(([platform, list]) => (
        <Card key={platform}>
          <CardHeader><CardTitle>{PLATFORM_NAME[platform] ?? platform} <span className="text-sm font-normal text-muted-foreground">· {list.length}</span></CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kênh</TableHead><TableHead>Chức năng</TableHead><TableHead>Trạng thái</TableHead><TableHead>Nhãn</TableHead>
                  <TableHead className="text-right">Theo dõi</TableHead>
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
  return (
    <>
      <PageHeader title="Kênh & kết nối" description="Nối Rocket AI, chọn kênh cần theo dõi." />
      <div className="space-y-4 p-6">
        <SourceCard />
        <ChannelsList />
      </div>
    </>
  )
}
