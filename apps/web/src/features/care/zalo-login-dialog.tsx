import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useCareMutations, useLoginSession } from './care-api'

export function ZaloLoginDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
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
      const t = setTimeout(() => onOpenChange(false), 1200)
      return () => clearTimeout(t)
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
          <DialogTitle>Đăng nhập Zalo bằng QR</DialogTitle>
          <DialogDescription>Mở Zalo trên điện thoại, chọn quét mã QR rồi quét mã dưới đây. Nên dùng nick phụ để thử trước.</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-sm">
          {s?.phase === 'ok' ? (
            <p className="font-medium text-green-600">Đã kết nối{s.displayName ? `: ${s.displayName}` : ''}.</p>
          ) : s?.phase === 'scanned' ? (
            <p>Đã quét{s.displayName ? ` (${s.displayName})` : ''}. Bấm xác nhận đăng nhập trên điện thoại.</p>
          ) : s?.qrImage ? (
            <img src={`data:image/png;base64,${s.qrImage}`} alt="Mã QR đăng nhập Zalo" className="size-52 rounded border bg-white p-2" />
          ) : dead ? (
            <>
              <p className="text-center text-muted-foreground">{s.error ?? 'Phiên đăng nhập đã kết thúc.'}</p>
              <Button onClick={begin}>Lấy mã mới</Button>
            </>
          ) : (
            <p className="text-muted-foreground">{startLogin.isError ? 'Không bắt đầu được đăng nhập.' : 'Đang lấy mã QR…'}</p>
          )}
        </div>
        <p className="text-xs text-muted-foreground">Mã tự làm mới khi hết hạn. Đừng mở Zalo Web hoặc Zalo PC cho nick này khi đang dùng ở đây, hai bên sẽ đá nhau ra.</p>
      </DialogContent>
    </Dialog>
  )
}
