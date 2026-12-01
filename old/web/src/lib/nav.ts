import {
  Bot, Boxes, Brain, Cable, CircleDollarSign, ClipboardList, Calendar, House, Library, Lightbulb, MessageSquare, Mic, Network,
  Puzzle, ScrollText, Settings, Wallet, Gauge, Wrench, Handshake, Megaphone, Landmark, Workflow, Wand2,
} from 'lucide-preact';
import type { LucideIcon } from 'lucide-preact';
import type { NavGroup } from '@/module-host/contracts';

export interface CoreNavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  match?: string[];
}

/** Pages the app has no screen for yet: they open a placeholder that says so (pages/ComingSoon.tsx). */
export const PLACEHOLDER_PATHS = ['/voice'] as const;

const HOME: CoreNavItem = { label: 'Hôm nay', path: '/', icon: House };
const VOICE: CoreNavItem = { label: 'Gọi trợ lý', path: '/voice', icon: Mic };
const CHAT: CoreNavItem = { label: 'Trò chuyện', path: '/chat', icon: MessageSquare };
const GRAPH: CoreNavItem = { label: 'Đồ thị', path: '/brain/graph', icon: Network };
const BRAIN: CoreNavItem = { label: 'Second Brain', path: '/brain', icon: Brain, match: ['/brain/search', '/brain/all'] };
const PACKS: CoreNavItem = { label: 'Kho dữ liệu', path: '/packs', icon: Boxes };
/** Every agent is a GenBot bot: this screen is the way in. A bot's runs and access (/agents/:id) open from its card. */
const BOTS: CoreNavItem = { label: 'Đội AI · Bot', path: '/bots', icon: Bot, match: ['/agents'] };
const TASKS: CoreNavItem = { label: 'Công việc', path: '/tasks', icon: ClipboardList };
const SCHEDULES: CoreNavItem = { label: 'Lịch định kỳ', path: '/schedules', icon: Calendar };
const MEMORY: CoreNavItem = { label: 'Bộ nhớ', path: '/memory', icon: Library };
const RECOS: CoreNavItem = { label: 'Đề xuất cải tiến', path: '/recos', icon: Lightbulb };
const USAGE: CoreNavItem = { label: 'Chi phí AI', path: '/usage', icon: Gauge };
const BUDGETS: CoreNavItem = { label: 'Ngân sách AI', path: '/budgets', icon: Wallet };
const CONNECTIONS: CoreNavItem = { label: 'Kết nối', path: '/connections', icon: Cable };
const AUDIT: CoreNavItem = { label: 'Nhật ký', path: '/audit', icon: ScrollText };
const SETTINGS: CoreNavItem = { label: 'Cài đặt', path: '/settings', icon: Settings };
/** First-run wizard: opened from Hôm nay and Cài đặt, not shown in the sidebar (only breadcrumb and palette). */
const SETUP: CoreNavItem = { label: 'Thiết lập lần đầu', path: '/setup', icon: Wand2 };

/** Secondary destinations remain searchable and reachable without crowding daily work. */
export const ADVANCED_NAV: CoreNavItem[] = [MEMORY, RECOS, USAGE, BUDGETS, AUDIT, VOICE];

/** Every core page that has a route, for the breadcrumb and the quick-search palette. */
export const CORE_NAV: CoreNavItem[] = [
  HOME, CHAT, GRAPH, BRAIN, PACKS, BOTS, TASKS, SCHEDULES, CONNECTIONS, SETTINGS, SETUP, ...ADVANCED_NAV.filter((i) => i !== AUDIT),
];

/** Kept for the palette, which lists these under "Hệ thống". */
export const BOTTOM_NAV: CoreNavItem[] = [AUDIT];

export const HOME_NAV = HOME;

// ---------------------------------------------------------------- sidebar layout

export type SectionId = 'top' | 'brain' | 'marketing' | 'sale' | 'system';

/** Where a module's `group` is shown. `care` lives inside SALE under a collapsible "Chăm sóc khách hàng" group. */
export const GROUP_SECTION: Record<NavGroup, SectionId | 'more'> = {
  brain: 'brain',
  marketing: 'marketing',
  studio: 'marketing',
  sales: 'sale',
  care: 'sale',
  finance: 'more',
  ops: 'more',
  other: 'more',
};

