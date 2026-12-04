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
import { shellI18n } from '@/i18n/shell'
import { intlLocale, useLocale } from '@/lib/i18n'
import { fetchComposioConnectStatus, useDisconnectComposioAccount, useStartComposioConnect, useComposioAccounts, useComposioConnection, useDeleteComposioKey, useSaveComposioKey } from './composio-api'

const NAMES: Record<string, string> = { facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok', linkedin: 'LinkedIn', google_analytics: 'Google Analytics' }

const PLATFORMS = ['facebook', 'instagram', 'youtube', 'linkedin', 'google_analytics'] as const
const POLL_MS = 3000
const MAX_MS = 5 * 60 * 1000

function ConnectRows({ accounts }: { accounts: { id: string; toolkit: string; status: string; label: string | null }[] }) {
  const t = shellI18n.useT()
  const qc = useQueryClient()
  const start = useStartComposioConnect()
  const disconnect = useDisconnectComposioAccount()
  const [pending, setPending] = useState<{ id: string; toolkit: string; startedAt: number } | null>(null)
  const [fallback, setFallback] = useState<string | null>(null)
  const done = useRef(false)

  function finish(status: string) {
    if (done.current || !pending) return
    const name = NAMES[pending.toolkit] ?? pending.toolkit
    if (status === 'ACTIVE') toast.success(shellI18n.t('composio.connectedToast', { name }))
    else if (status === 'FAILED' || status === 'EXPIRED' || status === 'INACTIVE') toast.error(shellI18n.t('composio.failedToast', { name, status }))
    else return
    done.current = true
    setPending(null); setFallback(null)
    qc.invalidateQueries({ queryKey: ['composio', 'accounts'] })
  }

  useEffect(() => {
    if (!pending) return
    const timer = setInterval(async () => {
      if (Date.now() - pending.startedAt > MAX_MS) {
        done.current = true; setPending(null); setFallback(null); toast.error(shellI18n.t('composio.timeoutToast')); return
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
        if (!w) { setFallback(r.redirectUrl); toast.message(t('composio.popupBlocked')) }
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
                {list.length ? t('composio.connectAnother') : t('composio.connectPlatform', { name })}
              </Button>
            </div>
            {tk === 'facebook' && <p className="text-xs text-muted-foreground">{t('composio.fbHint')}</p>}
            {waiting && (
              <p className="text-xs text-muted-foreground">
                {t('composio.waiting', { name })}{' '}
                {fallback && <a className="underline" href={fallback} target="_blank" rel="noreferrer">{t('composio.openPermission')}</a>}{' '}
                <button type="button" className="underline" onClick={() => { done.current = true; setPending(null); setFallback(null) }}>{t('composio.cancel')}</button>
              </p>
            )}
            {list.map((a) => (
              <div key={a.id} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{a.label ?? a.id}</span>
                <Badge variant={a.status === 'ACTIVE' ? 'secondary' : 'destructive'}>{a.status === 'ACTIVE' ? t('composio.active') : a.status}</Badge>
                <AlertDialog>
                  <AlertDialogTrigger asChild><Button size="sm" variant="ghost">{t('composio.disconnect')}</Button></AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>{t('composio.disconnectAccTitle')}</AlertDialogTitle>
                      <AlertDialogDescription>{t('composio.disconnectAccDesc')}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>{t('composio.cancel')}</AlertDialogCancel>
                      <AlertDialogAction onClick={() => disconnect.mutate(a.id, { onSuccess: () => toast.success(t('composio.disconnectedToast')), onError: (e) => toast.error(e.message) })}>{t('composio.disconnect')}</AlertDialogAction>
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
        <Button size="sm" className="ml-auto" variant="outline" disabled>{t('composio.connectPlatform', { name: 'TikTok' })}</Button>
        <p className="w-full text-xs text-muted-foreground">{t('composio.tiktokHint')}</p>
      </div>
      <p className="text-xs text-muted-foreground">{t('composio.apiKeyNote')}</p>
    </div>
  )
}

export function ComposioCard() {
  const t = shellI18n.useT()
  const locale = useLocale()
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
      onSuccess: () => { setKey(''); setEditing(false); toast.success(t('composio.keySaved')) },
      onError: (e) => toast.error(e.message),
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Composio</CardTitle>
        <CardDescription>{t('composio.desc')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {connected && !editing && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-mono">••••{conn.data?.keyLast4}</span>
            {conn.data?.lastCheckedAt && <span className="text-muted-foreground">{t('composio.checkedAt', { date: new Date(conn.data.lastCheckedAt).toLocaleString(intlLocale(locale)) })}</span>}
            {conn.data?.lastError && <Badge variant="destructive">{conn.data.lastError}</Badge>}
            <div className="ml-auto flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>{t('composio.changeKey')}</Button>
              <AlertDialog>
                <AlertDialogTrigger asChild><Button size="sm" variant="outline">{t('composio.disconnect')}</Button></AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{t('composio.disconnectTitle')}</AlertDialogTitle>
                    <AlertDialogDescription>{t('composio.disconnectDesc')}</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t('composio.cancel')}</AlertDialogCancel>
                    <AlertDialogAction onClick={() => del.mutate()}>{t('composio.disconnect')}</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        )}
        {showForm && (
          <div className="space-y-2">
            <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); submit() }}>
              <Input type="password" autoComplete="off" placeholder={t('composio.pasteKey')} value={key} onChange={(e) => setKey(e.target.value)} />
              <Button type="submit" disabled={save.isPending || key.trim().length < 8}>{save.isPending ? t('settings.engine.checking') : t('composio.saveAndCheck')}</Button>
              {editing && <Button type="button" variant="ghost" onClick={() => { setEditing(false); setKey('') }}>{t('composio.cancel')}</Button>}
            </form>
            <p className="text-xs text-muted-foreground">{t('composio.keyGuide')}</p>
          </div>
        )}
        {connected && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">{t('composio.connectedAccounts')}</span>
              <Button size="sm" variant="ghost" onClick={() => accounts.refetch()} disabled={accounts.isFetching}>{accounts.isFetching ? t('composio.loading') : t('composio.reload')}</Button>
            </div>
            {accounts.isError && <p className="text-sm text-destructive">{accounts.error.message}</p>}
            {accounts.data && <ConnectRows accounts={accounts.data} />}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
