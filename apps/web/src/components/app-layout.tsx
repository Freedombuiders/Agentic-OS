import { useWorkspaceStyle } from './workspace-style'
import { useLayoutEffect, type CSSProperties } from 'react'
import { Outlet, useLocation } from 'react-router'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/app-sidebar'
import { SiteHeader } from '@/components/site-header'
import { CommandPalette } from '@/components/command-palette'
import { JarvisProvider } from '@/features/jarvis/jarvis-context'
import { JarvisPanel } from '@/features/jarvis/jarvis-panel'
import { AdminOnlyPage } from '@/features/auth/admin-only-page'
import { isAdminOnlyPath } from '@/app/nav'
import { useRole } from '@/lib/auth'
import { MarketingFlow } from '@/features/marketing/marketing-flow'

/**
 * Đang ở module Lenxy SMP (/spa…) thì gắn data-module="spa" lên <html>: features/spa/theme.css đổi token
 * của khung ngoài (sidebar, header, popover, ⌘K) sang bảng màu Lenxy để khớp nội dung trang.
 * Gắn trên <html> chứ không trên khung, vì popover/menu/dialog render qua portal ra ngoài khung.
 */
function useModuleTheme(pathname: string) {
  const spa = pathname === '/spa' || pathname.startsWith('/spa/')
  useLayoutEffect(() => {
    if (!spa) return
    const root = document.documentElement
    root.dataset.module = 'spa'
    return () => {
      delete root.dataset.module
    }
  }, [spa])
}

export function AppLayout() {
  const { pathname } = useLocation()
  const blocked = useRole() !== 'admin' && isAdminOnlyPath(pathname)
  useModuleTheme(pathname)
  const workspace = useWorkspaceStyle(pathname)
  return (
    <JarvisProvider>
    <SidebarProvider
      className="md:h-dvh md:overflow-hidden"
      style={{ '--sidebar-width': '240px', '--header-height': '56px' } as CSSProperties}
    >
      <AppSidebar collapsible="icon" />
      <SidebarInset className="bg-page min-h-0 min-w-0 md:h-dvh md:overflow-hidden">
        <SiteHeader />
        <MarketingFlow />
        <div {...workspace} data-jarvis-main className="flex min-h-0 flex-1 flex-col md:overflow-hidden">
          {blocked ? <AdminOnlyPage /> : <Outlet />}
        </div>
      </SidebarInset>
      <JarvisPanel />
      <CommandPalette />
    </SidebarProvider>
    </JarvisProvider>
  )
}
