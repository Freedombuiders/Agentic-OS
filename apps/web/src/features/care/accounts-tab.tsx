import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Bot, LogOut, MessagesSquare, Plus, QrCode, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { cn } from '@/lib/utils'
import { useAccounts, useCareMutations } from './care-api'
import { NickAvatar, SendMeter } from './nick'
import { CONNECTION, nickName } from './nick-utils'
import { ZaloLoginDialog } from './zalo-login-dialog'

/** Tab "Nick Zalo": mỗi nick một thẻ (ảnh, tên thật, trạng thái, hạn mức gửi, bật/tắt gửi, đồng bộ, đăng xuất). */
export function AccountsTab() {
  const accounts = useAccounts()
  const { patchAccount, logout, refreshProfiles } = useCareMutations()
  const [loginOpen, setLoginOpen] = useState(false)
  const [outId, setOutId] = useState<string | null>(null)
  const list = accounts.data?.accounts ?? []
  const out = list.find((a) => a.id === outId)

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Mỗi nick đăng nhập bằng QR một lần, app giữ phiên. Đừng mở Zalo Web hay Zalo PC cho nick đang chạy ở đây, hai bên sẽ đá phiên của nhau.
      </p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {list.map((a) => {
          const st = CONNECTION[a.connection] ?? CONNECTION.connecting
          return (
            <div key={a.id} className="flex flex-col overflow-hidden rounded-xl border bg-card shadow-xs">
              <div className="h-14 bg-linear-to-r from-zalo to-sky-400" />
              <div className="-mt-9 flex flex-col items-center px-4 text-center">
                <span className="rounded-full ring-4 ring-card">
                  <NickAvatar a={a} size={72} />
                </span>
                <div className="mt-2 max-w-full truncate text-base font-semibold">{nickName(a)}</div>
                <div className="text-sm text-muted-foreground">{a.phone ?? (a.displayName && a.label !== a.displayName ? a.label : 'Nick Zalo')}</div>
                <div className={cn('mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium', a.connection === 'connected' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-red-500/10 text-red-600 dark:text-red-400')}>
                  <span className={cn('size-1.5 rounded-full', st.dot)} />
                  {st.text}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 divide-x border-y text-center">
                <div className="py-2">
                  <div className="text-lg font-semibold tabular-nums">{a.unread ?? 0}</div>
                  <div className="text-[11px] text-muted-foreground">Tin chưa đọc</div>
                </div>
                <div className="py-2">
                  <div className="text-lg font-semibold tabular-nums">{a.needReply ?? 0}</div>
                  <div className="text-[11px] text-muted-foreground">Cần trả lời</div>
                </div>
              </div>

              <div className="flex-1 space-y-3 p-4">
                <SendMeter a={a} />
                <p className="text-xs text-muted-foreground">{a.warmupWeek > 0 ? `Đang nuôi nick, tuần ${a.warmupWeek}: trần gửi tăng dần.` : 'Đã hết giai đoạn nuôi nick.'}</p>
                {a.lockedReason ? <p className="text-xs text-destructive">Đã khoá gửi: {a.lockedReason}</p> : null}
                {a.lastError && a.connection !== 'connected' ? <p className="text-xs text-destructive">Lỗi gần nhất: {a.lastError}</p> : null}
                <label className="flex items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
                  Cho phép gửi tin từ app
                  <Switch
                    checked={a.sendEnabled}
                    onCheckedChange={(v) => patchAccount.mutate({ id: a.id, sendEnabled: v }, { onError: (e) => toast.error(e.message) })}
                    aria-label={`Cho phép gửi tin từ nick ${nickName(a)}`}
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-1.5 border-t p-3">
                {a.connection === 'need-login' ? (
                  <Button size="sm" onClick={() => setLoginOpen(true)}><QrCode />Đăng nhập lại</Button>
                ) : (
                  <Button size="sm" variant="outline" asChild><Link to="/care"><MessagesSquare />Hộp thư</Link></Button>
                )}
                <Button size="sm" variant="outline" asChild><Link to="/care?tab=bots"><Bot />Bot</Link></Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={a.connection !== 'connected' || refreshProfiles.isPending}
                  title="Lấy lại tên nhóm, ảnh đại diện từ Zalo"
                  onClick={() => refreshProfiles.mutate(a.id, { onSuccess: (r) => toast.success(`Đang đồng bộ tên, ảnh và tin cũ (${r.queued} hội thoại)…`), onError: (e) => toast.error(e.message) })}
                >
                  <RefreshCw className={cn(refreshProfiles.isPending && 'animate-spin')} />
                  Đồng bộ
                </Button>
                <Button size="icon-sm" variant="ghost" className="ml-auto text-muted-foreground" title="Đăng xuất" aria-label={`Đăng xuất ${nickName(a)}`} onClick={() => setOutId(a.id)}><LogOut /></Button>
              </div>
            </div>
          )
        })}

        <button
          type="button"
          onClick={() => setLoginOpen(true)}
          className="flex min-h-72 flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed text-muted-foreground transition-colors hover:border-zalo hover:bg-zalo-soft hover:text-zalo"
        >
          <span className="flex size-14 items-center justify-center rounded-full bg-zalo-soft text-zalo">
            <Plus className="size-7" />
          </span>
          <span className="font-medium">Thêm nick Zalo</span>
          <span className="text-xs">Quét mã QR bằng app Zalo trên điện thoại</span>
        </button>
      </div>

      <AlertDialog open={outId != null} onOpenChange={(o) => !o && setOutId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Đăng xuất {out ? nickName(out) : 'nick này'}?</AlertDialogTitle>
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
