import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { careI18n } from '@/i18n/care'
import { useCareMutations, useLoginSession } from './care-api'

export function ZaloLoginDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const t = careI18n.useT()
  const { startLogin, cancelLogin } = useCareMutations()
  const [sid, setSid] = useState<string | null>(null)
  const session = useLoginSession(sid)
  const s = session.data
  const startedRef = useRef(false)

  const begin = () => {
    setSid(null)
    startLogin.mutate(undefined, { onSuccess: (r) => setSid(r.sessionId) })
  }
  useEffect(() => {
    if (open && !startedRef.current) {
      startedRef.current = true
      begin()
    }
    if (!open) startedRef.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Đăng nhập xong thì tự đóng.
  useEffect(() => {
    if (s?.phase === 'ok') {
      const timer = setTimeout(() => onOpenChange(false), 1200)
      return () => clearTimeout(timer)
    }
  }, [s?.phase, onOpenChange])

  const close = (v: boolean) => {
    if (!v && sid && s && !['ok', 'cancelled', 'error', 'expired', 'declined'].includes(s.phase)) cancelLogin.mutate(sid)
    setSid(null)
    onOpenChange(v)
  }
  const dead = s && ['expired', 'declined', 'error', 'cancelled'].includes(s.phase)

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('login.title')}</DialogTitle>
          <DialogDescription>{t('login.desc')}</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-sm">
          {s?.phase === 'ok' ? (
            <p className="font-medium text-green-600">{s.displayName ? t('login.connectedNamed', { name: s.displayName }) : t('login.connected')}</p>
          ) : s?.phase === 'scanned' ? (
            <p>{s.displayName ? t('login.scannedNamed', { name: s.displayName }) : t('login.scanned')}</p>
          ) : s?.qrImage ? (
            <img src={`data:image/png;base64,${s.qrImage}`} alt={t('login.qrAlt')} className="size-52 rounded border bg-white p-2" />
          ) : dead ? (
            <>
              <p className="text-center text-muted-foreground">{s.error ?? t('login.sessionEnded')}</p>
              <Button onClick={begin}>{t('login.newCode')}</Button>
            </>
          ) : (
            <p className="text-muted-foreground">{startLogin.isError ? t('login.startError') : t('login.gettingQr')}</p>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{t('login.footerNote')}</p>
      </DialogContent>
    </Dialog>
  )
}
