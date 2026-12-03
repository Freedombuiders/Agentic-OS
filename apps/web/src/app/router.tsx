import { createBrowserRouter } from 'react-router'
import { AppLayout } from '@/components/app-layout'
import { DashboardPage } from '@/features/dashboard/dashboard-page'
import { CareInboxPage } from '@/features/care/care-inbox-page'
import { BrainPage } from '@/features/brain/brain-page'
import { StudioPage } from '@/features/studio/studio-page'
import { DreamPage } from '@/features/dream/dream-page'
import { ProductsPage } from '@/features/products/products-page'
import { ContentPage } from '@/features/marketing/content-page'
import { SocialPage } from '@/features/marketing/social-page'
import { AdsPage } from '@/features/marketing/ads-page'
import { MarketingChannelsPage } from '@/features/marketing/channels-page'
import { MarketingSetupPage } from '@/features/marketing/workspace/setup-page'
import { VideoPreparationPage } from '@/features/marketing/workspace/video-page'
import { LearnPage } from '@/features/learn/learn-page'
import { GenbotWorkspacePage } from '@/features/genbot/genbot-workspace-page'
import { SettingsPage } from '@/features/settings/settings-page'
import { NotFoundPage } from '@/components/not-found-page'
import { Navigate } from 'react-router'
import { CrmPage } from '@/features/crm/crm-page'
import { ContentHub, DreamRedirect } from '@/features/kane/content-hub'
import { FormatTab } from '@/features/kane/format-tab'
import { IdeasTab } from '@/features/kane/ideas-tab'
import { BoardTab } from '@/features/kane/board-tab'
import { ResultsTab } from '@/features/kane/results-tab'
import { JobDetailPage } from '@/features/kane/job-detail-page'
import { ZaloOutreachPage } from '@/features/zalo-outreach/zalo-outreach-page'

export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'care', element: <CareInboxPage /> },
      { path: 'crm', element: <CrmPage /> },
      { path: 'zalo-tools', element: <ZaloOutreachPage /> },
      { path: 'customers', element: <Navigate to="/crm?tab=khach-hang" replace /> },
      { path: 'growth', element: <Navigate to="/crm" replace /> },
      { path: 'dream', element: <DreamRedirect /> },
      { path: 'studio', element: <StudioPage /> },
      { path: 'brain', element: <BrainPage /> },
      { path: 'products', element: <ProductsPage /> },
      { path: 'content', element: <ContentHub />, children: [
        { index: true, element: <Navigate to="/content/san-xuat" replace /> },
        { path: 'dream100', element: <DreamPage hideIdeas /> },
        { path: 'format', element: <FormatTab /> },
        { path: 'y-tuong', element: <IdeasTab /> },
        { path: 'san-xuat', element: <BoardTab /> },
        { path: 'ket-qua', element: <ResultsTab /> },
      ] },
      { path: 'content/bai/:jobId', element: <JobDetailPage /> },
      { path: 'content/tat-ca', element: <ContentPage /> },
      { path: 'social', element: <SocialPage /> },
      { path: 'marketing/ads', element: <AdsPage /> },
      { path: 'marketing/learn', element: <LearnPage /> },
      { path: 'marketing/channels', element: <MarketingChannelsPage /> },
      { path: 'marketing/setup', element: <MarketingSetupPage /> },
      { path: 'marketing/video', element: <VideoPreparationPage /> },
      { path: 'genbot', element: <GenbotWorkspacePage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
