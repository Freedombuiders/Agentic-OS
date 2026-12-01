import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useAccounts, useCareMutations } from './care-api'
import { ZaloLoginDialog } from './zalo-login-dialog'

const CONNECTION: Record<string, { text: string; dot: string }> = {
  connected: { text: 'Đã kết nối', dot: 'bg-green-500' },
  connecting: { text: 'Đang kết nối…', dot: 'bg-amber-500' },
  disconnected: { text: 'Mất kết nối, đang thử lại', dot: 'bg-red-500' },
  'need-login': { text: 'Cần đăng nhập lại', dot: 'bg-red-500' },
}

export function AccountsTab() {
  const accounts = useAccounts()
  const { patchAccount, logout } = useCareMutations()
  const [loginOpen, setLoginOpen] = useState(false)
  const [outId, setOutId] = useState<string | null>(null)
  const list = accounts.data?.accounts ?? []
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setLoginOpen(true)}>Thêm nick (quét QR)</Button>
      </div>
      {list.length === 0 ? <p className="text-sm text-muted-foreground">{accounts.isLoading ? 'Đang tải…' : 'Chưa có nick Zalo nào.'}</p> : null}
      {list.map((a) => {
        const st = CONNECTION[a.connection] ?? CONNECTION.connecting!
        return (
          <Card key={a.id}>
            <CardContent className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 text-sm">
                <div className="flex items-center gap-2">
                  <span className={`size-2 rounded-full ${st.dot}`} aria-hidden />
                  <span className="font-medium">{a.label}</span>
                  <span className="text-muted-foreground">{st.text}</span>
                </div>
                <p className="text-muted-foreground">
                  Đã gửi hôm nay {a.sentToday}/{a.dailyCap}
                  {a.warmupWeek > 0 ? ` · nuôi nick tuần ${a.warmupWeek}` : ' · đã hết nuôi nick'}
                </p>
                {a.lockedReason ? <p className="text-destructive">Đã khoá gửi: {a.lockedReason}</p> : null}
                {a.lastError ? <p className="text-destructive">Lỗi gần nhất: {a.lastError}</p> : null}
              </div>
              <div className="flex items-center gap-4 text-sm">
                <label className="flex items-center gap-2">
                  <Switch
                    checked={a.sendEnabled}
                    onCheckedChange={(v) => patchAccount.mutate({ id: a.id, sendEnabled: v }, { onError: (e) => toast.error(e.message) })}
                    aria-label="Cho phép gửi tin"
                  />
                  Cho phép gửi tin
                </label>
                {a.connection === 'need-login' ? <Button size="sm" onClick={() => setLoginOpen(true)}>Đăng nhập lại</Button> : null}
                <Button size="sm" variant="ghost" onClick={() => setOutId(a.id)}>Đăng xuất</Button>
              </div>
            </CardContent>
          </Card>
        )
      })}
      <AlertDialog open={outId != null} onOpenChange={(o) => !o && setOutId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Đăng xuất nick này?</AlertDialogTitle>
            <AlertDialogDescription>Nick bị gỡ khỏi app, hội thoại vẫn được giữ. Muốn dùng lại phải quét QR.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Huỷ</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (outId) logout.mutate(outId, { onError: (e) => toast.error(e.message) }); setOutId(null) }}>Đăng xuất</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <ZaloLoginDialog open={loginOpen} onOpenChange={setLoginOpen} />
    </div>
  )
}
