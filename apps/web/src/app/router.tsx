import { createBrowserRouter } from 'react-router'
import { AppLayout } from '@/components/app-layout'
import { HubPage } from '@/features/hub/hub-page'
import { BotCityPage } from '@/features/bot-city/bot-city-page'
import { ApprovalsPage } from '@/features/approvals/approvals-page'
import { RunsPage } from '@/features/runs/runs-page'
import { RunDetailPage } from '@/features/runs/run-detail-page'
import { SkillsPage } from '@/features/skills/skills-page'
import { RunSkillPage } from '@/features/skills/run-skill-page'
import { ThumbnailsPage } from '@/features/thumbnails/thumbnails-page'
import { MissionControlPage } from '@/features/mission-control/mission-control-page'
import { RoutinesPage } from '@/features/routines/routines-page'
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
import { ConnectionsPage } from '@/features/connections/connections-page'
import { SettingsPage } from '@/features/settings/settings-page'
import { AuthGate } from '@/features/auth/auth-gate'
import { LoginPage } from '@/features/auth/login-page'
import { NotFoundPage } from '@/components/not-found-page'
import { Navigate, useParams, useSearchParams } from 'react-router'
import { CrmPage } from '@/features/crm/crm-page'
import { ContentHub, DreamRedirect } from '@/features/kane/content-hub'
import { FormatTab } from '@/features/kane/format-tab'
import { IdeasTab } from '@/features/kane/ideas-tab'
import { BoardTab } from '@/features/kane/board-tab'
import { ResultsTab } from '@/features/kane/results-tab'
import { JobDetailPage } from '@/features/kane/job-detail-page'
import { JarvisPage } from '@/features/jarvis/jarvis-page'
import { KeToanHub } from '@/features/ke-toan/ke-toan-hub'
import { OverviewTab as KeToanOverviewTab } from '@/features/ke-toan/overview-tab'
import { ReceivablesTab as KeToanReceivablesTab } from '@/features/ke-toan/receivables-tab'
import { LedgerTab as KeToanLedgerTab } from '@/features/ke-toan/ledger-tab'
import { SettingsTab as KeToanSettingsTab } from '@/features/ke-toan/settings-tab'

export const router = createBrowserRouter([
  // Trang công khai, không cần đăng nhập và không có khung ứng dụng.
  { path: 'dang-nhap', element: <LoginPage /> },
  {
    element: (
      <AuthGate>
        <AppLayout />
      </AuthGate>
    ),
    children: [
      { index: true, element: <HubPage /> },
      { path: 'mission-control', element: <MissionControlPage /> },
      { path: 'routines', element: <RoutinesPage /> },
      { path: 'templates', element: <Navigate to="/?tab=templates" replace /> },
      { path: 'templates/:id', element: <TemplateRedirect /> },
      { path: 'bot-city', element: <BotCityPage /> },
      { path: 'approvals', element: <ApprovalsPage /> },
      { path: 'runs', element: <RunsPage /> },
      { path: 'runs/:id', element: <RunDetailPage /> },
      { path: 'skills', element: <SkillsPage /> },
      { path: 'skills/:id', element: <RunSkillPage /> },
      { path: 'thumbnails', element: <ThumbnailsPage /> },
      { path: 'jarvis', element: <JarvisPage /> },
      { path: 'care', element: <CareInboxPage /> },
      { path: 'crm', element: <CrmPage /> },
      { path: 'zalo-tools', element: <ZaloToolsRedirect /> },
      { path: 'customers', element: <Navigate to="/crm?tab=khach-hang" replace /> },
      { path: 'growth', element: <Navigate to="/crm" replace /> },
      { path: 'dream', element: <DreamRedirect /> },
      { path: 'studio', element: <StudioPage /> },
      { path: 'brain', element: <BrainPage /> },
      { path: 'business', element: <BusinessRedirect /> },
      { path: 'products', element: <ProductsPage /> },
      { path: 'content', element: <ContentHub />, children: [
        { index: true, element: <Navigate to="/content/san-xuat" replace /> },
        { path: 'dream100', element: <DreamPage hideIdeas /> },
        { path: 'format', element: <FormatTab /> },
        { path: 'y-tuong', element: <IdeasTab /> },
        { path: 'san-xuat', element: <BoardTab /> },
        { path: 'ket-qua', element: <ResultsTab /> },
      ] },
      { path: 'ke-toan', element: <KeToanHub />, children: [
        { index: true, element: <Navigate to="/ke-toan/tong-quan" replace /> },
        { path: 'tong-quan', element: <KeToanOverviewTab /> },
        { path: 'cong-no', element: <KeToanReceivablesTab /> },
        { path: 'so-thu-chi', element: <KeToanLedgerTab /> },
        { path: 'cai-dat', element: <KeToanSettingsTab /> },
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
      { path: 'connections', element: <ConnectionsPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])

/** Link cũ /templates/:id → xem template ngay trong Hub. */
function TemplateRedirect() {
  const { id } = useParams()
  return <Navigate to={`/?os=${id ?? ''}`} replace />
}

/** Link cũ /business → mở thẳng tab Mô hình kinh doanh trong Brain (giữ view & step). */
function BusinessRedirect() {
  const [params] = useSearchParams()
  const next = new URLSearchParams(params)
  next.set('tab', 'business')
  return <Navigate to={`/brain?${next.toString()}`} replace />
}

/** Link cũ /zalo-tools?tab=...&nick=... → mở thẳng tab Broadcasts trong Zalo Care. */
function ZaloToolsRedirect() {
  const [params] = useSearchParams()
  const next = new URLSearchParams({ tab: 'broadcasts' })
  const sub = params.get('tab')
  const nick = params.get('nick')
  if (sub) next.set('sub', sub)
  if (nick) next.set('nick', nick)
  return <Navigate to={`/care?${next.toString()}`} replace />
}
