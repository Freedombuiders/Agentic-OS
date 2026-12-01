import { useState } from 'react'
import { Link } from 'react-router'
import { AlertTriangle } from 'lucide-react'
import { useAccounts, useOverview } from './care-api'
import { CONNECTION, nickName } from './nick-utils'
import { ZaloLoginDialog } from './zalo-login-dialog'

/** Dòng cảnh báo mảnh trên hộp thư: chỉ hiện khi có việc cần làm (nick rớt, khoá gửi, chưa có bot, chưa có nick). */
export function InboxAlerts() {
  const accounts = useAccounts()
  const overview = useOverview()
  const [loginOpen, setLoginOpen] = useState(false)
  const list = accounts.data?.accounts ?? []
  const down = list.filter((a) => a.connection === 'need-login' || a.connection === 'disconnected')
  const locked = list.filter((a) => a.lockedReason)
  const none = accounts.isSuccess && list.length === 0
  if (!none && down.length === 0 && locked.length === 0 && !overview.data?.botMissing) return null
  return (
    <div className="space-y-1 border-b bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:bg-amber-950/60 dark:text-amber-100">
      {none ? (
        <p className="flex items-center gap-1.5">
          <AlertTriangle className="size-3.5" />
          Chưa có nick Zalo nào. <button type="button" className="font-medium underline" onClick={() => setLoginOpen(true)}>Quét QR đăng nhập</button>
        </p>
      ) : null}
      {down.map((a) => (
        <p key={a.id} className="flex items-center gap-1.5 text-red-700 dark:text-red-300">
          <AlertTriangle className="size-3.5" />
          {nickName(a)}: {CONNECTION[a.connection].text}.
          {a.connection === 'need-login' ? <button type="button" className="font-medium underline" onClick={() => setLoginOpen(true)}>Quét QR lại</button> : null}
        </p>
      ))}
      {locked.map((a) => (
        <p key={a.id} className="flex items-center gap-1.5 text-red-700 dark:text-red-300">
          <AlertTriangle className="size-3.5" />
          {nickName(a)} đã khoá gửi: {a.lockedReason}
        </p>
      ))}
      {overview.data?.botMissing ? (
        <p className="flex items-center gap-1.5">
          <AlertTriangle className="size-3.5" />
          Chưa có Bot CSKH nên chưa soạn nháp được. <Link to="/care?tab=bots" className="font-medium underline">Chọn bot</Link>
        </p>
      ) : null}
      <ZaloLoginDialog open={loginOpen} onOpenChange={setLoginOpen} />
    </div>
  )
}
