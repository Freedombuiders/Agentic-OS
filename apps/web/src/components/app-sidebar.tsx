import { useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import { ChevronRight, Sparkles } from 'lucide-react'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
} from '@/components/ui/sidebar'
import { NAV } from '@/app/nav'
import { NavStatus } from '@/components/nav-status'

const OPEN_KEY = 'aios.sidebar.open'

function readOpen(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(OPEN_KEY) ?? '{}') as Record<string, boolean>
  } catch {
    return {}
  }
}

export function AppSidebar(props: React.ComponentProps<typeof Sidebar>) {
  // Mục có mục con (CRM) đóng/mở bằng mũi tên; nhớ lựa chọn. Chưa chọn lần nào = mở khi đang ở trang đó.
  const [open, setOpen] = useState<Record<string, boolean>>(readOpen)
  const toggle = (to: string, next: boolean) =>
    setOpen((prev) => {
      const v = { ...prev, [to]: next }
      try {
        localStorage.setItem(OPEN_KEY, JSON.stringify(v))
      } catch {
        /* bỏ qua */
      }
      return v
    })
  const { pathname, search } = useLocation()
  const isActive = (to: string) => (to === '/' ? pathname === '/' : pathname.startsWith(to))
  // Mục con dạng /growth?tab=x: khớp đúng tham số tab (không có tab = mục đầu tiên).
  const subActive = (to: string) => {
    const [p, q = ''] = to.split('?')
    if (pathname !== p) return false
    return (new URLSearchParams(search).get('tab') ?? '') === (new URLSearchParams(q).get('tab') ?? '')
  }

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <NavLink to="/">
                <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Sparkles className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">Founder Agentic OS</span>
                  <span className="truncate text-xs text-muted-foreground">Agent Stack OS cho founder</span>
                </div>
              </NavLink>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {NAV.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton asChild isActive={isActive(item.to)} tooltip={item.title}>
                      <NavLink to={item.to}>
                        <item.icon />
                        <span>{item.title}</span>
                      </NavLink>
                    </SidebarMenuButton>
                    {item.children && (
                      <SidebarMenuAction
                        aria-label={(open[item.to] ?? isActive(item.to)) ? `Thu gọn ${item.title}` : `Mở ${item.title}`}
                        aria-expanded={open[item.to] ?? isActive(item.to)}
                        onClick={() => toggle(item.to, !(open[item.to] ?? isActive(item.to)))}
                      >
                        <ChevronRight className={(open[item.to] ?? isActive(item.to)) ? 'rotate-90 transition-transform' : 'transition-transform'} />
                      </SidebarMenuAction>
                    )}
                    {item.children && (open[item.to] ?? isActive(item.to)) && (
                      <SidebarMenuSub>
                        {item.children.map((sub) => (
                          <SidebarMenuSubItem key={sub.to}>
                            <SidebarMenuSubButton asChild isActive={subActive(sub.to)}>
                              <NavLink to={sub.to}>
                                <span>{sub.title}</span>
                              </NavLink>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        ))}
                      </SidebarMenuSub>
                    )}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <NavStatus />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
