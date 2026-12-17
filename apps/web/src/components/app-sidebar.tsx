import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { Bot, ChevronDown, ChevronRight, Search } from 'lucide-react'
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
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'
import { NAV, findNavEntry, type NavBadge } from '@/app/nav'
import { useSystemSummary } from '@/lib/system-summary'
import { openCommandPalette } from '@/components/command-palette'
import { shellI18n } from '@/i18n/shell'
import { cn } from '@/lib/utils'
import { useRole } from '@/lib/auth'
import { UserMenu } from '@/features/auth/user-menu'
import { appInitials, useAppName } from '@/lib/app-name'

const OPEN_KEY = 'aios.sidebar.open'
const GROUP_OPEN_KEY = 'aios.sidebar.groups'

function readMap(key: string): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, boolean>
  } catch {
    return {}
  }
}

export function AppSidebar(props: React.ComponentProps<typeof Sidebar>) {
  // Mục có mục con đóng/mở bằng mũi tên; nhớ lựa chọn. Chưa chọn lần nào = mở khi đang ở trang đó.
  const [open, setOpen] = useState<Record<string, boolean>>(() => readMap(OPEN_KEY))
  // Nhóm phòng ban đóng/mở được; mặc định mở tất cả để thấy rõ cấu trúc.
  const [groupOpen, setGroupOpen] = useState<Record<string, boolean>>(() => readMap(GROUP_OPEN_KEY))
  const { state: sidebarState, isMobile, setOpenMobile } = useSidebar()
  const iconOnly = !isMobile && sidebarState === 'collapsed'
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
  const toggleGroup = (label: string, next: boolean) =>
    setGroupOpen((prev) => {
      const v = { ...prev, [label]: next }
      try {
        localStorage.setItem(GROUP_OPEN_KEY, JSON.stringify(v))
      } catch {
        /* bỏ qua */
      }
      return v
    })
  const { pathname, search } = useLocation()
  useEffect(() => {
    setOpenMobile(false)
  }, [pathname, search, setOpenMobile])
  const sys = useSystemSummary()
  const role = useRole()
  const t = shellI18n.useT()
  const appName = useAppName()
  // Mỗi đường dẫn chỉ thuộc về MỘT mục menu (khớp đúng, rồi mục con, rồi tiền tố dài nhất — cùng luật với
  // tiêu đề ở header). Khớp tiền tố trần làm /spa (Tổng quan) sáng cùng /spa/cash (Thu chi).
  const activeTo = findNavEntry(pathname)?.item.to
  const isActive = (to: string) => to === activeTo
  // Mục con dạng /x?tab=y: khớp đúng tham số tab (không có tab = mục đầu tiên).
  const subActive = (to: string) => {
    const [p, q = ''] = to.split('?')
    if (pathname !== p) return false
    return (new URLSearchParams(search).get('tab') ?? '') === (new URLSearchParams(q).get('tab') ?? '')
  }
  const badge = (b?: NavBadge): { n: number; warn: boolean } | null => {
    if (b === 'approvals') return (sys.tasks.reviewTotal ?? sys.tasks.needsApproval) ? { n: sys.tasks.reviewTotal ?? sys.tasks.needsApproval, warn: true } : null
    if (b === 'zalo') return sys.zalo.needReply ? { n: sys.zalo.needReply, warn: false } : null
    if (b === 'settings') return sys.needsAttention.length ? { n: sys.needsAttention.length, warn: false } : null
    return null
  }

  const gb = sys.genbot.checking
    ? { text: t('sidebar.checking'), cls: 'text-muted-foreground', dot: 'bg-muted-foreground/50' }
    : sys.genbot.serverDown
      ? { text: t('sidebar.serverOff'), cls: 'text-destructive', dot: 'bg-destructive' }
      : sys.genbot.ok
        ? { text: t('sidebar.connectedBots', { count: sys.genbot.bots }), cls: 'text-ok-foreground', dot: 'bg-emerald-500' }
        : { text: t('sidebar.notOpen'), cls: 'text-warn-foreground', dot: 'bg-amber-500' }

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader className="h-14 justify-center border-b px-3 group-data-[collapsible=icon]:px-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild className="hover:bg-transparent">
              <NavLink to="/">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-brand-tile text-[13px] font-extrabold tracking-tight text-brand-tile-foreground shadow-[inset_0_0_0_2px_rgb(255_255_255/0.25)]">
                  {appInitials(appName)}
                </div>
                <div className="grid flex-1 text-left leading-tight">
                  <span className="truncate text-sm font-semibold text-foreground" title={appName}>{appName}</span>
                  <span className="truncate text-xs text-muted-foreground">Tony Hoang</span>
                </div>
              </NavLink>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="gap-0 px-1 pb-2 group-data-[collapsible=icon]:px-0">
        {NAV.map((g) => ({ ...g, items: g.items.filter((it) => !it.adminOnly || role === 'admin') }))
          .filter((g) => g.items.length > 0)
          .map((group, gi) => {
          const groupTitle = t(group.labelKey)
          const isGroupOpen = iconOnly || (groupOpen[group.label] ?? true)
          const groupBadge = group.items.reduce<{ n: number; warn: boolean } | null>((acc, it) => {
            const b = badge(it.badge)
            if (!b) return acc
            return { n: (acc?.n ?? 0) + b.n, warn: (acc?.warn ?? false) || b.warn }
          }, null)
          return (
            <SidebarGroup
              key={group.label}
              className={cn(
                'px-2 py-1.5',
                gi > 0 && 'mt-1 border-t border-sidebar-border/70 pt-2.5 group-data-[collapsible=icon]:mt-0 group-data-[collapsible=icon]:pt-1.5',
              )}
            >
              <SidebarGroupLabel asChild className="h-6 px-2">
                <button
                  type="button"
                  aria-expanded={isGroupOpen}
                  aria-label={isGroupOpen ? t('sidebar.collapse', { title: groupTitle }) : t('sidebar.expand', { title: groupTitle })}
                  onClick={() => toggleGroup(group.label, !isGroupOpen)}
                  className="group/label flex w-full items-center justify-between gap-1.5 text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase transition-colors hover:text-sidebar-foreground"
                >
                  <span className="truncate">{groupTitle}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {!isGroupOpen && groupBadge && (
                      <span
                        className={cn(
                          'inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold normal-case tracking-normal',
                          groupBadge.warn ? 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300' : 'bg-muted text-muted-foreground',
                        )}
                      >
                        {groupBadge.n}
                      </span>
                    )}
                    <ChevronDown
                      className={cn(
                        'size-3.5 text-muted-foreground/60 transition-transform group-hover/label:text-sidebar-foreground',
                        !isGroupOpen && '-rotate-90',
                      )}
                    />
                  </span>
                </button>
              </SidebarGroupLabel>
              {isGroupOpen && (
                <SidebarGroupContent className="mt-0.5">
                  <SidebarMenu className="gap-px">
                    {group.items.map((item) => {
                      const active = isActive(item.to)
                      const expanded = open[item.to] ?? active
                      const hasActiveChild = !!item.children?.some((sub) => subActive(sub.to))
                      const strongParentActive = active && (!hasActiveChild || !expanded || iconOnly)
                      const softParentActive = active && hasActiveChild && expanded && !iconOnly
                      const b = badge(item.badge)
                      const itemTitle = t(item.titleKey)
                      return (
                        <SidebarMenuItem key={item.to}>
                          <SidebarMenuButton
                            asChild
                            isActive={active}
                            tooltip={itemTitle}
                            className={cn(
                              'relative h-10 px-2.5 text-[13px] font-medium md:h-[34px] text-sidebar-foreground transition-colors [&_svg]:opacity-75',
                              strongParentActive &&
                                'data-active:bg-sidebar-active data-active:font-semibold data-active:text-sidebar-active-foreground data-active:hover:bg-sidebar-active data-active:hover:text-sidebar-active-foreground data-active:forced-colors:outline-2 data-active:forced-colors:outline-[Highlight] [&_svg]:text-nav-accent [&_svg]:opacity-100',
                              softParentActive &&
                                'data-active:bg-sidebar-active/45 data-active:font-semibold data-active:text-sidebar-active-foreground data-active:hover:bg-sidebar-active/70 data-active:hover:text-sidebar-active-foreground [&_svg]:text-nav-accent [&_svg]:opacity-100',
                            )}
                          >
                            <Link to={item.to} aria-current={active && !hasActiveChild ? 'page' : undefined}>
                              {strongParentActive && (
                                <span
                                  aria-hidden
                                  className="absolute top-1.5 bottom-1.5 left-0.5 w-[3px] rounded-full bg-nav-accent group-data-[collapsible=icon]:hidden"
                                />
                              )}
                              <item.icon />
                              <span>{itemTitle}</span>
                            </Link>
                          </SidebarMenuButton>
                          {b && !item.children && (
                            <SidebarMenuBadge
                              className={cn(
                                'h-5 min-w-5 rounded-full px-1.5 text-[11px] font-semibold',
                                b.warn ? 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300' : 'bg-muted text-muted-foreground',
                              )}
                            >
                              {b.n}
                            </SidebarMenuBadge>
                          )}
                          {item.children && (
                            <SidebarMenuAction
                              aria-label={expanded ? t('sidebar.collapse', { title: itemTitle }) : t('sidebar.expand', { title: itemTitle })}
                              aria-expanded={expanded}
                              onClick={() => toggle(item.to, !expanded)}
                              className={cn(active && 'text-sidebar-active-foreground/80 hover:bg-sidebar-active hover:text-sidebar-active-foreground')}
                            >
                              <ChevronRight className={expanded ? 'rotate-90 transition-transform' : 'transition-transform'} />
                            </SidebarMenuAction>
                          )}
                          {item.children && expanded && (
                            <SidebarMenuSub className={cn('gap-0.5', active && 'border-sidebar-active-border')}>
                              {item.children.map((sub) => {
                                const isSubActive = subActive(sub.to)
                                return (
                                  <SidebarMenuSubItem key={sub.to}>
                                    <SidebarMenuSubButton
                                      asChild
                                      isActive={isSubActive}
                                      className="relative h-8 px-2.5 text-sidebar-foreground/85 transition-colors data-active:bg-sidebar-active data-active:font-semibold data-active:text-sidebar-active-foreground data-active:hover:bg-sidebar-active data-active:hover:text-sidebar-active-foreground data-active:forced-colors:outline-2 data-active:forced-colors:outline-[Highlight]"
                                    >
                                      <Link to={sub.to} aria-current={isSubActive ? 'page' : undefined}>
                                        {isSubActive && (
                                          <span
                                            aria-hidden
                                            className="absolute top-1.5 bottom-1.5 left-0.5 w-[3px] rounded-full bg-nav-accent"
                                          />
                                        )}
                                        <span>{t(sub.titleKey)}</span>
                                      </Link>
                                    </SidebarMenuSubButton>
                                  </SidebarMenuSubItem>
                                )
                              })}
                            </SidebarMenuSub>
                          )}
                        </SidebarMenuItem>
                      )
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              )}
            </SidebarGroup>
          )
        })}
      </SidebarContent>
      <SidebarFooter className="gap-3 border-t border-sidebar-border px-4 py-3 group-data-[collapsible=icon]:hidden">
        <div className="flex flex-col gap-2.5">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{t('sidebar.engine')}</span>
            <span>{t('sidebar.pluggedIn', { n: sys.genbot.ok ? 1 : 0 })}</span>
          </div>
          <Link to="/genbot" className="flex items-center gap-2.5">
            <span className="flex size-[34px] items-center justify-center rounded-[9px] bg-ink-tile text-white">
              <Bot className="size-4" />
            </span>
            <span className="flex flex-col text-[12.5px] leading-snug">
              <b className="font-semibold">GenBot</b>
              <span className={cn('inline-flex items-center gap-1.5', gb.cls)}>
                <span className={cn('size-1.5 rounded-full', gb.dot)} />
                {gb.text}
              </span>
            </span>
          </Link>
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{t('sidebar.skillsLibrary')}</span>
            <span>{t('sidebar.servicesCount', { count: sys.total })}</span>
          </div>
          <button
            type="button"
            onClick={openCommandPalette}
            className="flex h-[34px] items-center gap-2 rounded-[9px] border border-input bg-card px-2.5 text-[12.5px] text-muted-foreground hover:border-ring/50"
          >
            <Search className="size-3.5" />
            <span className="flex-1 text-left">{t('sidebar.findSkill')}</span>
            <kbd className="rounded border border-input px-1 text-[10.5px]">⌘K</kbd>
          </button>
        </div>
        <UserMenu />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
