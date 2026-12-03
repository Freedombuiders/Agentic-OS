import { useState } from 'react'
import { Link } from 'react-router'
import { ChevronsUpDown, LogOut, Settings2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { authI18n } from '@/i18n/auth'
import { api } from '@/lib/api'
import { GENBOT_PEOPLE_URL, useMe } from '@/lib/auth'

function initials(label: string): string {
  const parts = label.split(/[\s@.]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? (parts[1]?.[0] ?? '') : '')).toUpperCase()
}

/** Menu người dùng ở chân sidebar: tên/email, vai trò, quản lý người dùng (GenBot), đăng xuất. */
export function UserMenu() {
  const t = authI18n.useT()
  const me = useMe().data
  const [busy, setBusy] = useState(false)
  if (!me) return null
  const label = me.user.name ?? me.user.email ?? t('auth.owner')
  const isAdmin = me.user.role === 'admin'
  const logout = async () => {
    setBusy(true)
    try {
      await api('/auth/logout', { method: 'POST' })
      window.location.assign('/dang-nhap?error=logged_out')
    } catch {
      toast.error(t('auth.logoutFailed'))
      setBusy(false)
    }
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t('auth.menu.label')}
        className="flex w-full items-center gap-2.5 rounded-lg text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">{initials(label)}</span>
        <span className="flex min-w-0 flex-1 flex-col text-[12.5px] leading-tight">
          <b className="truncate font-semibold">{label}</b>
          <span className="text-[11.5px] text-muted-foreground">{t(isAdmin ? 'auth.role.admin' : 'auth.role.member')}</span>
        </span>
        <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-60">
        <DropdownMenuLabel className="flex flex-col gap-1 font-normal">
          <span className="truncate text-sm font-semibold">{label}</span>
          {me.user.email && me.user.email !== label && <span className="truncate text-xs text-muted-foreground">{me.user.email}</span>}
          <Badge variant={isAdmin ? 'default' : 'secondary'} className="mt-0.5">
            {t(isAdmin ? 'auth.role.admin' : 'auth.role.member')}
          </Badge>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {isAdmin && (
          <DropdownMenuItem asChild>
            <Link to="/settings">
              <Settings2 aria-hidden />
              {t('auth.menu.settings')}
            </Link>
          </DropdownMenuItem>
        )}
        {isAdmin && (
          <DropdownMenuItem asChild>
            <a href={me.genbotPeopleUrl ?? GENBOT_PEOPLE_URL} target="_blank" rel="noopener noreferrer">
              <Users aria-hidden />
              {t('auth.menu.manageUsers')}
            </a>
          </DropdownMenuItem>
        )}
        {!me.local && (
          <DropdownMenuItem disabled={busy} onSelect={() => void logout()}>
            <LogOut aria-hidden />
            {t('auth.menu.logout')}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
