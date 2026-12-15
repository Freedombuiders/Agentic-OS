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
import { useLocale } from '@/lib/i18n'
import { careI18n } from '@/i18n/care'
import { useAccounts, useCareMutations } from './care-api'
import { NickAvatar, SendMeter } from './nick'
import { CONNECTION, connectionLabel, nickName } from './nick-utils'
import { ZaloLoginDialog } from './zalo-login-dialog'
import { PancakeSection } from './pancake-pages'
import { PancakeTokenCard, PosShopsCard } from './agents-panel'

/** Tab "Zalo accounts": mỗi nick một thẻ (ảnh, tên thật, trạng thái, hạn mức gửi, bật/tắt gửi, đồng bộ, đăng xuất). */
export function AccountsTab() {
  const locale = useLocale()
  const t = careI18n.useT()
  const accounts = useAccounts()
  const { patchAccount, logout, refreshProfiles } = useCareMutations()
  const [loginOpen, setLoginOpen] = useState(false)
  const [outId, setOutId] = useState<string | null>(null)
  // Page Pancake có mục riêng bên dưới (không đăng nhập QR, không nuôi nick, không trần gửi).
  const list = (accounts.data?.accounts ?? []).filter((a) => a.channel !== 'pancake')
  const out = list.find((a) => a.id === outId)

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {t('accounts.intro')}
      </p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {list.map((a) => {
          const st = CONNECTION[a.connection] ?? CONNECTION.connecting
          return (
            <div key={a.id} className="flex flex-col overflow-hidden rounded-[14px] border bg-card shadow-xs">
              <div className="h-14 bg-linear-to-r from-violet-500 to-violet-300" />
              <div className="-mt-9 flex flex-col items-center px-4 text-center">
                <span className="rounded-full ring-4 ring-card">
                  <NickAvatar a={a} size={72} />
                </span>
                <div className="mt-2 max-w-full truncate text-base font-semibold">{nickName(a)}</div>
                <div className="text-sm text-muted-foreground">{a.phone ?? (a.displayName && a.label !== a.displayName ? a.label : t('accounts.fallbackSubtitle'))}</div>
                <div className={cn('mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium', a.connection === 'connected' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-red-500/10 text-red-600 dark:text-red-400')}>
                  <span className={cn('size-1.5 rounded-full', st.dot)} />
                  {connectionLabel(a.connection, locale)}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 divide-x border-y text-center">
                <div className="py-2">
                  <div className="text-lg font-semibold tabular-nums">{a.unread ?? 0}</div>
                  <div className="text-[11px] text-muted-foreground">{t('accounts.unreadMessages')}</div>
                </div>
                <div className="py-2">
                  <div className="text-lg font-semibold tabular-nums">{a.needReply ?? 0}</div>
                  <div className="text-[11px] text-muted-foreground">{t('accounts.needsReply')}</div>
                </div>
              </div>

              <div className="flex-1 space-y-3 p-4">
                <SendMeter a={a} />
                <p className="text-xs text-muted-foreground">{a.warmupWeek > 0 ? t('accounts.warmingUp', { week: a.warmupWeek }) : t('accounts.warmupDone')}</p>
                {a.lockedReason ? <p className="text-xs text-destructive">{t('accounts.sendingLocked', { reason: a.lockedReason })}</p> : null}
                {a.lastError && a.connection !== 'connected' ? <p className="text-xs text-destructive">{t('accounts.lastError', { error: a.lastError })}</p> : null}
                <label className="flex items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
                  {t('accounts.allowSending')}
                  <Switch
                    checked={a.sendEnabled}
                    onCheckedChange={(v) => patchAccount.mutate({ id: a.id, sendEnabled: v }, { onError: (e) => toast.error(e.message) })}
                    aria-label={t('accounts.allowSendingAria', { name: nickName(a) })}
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-1.5 border-t p-3">
                {a.connection === 'need-login' ? (
                  <Button size="sm" onClick={() => setLoginOpen(true)}><QrCode />{t('accounts.loginAgain')}</Button>
                ) : (
                  <Button size="sm" variant="outline" asChild><Link to="/care"><MessagesSquare />{t('accounts.inbox')}</Link></Button>
                )}
                <Button size="sm" variant="outline" asChild><Link to="/care?tab=bots"><Bot />{t('common.bot')}</Link></Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={a.connection !== 'connected' || refreshProfiles.isPending}
                  title={t('accounts.syncTitle')}
                  onClick={() => refreshProfiles.mutate(a.id, { onSuccess: (r) => toast.success(t('accounts.syncToast', { count: r.queued })), onError: (e) => toast.error(e.message) })}
                >
                  <RefreshCw className={cn(refreshProfiles.isPending && 'animate-spin')} />
                  {t('accounts.sync')}
                </Button>
                <Button size="icon-sm" variant="ghost" className="ml-auto text-muted-foreground" title={t('accounts.logout')} aria-label={t('accounts.logoutAria', { name: nickName(a) })} onClick={() => setOutId(a.id)}><LogOut /></Button>
              </div>
            </div>
          )
        })}

        <button
          type="button"
          onClick={() => setLoginOpen(true)}
          className="flex min-h-72 flex-col items-center justify-center gap-3 rounded-[14px] border-2 border-dashed text-muted-foreground transition-colors hover:border-violet-500 hover:bg-tint hover:text-tint-foreground"
        >
          <span className="flex size-14 items-center justify-center rounded-full bg-tint text-tint-foreground">
            <Plus className="size-7" />
          </span>
          <span className="font-medium">{t('accounts.addTitle')}</span>
          <span className="text-xs">{t('accounts.addDesc')}</span>
        </button>
      </div>

      <AlertDialog open={outId != null} onOpenChange={(o) => !o && setOutId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('accounts.logoutConfirmTitle', { name: out ? nickName(out) : t('accounts.thisAccount') })}</AlertDialogTitle>
            <AlertDialogDescription>{t('accounts.logoutConfirmDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (outId) logout.mutate(outId, { onError: (e) => toast.error(e.message) }); setOutId(null) }}>{t('accounts.logout')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <ZaloLoginDialog open={loginOpen} onOpenChange={setLoginOpen} />
      <div className="space-y-4 border-t pt-4">
        <PancakeTokenCard />
        <PancakeSection />
        <PosShopsCard />
      </div>
    </div>
  )
}
