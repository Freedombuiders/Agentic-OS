import type { CSSProperties } from 'react'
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

export function AppLayout() {
  const { pathname } = useLocation()
  const blocked = useRole() !== 'admin' && isAdminOnlyPath(pathname)
  return (
    <JarvisProvider>
    <SidebarProvider
      className="md:h-dvh md:overflow-hidden"
      style={{ '--sidebar-width': '232px', '--header-height': '48px' } as CSSProperties}
    >
      <AppSidebar collapsible="icon" />
      <SidebarInset className="bg-page min-h-0 md:h-dvh md:overflow-hidden">
        <SiteHeader />
        <MarketingFlow />
        <div data-jarvis-main className="flex min-h-0 flex-1 flex-col md:overflow-hidden">
          {blocked ? <AdminOnlyPage /> : <Outlet />}
        </div>
      </SidebarInset>
      <JarvisPanel />
      <CommandPalette />
    </SidebarProvider>
    </JarvisProvider>
  )
}
