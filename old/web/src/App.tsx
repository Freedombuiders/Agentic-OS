import { useEffect } from 'preact/hooks';
import { Link, Redirect, Router } from 'wouter-preact';
import { Menu, Moon, Search, Sun } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { useLocation } from 'wouter-preact';
import { CommandPalette } from '@/components/CommandPalette';
import { Sidebar } from '@/components/Sidebar';
import { BOTTOM_NAV, CORE_NAV, bestMatch } from '@/lib/nav';
import { paletteOpen } from '@/lib/palette';
import { setAppearance } from '@/lib/personalization';
import { navItems } from '@/module-host/host';
import { ToastHost } from '@/components/ToastHost';
import { OwnerSignIn } from '@/components/OwnerSignIn';
import { mockEnabled } from '@/lib/mock';
import { startSse } from '@/lib/sse';
import { routes, startModuleHost } from '@/module-host/host';
import { AppMain } from '@/components/AppMain';
import type { AppRoute } from '@/components/AppMain';
import { VoicePlaceholder } from '@/pages/ComingSoon';
import GraphPage from '@/pages/brain/GraphPage';
import Dashboard from '@/pages/HomeDashboard';
import BotsPage from '@/pages/bots/BotsPage';
import AgentDetail from '@/pages/agents/AgentDetail';
import TasksPage from '@/pages/tasks/TasksPage';
import TaskDetail from '@/pages/MissionTaskDetail';
import SchedulesPage from '@/pages/Schedules';
import ChatPage from '@/pages/Chat';
import BrainSearchPage from '@/pages/Brain';
import SecondBrain from '@/pages/SecondBrain';
import SecondBrains from '@/pages/SecondBrains';
import MemoryPage from '@/pages/MemoryPage';
import ConnectionsPage from '@/pages/Connections';
import AuditPage from '@/pages/Audit';
import SettingsPage from '@/pages/Settings';
import UsagePage from '@/pages/Usage';
import BudgetsPage from '@/pages/Budgets';
import RecosPage from '@/pages/Recos';
import PacksPage from '@/pages/packs/PacksPage';
import SetupWizard from '@/pages/setup/SetupWizard';
import { Button } from '@/components/ui/button';
import { SidebarProvider, useSidebar } from '@/components/ui/sidebar';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import '@/styles/app-shell.css';

function NotFound() {
  return (
    <div class="page">
      <h1 class="m-0 text-[18px] font-semibold">Không tìm thấy trang</h1>
      <p class="hint">Trang này không tồn tại, hoặc module chứa nó chưa được bật.</p>
      <Button asChild variant="outline"><Link href="/">Về Tổng quan</Link></Button>
    </div>
  );
}

function TopBar() {
  const [loc] = useLocation();
  const { openMobile, setOpenMobile } = useSidebar();
  const [dark, setDark] = useState(() => document.documentElement.getAttribute('data-appearance') !== 'light');
  const all = [...CORE_NAV, ...navItems.value, ...BOTTOM_NAV];
  const cur = bestMatch(loc, all);
  return (
    <header class="shell-topbar">
      <Button variant="ghost" size="icon" className="shell-mobile-menu" aria-label="Mở menu" aria-expanded={openMobile} aria-controls="shell-navigation" onClick={() => setOpenMobile(true)}>
        <Menu size={16} />
      </Button>
      <Breadcrumb aria-label="Vị trí" className="shell-breadcrumb">
        <BreadcrumbList>
          <BreadcrumbItem className="shell-breadcrumb-root"><BreadcrumbLink asChild><Link href="/">AIOS-Lite</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator className="shell-breadcrumb-root" />
          <BreadcrumbItem><BreadcrumbPage>{cur?.label ?? 'Trang không tồn tại'}</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <div class="shell-topbar-actions">
      <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" aria-label="Tìm nhanh trang" onClick={() => { paletteOpen.value = true; }}><Search size={16} /></Button></TooltipTrigger><TooltipContent>Tìm nhanh trang · ⌘ / Ctrl K</TooltipContent></Tooltip>
      <Tooltip><TooltipTrigger asChild><Button
        variant="ghost" size="icon"
        aria-label={dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
        title={dark ? 'Giao diện sáng' : 'Giao diện tối'}
        onClick={() => { setAppearance(dark ? 'light' : 'dark'); setDark(!dark); }}
      >
        {dark ? <Sun size={15} /> : <Moon size={15} />}
      </Button></TooltipTrigger><TooltipContent>{dark ? 'Giao diện sáng' : 'Giao diện tối'}</TooltipContent></Tooltip>
      </div>
    </header>
  );
}

function ChatById({ id }: { id: string }) {
  return <ChatPage conversationId={Number(id)} />;
}

function ToBots() {
  return <Redirect to="/bots" replace />;
}

function AgentById({ id }: { id: string }) {
  return <AgentDetail id={id} />;
}

/** Core pages. Chat has its own composer, so it hides the command bar. */
const CORE_ROUTES: AppRoute[] = [
  { path: '/', component: Dashboard },
  { path: '/voice', component: VoicePlaceholder },
  { path: '/bots', component: BotsPage, hideCommandBar: true },
  // the generic Agents list and the old agent market are gone: both lead to Đội AI · Bot
  { path: '/agents', component: ToBots },
  { path: '/agents/:id', component: AgentById },
  { path: '/tasks', component: TasksPage },
  { path: '/tasks/:id', component: TaskDetail },
  { path: '/schedules', component: SchedulesPage },
  { path: '/chat', component: ChatPage, hideCommandBar: true },
  { path: '/chat/:id', component: ChatById, hideCommandBar: true },
  { path: '/brain', component: SecondBrain },
  { path: '/brain/graph', component: GraphPage },
  { path: '/brain/search', component: BrainSearchPage },
  { path: '/brain/all', component: SecondBrains },
  { path: '/memory', component: MemoryPage },
  { path: '/packs', component: PacksPage },
  { path: '/packs/:id', component: PacksPage },
  { path: '/connections', component: ConnectionsPage },
  { path: '/audit', component: AuditPage },
  { path: '/settings', component: SettingsPage },
  { path: '/usage', component: UsagePage },
  { path: '/budgets', component: BudgetsPage },
  { path: '/agent-market', component: ToBots },
  { path: '/recos', component: RecosPage },
  { path: '/setup', component: SetupWizard },
];

export function App() {
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try { return localStorage.getItem('aios.sidebar') !== '1'; } catch { return true; }
  });
  const changeSidebar = (open: boolean) => {
    setSidebarOpen(open);
    try { localStorage.setItem('aios.sidebar', open ? '0' : '1'); } catch { /* storage blocked */ }
  };
  const appRoutes: AppRoute[] = [...CORE_ROUTES, ...routes.value.map((r) => ({ ...r, modulePage: true }))];
  useEffect(() => {
    startSse();
    startModuleHost();
  }, []);

  return (
    <Router>
      <Button asChild variant="outline" className="shell-skip-navigation"><a href="#main-content">Đi tới nội dung</a></Button>
      <SidebarProvider open={sidebarOpen} onOpenChange={changeSidebar} className="shell-frame" style={{ '--sidebar-width': '240px', '--sidebar-width-icon': '56px' }}>
        <Sidebar />
        <div class="shell-column">
        <TopBar />
        <AppMain routes={appRoutes} notFound={NotFound} />
        </div>
      </SidebarProvider>
      <CommandPalette />
      {mockEnabled() && <div class="shell-demo-indicator" role="status">Dữ liệu mẫu · Chưa nối máy chủ thật</div>}
      <ToastHost />
      <OwnerSignIn />
    </Router>
  );
}