export interface NavSectionDef {
  id: SectionId;
  /** caption; the top section has none */
  label?: string;
  /** core pages, always shown */
  items: CoreNavItem[];
  /** start of the section's colour (sidebar-section-* in main.css) */
  tone: string;
}

export const NAV_SECTIONS: NavSectionDef[] = [
  { id: 'top', items: [HOME, CHAT, TASKS, SCHEDULES], tone: 'workspace' },
  { id: 'brain', label: 'TRI THỨC', items: [], tone: 'intelligence' },
  { id: 'marketing', label: 'MARKETING', items: [], tone: 'marketing' },
  { id: 'sale', label: 'SALE', items: [], tone: 'sale' },
  { id: 'system', label: 'KHÔNG GIAN LÀM VIỆC', items: [BOTS, CONNECTIONS, SETTINGS], tone: 'collaborate' },
];

export interface NavGroupDef {
  id: string;
  label: string;
  icon: LucideIcon;
  items: CoreNavItem[];
  /** open the first time the sidebar is shown (before the viewer toggles it) */
  defaultOpen?: boolean;
}

export const KNOWLEDGE_GROUP: NavGroupDef = { id: 'knowledge', label: 'Second Brain', icon: Brain, items: [BRAIN, GRAPH, PACKS] };
export const ADVANCED_GROUP: NavGroupDef = { id: 'advanced', label: 'Nâng cao', icon: Wrench, items: ADVANCED_NAV };

/** Customer-care pages folded into a collapsible subgroup inside SALE. */
export const CARE_GROUP_ID = 'care';
export const CARE_GROUP_LABEL = 'Chăm sóc khách hàng';

/** Module pages of the finance / ops / other groups. */
export const MORE_GROUP_ID = 'more';
export const MORE_GROUP_LABEL = 'Khác';

/** Captions, for the quick-search palette. Keep every key of NavGroup. */
export const GROUP_LABEL: Record<string, string> = {
  brain: 'Brain',
  care: 'Sale · Chăm sóc khách hàng',
  sales: 'Sale',
  marketing: 'Marketing',
  studio: 'Marketing',
  finance: MORE_GROUP_LABEL,
  ops: MORE_GROUP_LABEL,
  other: MORE_GROUP_LABEL,
};

export const GROUP_ICON: Record<string, LucideIcon> = {
  brain: Brain, care: Handshake, sales: Handshake, marketing: Megaphone, studio: Wand2, finance: Landmark, ops: Workflow, other: Puzzle,
  [MORE_GROUP_ID]: CircleDollarSign,
};

export function isActive(current: string, item: { path: string; match?: string[] }): boolean {
  const hit = (p: string) => (p === '/' ? current === '/' : current === p || current.startsWith(`${p}/`));
  return hit(item.path) || (item.match ?? []).some(hit);
}

/** The one item that owns `current`: the longest matching path, so /brain/graph does not also light up /brain. */
export function bestMatch<T extends { path: string; match?: string[] }>(current: string, items: readonly T[]): T | undefined {
  const score = (i: T) => Math.max(...[i.path, ...(i.match ?? [])].filter((p) => isActive(current, { path: p })).map((p) => p.length), -1);
  let best: T | undefined;
  let bestScore = -1;
  for (const i of items) {
    const sc = score(i);
    if (sc > bestScore) { best = i; bestScore = sc; }
  }
  return best;
}

/** The module nav items shown in one section (or the "Khác" group), in their own order. */
export function moduleItemsFor<T extends { group: NavGroup }>(section: SectionId | 'more', items: readonly T[]): T[] {
  return items.filter((i) => GROUP_SECTION[i.group] === section);
}

/** Every path the sidebar can reach on its own, for tests: top-level items plus everything in "Nâng cao". */
export function reachableCorePaths(): string[] {
  return [...NAV_SECTIONS.flatMap((s) => s.items), ...KNOWLEDGE_GROUP.items, ...ADVANCED_GROUP.items].map((i) => i.path);
}

/** Accent-insensitive matching for Vietnamese navigation and route aliases. */
export function normalizeNavSearch(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
}
