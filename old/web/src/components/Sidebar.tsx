import { ChevronDown, ChevronsLeft, ChevronsRight, Puzzle, Search, Wifi, WifiOff, X } from 'lucide-preact';
import type { LucideIcon } from 'lucide-preact';
import { useEffect, useState } from 'preact/hooks';
import { Link, useLocation } from 'wouter-preact';
import { ADVANCED_GROUP, CARE_GROUP_ID, CARE_GROUP_LABEL, GROUP_ICON, KNOWLEDGE_GROUP, MORE_GROUP_ID, MORE_GROUP_LABEL, NAV_SECTIONS, PLACEHOLDER_PATHS, bestMatch, moduleItemsFor } from '@/lib/nav';
import type { CoreNavItem, NavGroupDef } from '@/lib/nav';
import { modKeyLabel } from '@/lib/personalization';
import { paletteOpen } from '@/lib/palette';
import { navItems, useBadge } from '@/module-host/host';
import type { HostNavItem } from '@/module-host/host';
import { sseConnected } from '@/lib/sse';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Sidebar as SidebarRoot, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@/components/ui/sidebar';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const OPEN_KEY = 'aios.nav.open';
const noop = () => undefined;
type Item = CoreNavItem & { module?: HostNavItem };
type Group = Omit<NavGroupDef, 'items'> & { items: Item[] };

