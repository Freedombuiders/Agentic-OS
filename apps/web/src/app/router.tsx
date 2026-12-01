import { createBrowserRouter } from 'react-router'
import { AppLayout } from '@/components/app-layout'
import { DashboardPage } from '@/features/dashboard/dashboard-page'
import { CareInboxPage } from '@/features/care/care-inbox-page'
import { CustomersPage } from '@/features/crm/customers-page'
import { DreamPage } from '@/features/dream/dream-page'
import { ContentPage } from '@/features/marketing/content-page'
import { SocialPage } from '@/features/marketing/social-page'
import { AdsPage } from '@/features/marketing/ads-page'
import { MarketingChannelsPage } from '@/features/marketing/channels-page'
import { GenbotWorkspacePage } from '@/features/genbot/genbot-workspace-page'
import { SettingsPage } from '@/features/settings/settings-page'
import { NotFoundPage } from '@/components/not-found-page'

export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'care', element: <CareInboxPage /> },
      { path: 'customers', element: <CustomersPage /> },
      { path: 'dream', element: <DreamPage /> },
      { path: 'content', element: <ContentPage /> },
      { path: 'social', element: <SocialPage /> },
      { path: 'marketing/ads', element: <AdsPage /> },
      { path: 'marketing/channels', element: <MarketingChannelsPage /> },
      { path: 'genbot', element: <GenbotWorkspacePage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
