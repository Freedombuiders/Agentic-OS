import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useAccounts, useCareMutations, useOverview } from './care-api'
import { Link } from 'react-router'
import { ZaloLoginDialog } from './zalo-login-dialog'

const CONNECTION: Record<string, { text: string; dot: string }> = {
  connected: { text: 'Đã kết nối', dot: 'bg-green-500' },
  connecting: { text: 'Đang kết nối…', dot: 'bg-amber-500' },
  disconnected: { text: 'Mất kết nối, đang thử lại', dot: 'bg-red-500' },
  'need-login': { text: 'Cần đăng nhập lại', dot: 'bg-red-500' },
}

export function ZaloStatusBanner() {
  const accounts = useAccounts()
  const overview = useOverview()
  const { patchAccount, logout } = useCareMutations()
  const [loginOpen, setLoginOpen] = useState(false)
  const list = accounts.data?.accounts ?? []

  return (
    <div className="border-b bg-muted">
      {list.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2 text-sm">
            <span className="size-2 rounded-full bg-amber-500" aria-hidden />
            {accounts.isLoading ? 'Đang tải…' : 'Chưa có nick Zalo nào'}
          </div>
          <Button size="sm" onClick={() => setLoginOpen(true)}>Quét QR đăng nhập</Button>
        </div>
      ) : (
        list.map((a) => {
          const st = CONNECTION[a.connection] ?? CONNECTION.connecting!
          return (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className={`size-2 rounded-full ${st.dot}`} aria-hidden />
                <span className="font-medium">{a.label}</span>
                <span className="text-muted-foreground">{st.text}</span>
                <span className="text-muted-foreground">
                  Đã gửi hôm nay {a.sentToday}/{a.dailyCap}
                  {a.warmupWeek > 0 ? ` (nuôi nick, tuần ${a.warmupWeek})` : ''}
                </span>
                {a.lockedReason ? <span className="text-destructive">Đã khoá gửi: {a.lockedReason}</span> : null}
                {a.lastError && a.connection !== 'connected' ? <span className="text-destructive">{a.lastError}</span> : null}
              </div>
              <div className="flex items-center gap-3 text-sm">
                <label className="flex items-center gap-2">
                  <Switch
                    checked={a.sendEnabled}
                    onCheckedChange={(v) => patchAccount.mutate({ id: a.id, sendEnabled: v }, { onError: (e) => toast.error(e.message) })}
                    aria-label="Cho phép gửi tin"
                  />
                  Cho phép gửi tin
                </label>
                <Button size="sm" variant="outline" asChild><Link to="/care?tab=bots">Thiết lập bot</Link></Button>
                {a.connection === 'need-login' ? <Button size="sm" onClick={() => setLoginOpen(true)}>Đăng nhập lại</Button> : null}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (window.confirm('Đăng xuất nick này khỏi app? Hội thoại vẫn được giữ.')) logout.mutate(a.id)
                  }}
                >
                  Đăng xuất
                </Button>
              </div>
            </div>
          )
        })
      )}
      {list.length > 0 && list.every((a) => a.connection === 'connected') ? (
        <p className="px-4 pb-2 text-xs text-muted-foreground">Không mở Zalo Web hoặc Zalo PC cho nick này khi đang chạy ở đây, hai bên sẽ đá phiên của nhau.</p>
      ) : null}
      {overview.data?.botMissing ? (
        <p className="border-t bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          Chưa có Bot CSKH, nên chưa soạn nháp được. Chọn bot GenBot ở tab Bot & phân công.
        </p>
      ) : null}
      <ZaloLoginDialog open={loginOpen} onOpenChange={setLoginOpen} />
    </div>
  )
}
