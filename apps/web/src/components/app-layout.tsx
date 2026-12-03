import type { CSSProperties } from 'react'
import { Outlet } from 'react-router'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/app-sidebar'
import { SiteHeader } from '@/components/site-header'
import { MarketingFlow } from '@/features/marketing/marketing-flow'

export function AppLayout() {
  return (
    <SidebarProvider
      className="md:h-dvh md:overflow-hidden"
      style={{ '--sidebar-width': 'calc(var(--spacing) * 72)', '--header-height': 'calc(var(--spacing) * 11)' } as CSSProperties}
    >
      <AppSidebar variant="inset" collapsible="icon" />
      <SidebarInset className="min-h-0 md:h-[calc(100dvh-1rem)] md:overflow-hidden">
        <SiteHeader />
        <MarketingFlow />
        <div className="flex min-h-0 flex-1 flex-col md:overflow-hidden">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
