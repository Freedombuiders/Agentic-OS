import { createBrowserRouter } from 'react-router'
import { AppLayout } from '@/components/app-layout'
import { HubPage } from '@/features/hub/hub-page'
import { BotCityPage } from '@/features/bot-city/bot-city-page'
import { ApprovalsPage } from '@/features/approvals/approvals-page'
import { RunsPage } from '@/features/runs/runs-page'
import { RunDetailPage } from '@/features/runs/run-detail-page'
import { SkillsPage } from '@/features/skills/skills-page'
import { RunSkillPage } from '@/features/skills/run-skill-page'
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
import { ChannelsPage } from '@/features/channels/channels-page'
import { ChannelProfilePage } from '@/features/channels/channel-profile-page'
import { KolsPage } from '@/features/kol/kols-page'
import { KolPage } from '@/features/kol/kol-page'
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
import { Navigate, useLocation, useParams, useSearchParams } from 'react-router'
import { CrmPage } from '@/features/crm/crm-page'
import { ContentHub, DreamRedirect } from '@/features/kane/content-hub'
import { CalendarTab } from '@/features/kane/calendar-tab'
import { FormatTab } from '@/features/kane/format-tab'
import { IdeasTab } from '@/features/kane/ideas-tab'
import { BoardTab } from '@/features/kane/board-tab'
import { ResultsTab } from '@/features/kane/results-tab'
import { AuditSection } from '@/features/audit/audit-section'
import { JobDetailPage } from '@/features/kane/job-detail-page'
import { JarvisPage } from '@/features/jarvis/jarvis-page'
import { KeToanHub } from '@/features/ke-toan/ke-toan-hub'
import { OverviewTab as KeToanOverviewTab } from '@/features/ke-toan/overview-tab'
import { ReceivablesTab as KeToanReceivablesTab } from '@/features/ke-toan/receivables-tab'
import { LedgerTab as KeToanLedgerTab } from '@/features/ke-toan/ledger-tab'
import { SettingsTab as KeToanSettingsTab } from '@/features/ke-toan/settings-tab'
import { SpaOverviewPage } from '@/features/spa/overview-page'
import { SpaCustomersPage } from '@/features/spa/customers-page'
import { SpaCustomerDetailPage } from '@/features/spa/customer-detail-page'
import { SpaAppointmentsPage } from '@/features/spa/appointments-page'
import { SpaPosPage } from '@/features/spa/pos-page'
import { SpaOrdersPage } from '@/features/spa/orders-page'
import { SpaOrderDetailPage } from '@/features/spa/order-detail-page'
import { SpaCardsPage } from '@/features/spa/cards-page'
import { SpaCardDetailPage } from '@/features/spa/card-detail-page'
import { SpaServicesPage } from '@/features/spa/services-page'
import { SpaProductsPage } from '@/features/spa/products-page'
import { SpaStockPage } from '@/features/spa/stock-page'
import { SpaCashPage } from '@/features/spa/cash-page'
import { SpaReportsPage } from '@/features/spa/reports-page'
import { SpaStaffPage } from '@/features/spa/staff-page'
import { SpaRolesPage } from '@/features/spa/roles-page'
import { SpaBotsPage } from '@/features/spa/bots-page'

