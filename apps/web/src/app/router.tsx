import { createBrowserRouter } from 'react-router'
import { AppLayout } from '@/components/app-layout'
import { DashboardPage } from '@/features/dashboard/dashboard-page'
import { CareInboxPage } from '@/features/care/care-inbox-page'
import { BrainPage } from '@/features/brain/brain-page'
import { DreamPage } from '@/features/dream/dream-page'
import { ExpertsPage } from '@/features/experts/experts-page'
import { ProductsPage } from '@/features/products/products-page'
import { ContentPage } from '@/features/marketing/content-page'
import { SocialPage } from '@/features/marketing/social-page'
import { AdsPage } from '@/features/marketing/ads-page'
import { CommentsPage } from '@/features/marketing/comments-page'
import { MarketingChannelsPage } from '@/features/marketing/channels-page'
import { LearnPage } from '@/features/learn/learn-page'
import { GenbotWorkspacePage } from '@/features/genbot/genbot-workspace-page'
import { SettingsPage } from '@/features/settings/settings-page'
import { NotFoundPage } from '@/components/not-found-page'
import { Navigate } from 'react-router'
import { GrowthLayout } from '@/features/growth/growth-layout'

export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'care', element: <CareInboxPage /> },
      { path: 'customers', element: <Navigate to="/growth?tab=khach-hang" replace /> },
      { path: 'growth', element: <GrowthLayout /> },
      { path: 'dream', element: <DreamPage /> },
      { path: 'experts', element: <ExpertsPage /> },
      { path: 'brain', element: <BrainPage /> },
      { path: 'products', element: <ProductsPage /> },
      { path: 'content', element: <ContentPage /> },
      { path: 'social', element: <SocialPage /> },
      { path: 'marketing/ads', element: <AdsPage /> },
      { path: 'marketing/comments', element: <CommentsPage /> },
      { path: 'marketing/learn', element: <LearnPage /> },
      { path: 'marketing/channels', element: <MarketingChannelsPage /> },
      { path: 'genbot', element: <GenbotWorkspacePage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