function readOpen(): Record<string, boolean> {
  try {
    const value = JSON.parse(localStorage.getItem(OPEN_KEY) ?? '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}

function NavLink({ item, active, badge, child }: { item: CoreNavItem; active: boolean; badge?: number; child?: boolean }) {
  const Icon = item.icon;
  const soon = PLACEHOLDER_PATHS.some((path) => path === item.path);
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={active} tooltip={item.label} className={`shell-nav-link${child ? ' shell-nav-child' : ''}`}>
        <Link href={item.path} aria-current={active ? 'page' : undefined}>
          <Icon size={16} aria-hidden="true" />
          <span class="shell-nav-label">{item.label}</span>
          {soon && <Badge variant="outline" className="shell-nav-soon">Sắp có</Badge>}
        </Link>
      </SidebarMenuButton>
      {badge !== undefined && badge > 0 && <SidebarMenuBadge aria-label={`${badge} chưa xử lý`}>{badge}</SidebarMenuBadge>}
    </SidebarMenuItem>
  );
}

function ModuleLink({ item, active, onBadge, child }: { item: Item; active: boolean; onBadge: (path: string, n: number) => void; child?: boolean }) {
  const badge = useBadge(item.module!);
  useEffect(() => onBadge(item.path, badge ?? 0), [badge]);
  return <NavLink item={item} active={active} badge={badge} child={child} />;
}

/** Keep badges live even when their navigation group is closed. */
function BadgeProbe({ item, onBadge }: { item: HostNavItem; onBadge: (path: string, n: number) => void }) {
  const badge = useBadge(item);
  useEffect(() => onBadge(item.path, badge ?? 0), [badge]);
  return null;
}

function NavGroup({ group, activePath, collapsed, open, onToggle }: {
  group: Group; activePath?: string; collapsed: boolean; open: boolean; onToggle: () => void;
}) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const onBadge = (path: string, n: number) => setCounts((c) => c[path] === n ? c : { ...c, [path]: n });
  const hasActive = group.items.some((i) => i.path === activePath);
  const total = group.items.reduce((sum, item) => sum + (counts[item.path] ?? 0), 0);
  const Icon = group.icon;
  const panelId = `snav-group-${group.id}`;
  const expanded = open && !collapsed;
  return (
    <SidebarMenuItem className="shell-nav-group">
      <SidebarMenuButton
        isActive={hasActive && !expanded}
        tooltip={group.label}
        className="shell-nav-group-toggle"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={onToggle}
      >
        <Icon size={16} aria-hidden="true" />
        <span>{group.label}</span>
        <ChevronDown size={14} class={`shell-nav-chevron${expanded ? ' is-open' : ''}`} aria-hidden="true" />
      </SidebarMenuButton>
      {!expanded && total > 0 && <SidebarMenuBadge aria-label={`${total} chưa xử lý`}>{total}</SidebarMenuBadge>}
      {expanded ? (
        <SidebarMenu id={panelId} className="shell-nav-children">
          {group.items.map((item) => item.module
            ? <ModuleLink key={item.path} item={item} active={item.path === activePath} onBadge={onBadge} child />
            : <NavLink key={item.path} item={item} active={item.path === activePath} child />)}
        </SidebarMenu>
      ) : group.items.filter((item) => item.module).map((item) => <BadgeProbe key={item.path} item={item.module!} onBadge={onBadge} />)}
    </SidebarMenuItem>
  );
}

export function Sidebar() {
  const [loc] = useLocation();
  const { open, setOpen, isMobile, setOpenMobile } = useSidebar();
  const collapsed = !isMobile && !open;
  const [remembered, setRemembered] = useState<Record<string, boolean>>(readOpen);
  useEffect(() => {
    try { localStorage.setItem(OPEN_KEY, JSON.stringify(remembered)); } catch { /* storage blocked */ }
  }, [remembered]);
  useEffect(() => { setOpenMobile(false); }, [loc]);

  const toItem = (item: HostNavItem): Item => ({
    label: item.label, path: item.path, icon: (item.icon as unknown as LucideIcon | undefined) ?? Puzzle, match: item.match, module: item,
  });
  const moduleNav = navItems.value;
  const knowledge: Group = { ...KNOWLEDGE_GROUP, items: [...KNOWLEDGE_GROUP.items, ...moduleItemsFor('brain', moduleNav).map(toItem)] };
  const care: Group = { id: CARE_GROUP_ID, label: CARE_GROUP_LABEL, icon: GROUP_ICON.care!, items: moduleNav.filter((item) => item.group === 'care').map(toItem) };
  const more: Group = { id: MORE_GROUP_ID, label: MORE_GROUP_LABEL, icon: GROUP_ICON.more!, items: moduleItemsFor('more', moduleNav).map(toItem) };
  const activePath = bestMatch(loc, [...NAV_SECTIONS.flatMap((section) => section.items), ...knowledge.items, ...ADVANCED_GROUP.items, ...moduleNav.map(toItem)])?.path;
  const isOpen = (group: Group) => remembered[group.id] ?? (group.defaultOpen === true || group.items.some((item) => item.path === activePath));
  // Re-entering an area reveals the current page, even if it was collapsed on a previous visit.
  useEffect(() => {
    const current = [knowledge, care, more, ADVANCED_GROUP].find((group) => group.items.some((item) => item.path === activePath));
    if (current) setRemembered((value) => value[current.id] === false ? { ...value, [current.id]: true } : value);
  }, [loc, activePath]);
  const renderGroup = (group: Group) => (
    <NavGroup key={group.id} group={group} activePath={activePath} collapsed={collapsed} open={isOpen(group)} onToggle={() => {
      if (collapsed) { setOpen(true); setRemembered((value) => ({ ...value, [group.id]: true })); }
      else setRemembered((value) => ({ ...value, [group.id]: !isOpen(group) }));
    }} />
  );

  return (
    <SidebarRoot collapsible="icon" className="shell-sidebar">
      <SidebarHeader className="shell-sidebar-header">
        {isMobile && <Button variant="ghost" size="icon" className="shell-close-menu" aria-label="Đóng menu" onClick={() => setOpenMobile(false)}><X size={16} /></Button>}
        <Link href="/" class="shell-brand" aria-label="AIOS-Lite · Hôm nay">
          <span class="shell-brand-mark" aria-hidden="true">A</span>
          {!collapsed && <span class="shell-brand-copy"><strong>AIOS-Lite</strong><span>Không gian làm việc AI</span></span>}
        </Link>
        <Button variant="outline" className="shell-search" aria-label="Tìm nhanh trang" title={`Tìm nhanh trang (${modKeyLabel()}K)`} onClick={() => { setOpenMobile(false); paletteOpen.value = true; }}>
          <Search size={16} aria-hidden="true" />
          {!collapsed && <><span>Tìm nhanh…</span><kbd>{modKeyLabel()}K</kbd></>}
        </Button>
      </SidebarHeader>
      <SidebarContent>
        <nav id="shell-navigation" aria-label="Điều hướng chính">
          {NAV_SECTIONS.map((section) => {
            const modules = moduleItemsFor(section.id, moduleNav).filter((item) => item.group !== 'care' && item.group !== 'brain').map(toItem);
            if (!section.items.length && !modules.length && section.id !== 'brain' && !(section.id === 'sale' && care.items.length)) return null;
            return (
              <SidebarGroup key={section.id} data-nav-section={section.id} className="shell-nav-section">
                {section.label && <SidebarGroupLabel className="shell-nav-caption">{section.label}</SidebarGroupLabel>}
                <SidebarGroupContent>
                  <SidebarMenu>
                    {section.items.map((item) => <NavLink key={item.path} item={item} active={item.path === activePath} />)}
                    {section.id === 'brain' && renderGroup(knowledge)}
                    {section.id === 'sale' && care.items.length > 0 && renderGroup(care)}
                    {modules.map((item) => <ModuleLink key={item.path} item={item} active={item.path === activePath} onBadge={noop} />)}
                    {section.id === 'system' && <>{renderGroup(ADVANCED_GROUP)}{more.items.length > 0 && renderGroup(more)}</>}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            );
          })}
        </nav>
      </SidebarContent>
      <SidebarFooter className="shell-sidebar-footer">
        <Tooltip>
          <TooltipTrigger asChild>
            <div class="shell-sync-state" role="status" tabIndex={0}>
              {sseConnected.value ? <Wifi size={14} aria-hidden="true" /> : <WifiOff size={14} aria-hidden="true" />}
              {!collapsed && <span>{sseConnected.value ? 'Cập nhật trực tiếp' : 'Đang kết nối lại…'}</span>}
              {collapsed && <span class="sr-only">{sseConnected.value ? 'Cập nhật trực tiếp' : 'Đang kết nối lại…'}</span>}
            </div>
          </TooltipTrigger>
          <TooltipContent side="right">Kết nối cập nhật dữ liệu AIOS; trạng thái bot nằm ở Đội AI · Bot.</TooltipContent>
        </Tooltip>
        {!isMobile && <Button variant="ghost" size="sm" className="shell-collapse" aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'} onClick={() => setOpen(!open)}>
          {collapsed ? <ChevronsRight size={16} /> : <><ChevronsLeft size={16} /><span>Thu gọn</span></>}
        </Button>}
      </SidebarFooter>
    </SidebarRoot>
  );
}
