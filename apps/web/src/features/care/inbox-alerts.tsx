import { useState } from 'react'
import { Link } from 'react-router'
import { AlertTriangle } from 'lucide-react'
import { careI18n } from '@/i18n/care'
import { useAccounts, useOverview } from './care-api'
import { nickName } from './nick-utils'
import { ZaloLoginDialog } from './zalo-login-dialog'

/** Dòng cảnh báo mảnh trên hộp thư: chỉ hiện khi có việc cần làm (nick rớt, khoá gửi, chưa có bot, chưa có nick). */
export function InboxAlerts() {
  const t = careI18n.useT()
  const accounts = useAccounts()
  const overview = useOverview()
  const [loginOpen, setLoginOpen] = useState(false)
  const list = accounts.data?.accounts ?? []
  const locked = list.filter((a) => a.lockedReason)
  const none = accounts.isSuccess && list.length === 0
  if (!none && locked.length === 0 && !overview.data?.botMissing) return null
  return (
    <div className="shrink-0 space-y-1 rounded-[14px] border border-warn-border bg-warn px-4 py-2 text-xs text-warn-foreground">
      {none ? (
        <p className="flex items-center gap-1.5">
          <AlertTriangle className="size-3.5" />
          {t('alert.noAccount')} <button type="button" className="font-medium underline" onClick={() => setLoginOpen(true)}>{t('alert.scanQr')}</button>
        </p>
      ) : null}
      {locked.map((a) => (
        <p key={a.id} className="flex items-center gap-1.5 text-destructive">
          <AlertTriangle className="size-3.5" />
          {t('alert.sendingLocked', { name: nickName(a), reason: a.lockedReason ?? '' })}
        </p>
      ))}
      {overview.data?.botMissing ? (
        <p className="flex items-center gap-1.5">
          <AlertTriangle className="size-3.5" />
          {t('alert.noBot')} <Link to="/care?tab=bots" className="font-medium underline">{t('alert.pickBot')}</Link>
        </p>
      ) : null}
      <ZaloLoginDialog open={loginOpen} onOpenChange={setLoginOpen} />
    </div>
  )
}
