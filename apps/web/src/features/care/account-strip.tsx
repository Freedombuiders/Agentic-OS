import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { careI18n } from '@/i18n/care'
import { useAccounts } from './care-api'
import { CONNECTION, connectionLabel, nickName } from './nick-utils'
import { NickAvatar } from './nick'
import { ZaloLoginDialog } from './zalo-login-dialog'
import { PlatformTag } from './pancake-pages'

/** Account strip: compact single-line chips per Zalo account with connection state, count, quick filter, and Log in action. */
export function AccountStrip({
  selectedAccount = null,
  onSelectAccount,
}: {
  selectedAccount?: string | null
  onSelectAccount?: (id: string | null) => void
}) {
  const locale = useLocale()
  const t = careI18n.useT()
  const accounts = useAccounts()
  const [loginOpen, setLoginOpen] = useState(false)
  const list = accounts.data?.accounts ?? []
  if (list.length === 0) return null
  return (
    <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto">
      {list.map((a) => {
        const st = CONNECTION[a.connection] ?? CONNECTION.connecting
        const need = a.needReply ?? 0
        const active = selectedAccount === a.id
        const toggle = () => onSelectAccount?.(active ? null : a.id)
        return (
          <div
            key={a.id}
            className={cn(
              'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[9px] border bg-card pr-1.5 pl-1.5 text-xs shadow-2xs transition-colors',
              active ? 'border-tint-border bg-tint' : 'hover:border-ring/40',
            )}
          >
            <button
              type="button"
              onClick={toggle}
              aria-pressed={active}
              className="flex min-w-0 items-center gap-1.5 pr-1 text-left"
            >
              <NickAvatar a={a} size={20} />
              <span className="max-w-[160px] truncate font-medium text-foreground">{nickName(a)}</span>
              {a.channel === 'pancake' ? <PlatformTag platform={a.platform} /> : null}
              <span className="inline-flex shrink-0 items-center gap-1 text-[11.5px] text-muted-foreground">
                <span className={`size-1.5 rounded-full ${st.dot}`} />
                {connectionLabel(a.connection, locale)}
              </span>
              {need > 0 ? (
                <span className="rounded-full bg-muted px-1.5 py-px text-[11px] font-medium text-foreground tabular-nums" title={t('strip.needReply', { count: need })}>
                  {need}
                </span>
              ) : null}
            </button>
            {a.connection === 'need-login' ? (
              <Button size="sm" className="h-6 rounded-[6px] px-2 text-[11.5px]" onClick={() => setLoginOpen(true)}>
                {t('strip.login')}
              </Button>
            ) : null}
          </div>
        )
      })}
      <ZaloLoginDialog open={loginOpen} onOpenChange={setLoginOpen} />
    </div>
  )
}