export const router = createBrowserRouter([
  // Trang công khai, không cần đăng nhập và không có khung ứng dụng.
  { path: 'login', element: <LoginPage /> },
  // Link cũ /dang-nhap → /login (giữ query string).
  { path: 'dang-nhap', element: <PrefixRedirect to="/login" /> },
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
      { path: 'channels', element: <ChannelsPage /> },
      { path: 'channels/:id', element: <ChannelProfilePage /> },
      { path: 'kol', element: <KolsPage /> },
      { path: 'kol/:id', element: <KolPage /> },
      { path: 'kols', element: <PrefixRedirect to="/kol" /> },
      { path: 'approvals', element: <ApprovalsPage /> },
      { path: 'runs', element: <RunsPage /> },
      { path: 'runs/:id', element: <RunDetailPage /> },
      { path: 'skills', element: <SkillsPage /> },
      { path: 'skills/:id', element: <RunSkillPage /> },
      { path: 'jarvis', element: <JarvisPage /> },
      { path: 'care', element: <CareInboxPage /> },
      { path: 'crm', element: <CrmPage /> },
      { path: 'zalo-tools', element: <ZaloToolsRedirect /> },
      { path: 'customers', element: <Navigate to="/crm?tab=customers" replace /> },
      { path: 'growth', element: <Navigate to="/crm" replace /> },
      { path: 'dream', element: <DreamRedirect /> },
      { path: 'studio', element: <StudioPage /> },
      { path: 'brain', element: <BrainPage /> },
      { path: 'business', element: <BusinessRedirect /> },
      { path: 'products', element: <ProductsPage /> },
      { path: 'content', element: <ContentHub />, children: [
        { index: true, element: <Navigate to="/content/production" replace /> },
        { path: 'dream100', element: <DreamPage hideIdeas /> },
        { path: 'format', element: <FormatTab /> },
        { path: 'ideas', element: <IdeasTab /> },
        { path: 'production', element: <BoardTab /> },
        { path: 'calendar', element: <CalendarTab /> },
        { path: 'results', element: <ResultsTab /> },
        // Link cũ tiếng Việt.
        { path: 'y-tuong', element: <PrefixRedirect to="/content/ideas" /> },
        { path: 'san-xuat', element: <PrefixRedirect to="/content/production" /> },
        { path: 'ket-qua', element: <PrefixRedirect to="/content/results" /> },
        { path: 'audit', element: <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6"><AuditSection /></div> },
      ] },
      { path: 'accounting', element: <KeToanHub />, children: [
        { index: true, element: <Navigate to="/accounting/overview" replace /> },
        { path: 'overview', element: <KeToanOverviewTab /> },
        { path: 'receivables', element: <KeToanReceivablesTab /> },
        { path: 'ledger', element: <KeToanLedgerTab /> },
        { path: 'settings', element: <KeToanSettingsTab /> },
      ] },
      // Link cũ /ke-toan/* → /accounting/*.
      { path: 'ke-toan', element: <PrefixRedirect to="/accounting" /> },
      { path: 'ke-toan/tong-quan', element: <PrefixRedirect to="/accounting/overview" /> },
      { path: 'ke-toan/cong-no', element: <PrefixRedirect to="/accounting/receivables" /> },
      { path: 'ke-toan/so-thu-chi', element: <PrefixRedirect to="/accounting/ledger" /> },
      { path: 'ke-toan/cai-dat', element: <PrefixRedirect to="/accounting/settings" /> },
      { path: 'ke-toan/dong-tien', element: <PrefixRedirect to="/accounting/overview" /> },
      // Lenxy SMP
      { path: 'spa', element: <SpaOverviewPage /> },
      { path: 'spa/customers', element: <SpaCustomersPage /> },
      { path: 'spa/customers/:id', element: <SpaCustomerDetailPage /> },
      { path: 'spa/appointments', element: <SpaAppointmentsPage /> },
      { path: 'spa/pos', element: <SpaPosPage /> },
      { path: 'spa/orders', element: <SpaOrdersPage /> },
      { path: 'spa/orders/:id', element: <SpaOrderDetailPage /> },
      { path: 'spa/cards', element: <SpaCardsPage /> },
      { path: 'spa/cards/:id', element: <SpaCardDetailPage /> },
      { path: 'spa/services', element: <SpaServicesPage /> },
      { path: 'spa/products', element: <SpaProductsPage /> },
      { path: 'spa/stock', element: <SpaStockPage /> },
      { path: 'spa/cash', element: <SpaCashPage /> },
      { path: 'spa/reports', element: <SpaReportsPage /> },
      { path: 'spa/staff', element: <SpaStaffPage /> },
      { path: 'spa/roles', element: <SpaRolesPage /> },
      { path: 'spa/bots', element: <SpaBotsPage /> },
      { path: 'content/posts/:jobId', element: <JobDetailPage /> },
      { path: 'content/bai/:jobId', element: <PrefixRedirect to="/content/posts" keepParam="jobId" /> },
      { path: 'content/all', element: <ContentPage /> },
      { path: 'content/tat-ca', element: <PrefixRedirect to="/content/all" /> },
      { path: 'social', element: <SocialPage /> },
      { path: 'marketing/ads', element: <AdsPage /> },
      { path: 'marketing/learn', element: <LearnPage /> },
      { path: 'marketing/channels', element: <MarketingChannelsPage /> },
      { path: 'brands', element: <MarketingSetupPage /> },
      { path: 'marketing/setup', element: <PrefixRedirect to="/brands" /> },
      { path: 'marketing/video', element: <VideoPreparationPage /> },
      { path: 'genbot', element: <GenbotWorkspacePage /> },
      { path: 'connections', element: <ConnectionsPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])

/** Link cũ → đường dẫn tiếng Anh mới, giữ query string (và tham số :param nếu có). */
function PrefixRedirect({ to, keepParam }: { to: string; keepParam?: string }) {
  const { search } = useLocation()
  const params = useParams()
  const tail = keepParam && params[keepParam] ? `/${encodeURIComponent(params[keepParam]!)}` : ''
  return <Navigate to={`${to}${tail}${search}`} replace />
}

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
