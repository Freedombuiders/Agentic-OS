import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { AppWindow, MessageCircle, Settings, ChevronsUpDown } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@/components/ui/sidebar'
import { api } from '@/lib/api'
import { useHealth } from '@/features/genbot/use-health'

export interface ZaloAccount {
  id: string
  label: string
  connection: string
  sentToday: number
  dailyCap: number
}
export const useZaloAccounts = () =>
  useQuery({ queryKey: ['zalo', 'accounts'], queryFn: () => api<{ accounts: ZaloAccount[] }>('/zalo/accounts'), refetchInterval: 30_000 })

const dot = (c: 'ok' | 'warn' | 'off') => (c === 'ok' ? 'bg-emerald-500' : c === 'warn' ? 'bg-amber-500' : 'bg-muted-foreground/50')

export function NavStatus() {
  const { isMobile } = useSidebar()
  const health = useHealth()
  const zalo = useZaloAccounts()

  const gb = health.isLoading
    ? { t: 'đang kiểm tra…', c: 'off' as const }
    : health.isError
      ? { t: 'server chưa chạy', c: 'off' as const }
      : health.data?.genbot.reachable
        ? { t: 'đã kết nối', c: 'ok' as const }
        : { t: 'chưa mở', c: 'warn' as const }
  const acc = zalo.data?.accounts.find((a) => a.connection === 'connected')
  const zl = zalo.isLoading
    ? { t: 'Zalo: …', c: 'off' as const }
    : acc
      ? { t: `Zalo: ${acc.label} · đã kết nối`, c: 'ok' as const }
      : { t: 'Zalo: chưa đăng nhập', c: 'warn' as const }
  const overall = gb.c === 'ok' && zl.c === 'ok' ? 'ok' : gb.c === 'off' && zl.c === 'off' ? 'off' : 'warn'

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground">
              <div className="relative">
                <Avatar className="size-8 rounded-lg grayscale">
                  <AvatarFallback className="rounded-lg text-[10px] font-semibold">FAOS</AvatarFallback>
                </Avatar>
                <span className={`absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-sidebar ${dot(overall)}`} />
              </div>
              <div className="grid flex-1 text-left text-xs leading-tight">
                <span className="flex items-center gap-1.5 truncate">
                  <span className={`size-1.5 shrink-0 rounded-full ${dot(gb.c)}`} />
                  <span className="truncate">GenBot: {gb.t}</span>
                </span>
                <span className="flex items-center gap-1.5 truncate text-muted-foreground">
                  <span className={`size-1.5 shrink-0 rounded-full ${dot(zl.c)}`} />
                  <span className="truncate">{zl.t}</span>
                </span>
              </div>
              <ChevronsUpDown className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="min-w-56 rounded-lg" side={isMobile ? 'bottom' : 'right'} align="end" sideOffset={4}>
            <DropdownMenuLabel className="text-xs text-muted-foreground">Trạng thái hệ thống</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild><Link to="/genbot"><AppWindow />Mở GenBot</Link></DropdownMenuItem>
            <DropdownMenuItem asChild><Link to="/care"><MessageCircle />Chăm sóc Zalo</Link></DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild><Link to="/settings"><Settings />Cài đặt</Link></DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
