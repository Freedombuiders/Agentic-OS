import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { fetchComposioConnectStatus, useDisconnectComposioAccount, useStartComposioConnect, useComposioAccounts, useComposioConnection, useDeleteComposioKey, useSaveComposioKey } from './composio-api'

const NAMES: Record<string, string> = { facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok', google_analytics: 'Google Analytics' }

const PLATFORMS = ['facebook', 'instagram', 'youtube', 'google_analytics'] as const
const POLL_MS = 3000
const MAX_MS = 5 * 60 * 1000

function ConnectRows({ accounts }: { accounts: { id: string; toolkit: string; status: string; label: string | null }[] }) {
  const qc = useQueryClient()
  const start = useStartComposioConnect()
  const disconnect = useDisconnectComposioAccount()
  const [pending, setPending] = useState<{ id: string; toolkit: string; startedAt: number } | null>(null)
  const [fallback, setFallback] = useState<string | null>(null)
  const done = useRef(false)

  function finish(status: string) {
    if (done.current || !pending) return
    const name = NAMES[pending.toolkit] ?? pending.toolkit
    if (status === 'ACTIVE') toast.success(`Đã nối ${name}`)
    else if (status === 'FAILED' || status === 'EXPIRED' || status === 'INACTIVE') toast.error(`Nối ${name} chưa được (${status}). Thử lại.`)
    else return
    done.current = true
    setPending(null); setFallback(null)
    qc.invalidateQueries({ queryKey: ['composio', 'accounts'] })
  }

  useEffect(() => {
    if (!pending) return
    const timer = setInterval(async () => {
      if (Date.now() - pending.startedAt > MAX_MS) {
        done.current = true; setPending(null); setFallback(null); toast.error('Hết thời gian chờ. Bấm nối lại.'); return
      }
      try { finish((await fetchComposioConnectStatus(pending.id)).status) } catch { /* thử lại lần sau */ }
    }, POLL_MS)
    function onMsg(e: MessageEvent) {
      if (e.origin !== location.origin || e.data?.type !== 'composio-connected') return
      finish(e.data.status === 'success' ? 'ACTIVE' : 'FAILED')
    }
    window.addEventListener('message', onMsg)
    return () => { clearInterval(timer); window.removeEventListener('message', onMsg) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending])

  function connect(toolkit: string) {
    start.mutate(toolkit, {
      onSuccess: (r) => {
        done.current = false
        setPending({ id: r.connectedAccountId, toolkit, startedAt: Date.now() })
        const w = window.open(r.redirectUrl, 'composio', 'width=600,height=750')
        if (!w) { setFallback(r.redirectUrl); toast.message('Trình duyệt chặn cửa sổ. Bấm đường dẫn bên dưới để mở.') }
        else setFallback(null)
      },
      onError: (e) => toast.error(e.message),
    })
  }

  return (
    <div className="space-y-3">
      {PLATFORMS.map((tk) => {
        const list = accounts.filter((a) => a.toolkit === tk)
        const waiting = pending?.toolkit === tk
        const name = NAMES[tk]
        return (
          <div key={tk} className="space-y-1 rounded-md border p-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">{name}</span>
              <Button size="sm" className="ml-auto" variant={list.length ? 'outline' : 'default'} disabled={!!pending || start.isPending} onClick={() => connect(tk)}>
                {list.length ? 'Nối thêm' : `Nối ${name}`}
              </Button>
            </div>
            {tk === 'facebook' && <p className="text-xs text-muted-foreground">Trong cửa sổ Facebook, chọn đủ các Page cần theo dõi.</p>}
            {waiting && (
              <p className="text-xs text-muted-foreground">
                Đang chờ anh cho phép trên {name}…{' '}
                {fallback && <a className="underline" href={fallback} target="_blank" rel="noreferrer">Mở trang cho phép</a>}{' '}
                <button type="button" className="underline" onClick={() => { done.current = true; setPending(null); setFallback(null) }}>Huỷ</button>
              </p>
            )}
            {list.map((a) => (
              <div key={a.id} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{a.label ?? a.id}</span>
                <Badge variant={a.status === 'ACTIVE' ? 'secondary' : 'destructive'}>{a.status === 'ACTIVE' ? 'Đang hoạt động' : a.status}</Badge>
                <AlertDialog>
                  <AlertDialogTrigger asChild><Button size="sm" variant="ghost">Ngắt</Button></AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Ngắt kết nối này?</AlertDialogTitle>
                      <AlertDialogDescription>Ngắt kết nối này trên Composio? Muốn dùng lại phải nối lại.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Huỷ</AlertDialogCancel>
                      <AlertDialogAction onClick={() => disconnect.mutate(a.id, { onSuccess: () => toast.success('Đã ngắt'), onError: (e) => toast.error(e.message) })}>Ngắt</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            ))}
          </div>
        )
      })}
      <div className="flex flex-wrap items-center gap-2 rounded-md border p-2 opacity-60">
        <span className="text-sm font-medium">TikTok</span>
        <Button size="sm" className="ml-auto" variant="outline" disabled>Nối TikTok</Button>
        <p className="w-full text-xs text-muted-foreground">Cần app TikTok riêng của anh, Composio chưa nối giúp được.</p>
      </div>
      <p className="text-xs text-muted-foreground">Nối tài khoản cần API key dự án (bắt đầu bằng ak_) và mở app ở 127.0.0.1 hoặc localhost.</p>
    </div>
  )
}

export function ComposioCard() {
  const conn = useComposioConnection()
  const connected = !!conn.data?.connected
  const accounts = useComposioAccounts(connected)
  const save = useSaveComposioKey()
  const del = useDeleteComposioKey()
  const [key, setKey] = useState('')
  const [editing, setEditing] = useState(false)
  const showForm = !connected || editing

  function submit() {
    save.mutate(key.trim(), {
      onSuccess: () => { setKey(''); setEditing(false); toast.success('Đã lưu và kiểm tra key Composio') },
      onError: (e) => toast.error(e.message),
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Composio</CardTitle>
        <CardDescription>Lấy số đo bài đăng (Facebook, Instagram, YouTube, TikTok, Google Analytics).</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {connected && !editing && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-mono">••••{conn.data?.keyLast4}</span>
            {conn.data?.lastCheckedAt && <span className="text-muted-foreground">Kiểm tra {new Date(conn.data.lastCheckedAt).toLocaleString('vi-VN')}</span>}
            {conn.data?.lastError && <Badge variant="destructive">{conn.data.lastError}</Badge>}
            <div className="ml-auto flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>Đổi key</Button>
              <AlertDialog>
                <AlertDialogTrigger asChild><Button size="sm" variant="outline">Ngắt</Button></AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Ngắt Composio?</AlertDialogTitle>
                    <AlertDialogDescription>Key sẽ bị xoá khỏi máy này. Tài khoản đã nối trên Composio vẫn còn.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Huỷ</AlertDialogCancel>
                    <AlertDialogAction onClick={() => del.mutate()}>Ngắt</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        )}
        {showForm && (
          <div className="space-y-2">
            <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); submit() }}>
              <Input type="password" autoComplete="off" placeholder="Dán API key Composio" value={key} onChange={(e) => setKey(e.target.value)} />
              <Button type="submit" disabled={save.isPending || key.trim().length < 8}>{save.isPending ? 'Đang kiểm tra…' : 'Lưu và kiểm tra'}</Button>
              {editing && <Button type="button" variant="ghost" onClick={() => { setEditing(false); setKey('') }}>Huỷ</Button>}
            </form>
            <p className="text-xs text-muted-foreground">Lấy key: dashboard Composio → Settings → Project Settings → API Keys (key bắt đầu bằng ak_).</p>
          </div>
        )}
        {connected && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Tài khoản đã nối</span>
              <Button size="sm" variant="ghost" onClick={() => accounts.refetch()} disabled={accounts.isFetching}>{accounts.isFetching ? 'Đang tải…' : 'Tải lại'}</Button>
            </div>
            {accounts.isError && <p className="text-sm text-destructive">{accounts.error.message}</p>}
            {accounts.data && <ConnectRows accounts={accounts.data} />}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
