import type { LucideIcon } from 'lucide-react'
import { crmHref } from '@/features/crm/routes'
import { shellI18n } from '@/i18n/shell'
import type { Locale } from '@/lib/i18n'
import {
  AudioLines,
  BadgeDollarSign,
  Bot,
  Brain,
  Calculator,
  CalendarClock,
  ClipboardCheck,
  Clapperboard,
  Fingerprint,
  Film,
  House,
  LayoutGrid,
  Megaphone,
  MessageCircle,
  Package,
  Plug,
  Radar,
  Send,
  ShieldCheck,
  ShieldAlert,
  ShoppingBag,
  SlidersHorizontal,
  Target,
} from 'lucide-react'

/** Khoá số đếm hiện cạnh mục menu (lấy từ useSystemSummary). */
export type NavBadge = 'approvals' | 'zalo' | 'settings'

export type ShellKey = keyof typeof shellI18n.messages

export interface NavChild {
  title: string
  titleKey: ShellKey
  to: string
  /** [BW] Màn số liệu mô phỏng (Bluewind Studio): gắn nhãn "Mô phỏng" ở menu và thanh tab. */
  sim?: boolean
}

export interface NavItem {
  title: string
  titleKey: ShellKey
  to: string
  icon: LucideIcon
  badge?: NavBadge
  /** Chỉ quản trị thấy và mở được (khoá API, kết nối, tiền, cài đặt hệ thống). Khớp danh sách ở apps/server/src/auth/policy.ts. */
  adminOnly?: boolean
  /** Mục con (hiện khi mở). to có thể kèm ?tab=. */
  children?: NavChild[]
}

export interface NavGroup {
  /** Nhãn nhóm hiện làm tiêu đề phân khu/phòng ban trên sidebar và breadcrumb. */
  label: string
  labelKey: ShellKey
  /** [BW] Không hiện tiêu đề nhóm (khối đầu menu: Tổng quan, Chờ duyệt). */
  hideLabel?: boolean
  items: NavItem[]
}

// [BW] Menu sắp theo phòng ban (kiểu ERP): Bán hàng · Marketing · Thương hiệu · Đội AI · Quản trị.
// Trang trùng việc gộp vào một mục, mỗi trang là một mục con (và một tab ở đầu trang, xem SectionTabs).
export const NAV: NavGroup[] = [
  {
    label: 'Home',
    labelKey: 'nav.group.home',
    hideLabel: true,
    items: [
      {
        title: 'Overview',
        titleKey: 'nav.overview',
        to: '/',
        icon: House,
        children: [
          // [BW] Bấm Tổng quan là mở thẳng Command Center (bảng số liệu toàn màn); tab 2 là sơ đồ cấu trúc hệ thống.
          { title: 'Command Center', titleKey: 'nav.bw.center', to: '/', sim: true },
          { title: 'Structure', titleKey: 'nav.overview.structure', to: '/structure' },
          { title: 'Today', titleKey: 'nav.overview.today', to: '/today' },
          { title: 'Mission Control', titleKey: 'nav.missionControl', to: '/mission-control' },
        ],
      },
      { title: 'Approvals', titleKey: 'nav.approvals', to: '/approvals', icon: ShieldCheck, badge: 'approvals' },
      { title: 'Daily Ops', titleKey: 'nav.dailyOps', to: '/daily-ops', icon: ClipboardCheck, adminOnly: true },
    ],
  },
  {
    label: 'Sales',
    labelKey: 'nav.group.sales',
    items: [
      // Đơn mọi sàn + tồn kho theo size. to = /sales; mục con theo ?tab=.
      {
        title: 'Orders & stock',
        titleKey: 'nav.sales',
        to: '/sales',
        icon: ShoppingBag,
        children: [
          { title: 'Overview', titleKey: 'nav.sales.overview', to: '/sales' },
          { title: 'Orders', titleKey: 'nav.sales.orders', to: '/sales?tab=orders' },
          { title: 'Stock by size', titleKey: 'nav.sales.inventory', to: '/sales?tab=inventory' },
          { title: 'Channels', titleKey: 'nav.sales.channels', to: '/sales?tab=channels' },
        ],
      },
      { title: 'Products', titleKey: 'nav.products', to: '/products', icon: Package },
      { title: 'Zalo Care', titleKey: 'nav.zaloCare', to: '/care', icon: MessageCircle, badge: 'zalo' },
      {
        title: 'Customers (CRM)',
        titleKey: 'nav.crm',
        to: '/crm',
        icon: Target,
        children: [
          { title: 'Overview', titleKey: 'nav.crm.overview', to: crmHref('overview') },
          { title: 'Customers', titleKey: 'nav.crm.customers', to: crmHref('customers') },
          { title: 'Companies', titleKey: 'nav.crm.companies', to: crmHref('companies') },
          { title: 'Pipeline', titleKey: 'nav.crm.pipeline', to: crmHref('pipeline') },
          { title: 'To-dos', titleKey: 'nav.crm.todos', to: crmHref('tasks') },
          { title: 'Contracts & payments', titleKey: 'nav.crm.contracts', to: crmHref('contracts') },
          { title: 'Import / Export', titleKey: 'nav.crm.io', to: crmHref('import-export') },
          { title: 'Settings', titleKey: 'nav.crm.settings', to: crmHref('settings') },
        ],
      },
    ],
  },
  {
    label: 'Marketing',
    labelKey: 'nav.group.marketing',
    items: [
      {
        title: 'Radar & ideas',
        titleKey: 'nav.ideas',
        to: '/bluewind/radar',
        icon: Radar,
        children: [
          { title: 'Competitor radar', titleKey: 'nav.bw.radarLive', to: '/bluewind/radar' },
          { title: 'Winning Video Radar', titleKey: 'nav.bw.radar', to: '/bluewind/radar-demo', sim: true },
          { title: 'Dream 100', titleKey: 'nav.content.dream100', to: '/content/dream100' },
          { title: 'Formats', titleKey: 'nav.content.formats', to: '/content/format' },
          { title: 'Ideas', titleKey: 'nav.content.ideas', to: '/content/ideas' },
        ],
      },
      // to = /content (chuyển sang /content/production) để mọi trang /content/* khác đều sáng mục này.
      {
        title: 'Content & calendar',
        titleKey: 'nav.content',
        to: '/content',
        icon: Megaphone,
        children: [
          { title: 'Production', titleKey: 'nav.content.production', to: '/content/production' },
          { title: 'Calendar', titleKey: 'nav.content.calendar', to: '/content/calendar' },
          { title: 'Results', titleKey: 'nav.content.results', to: '/content/results' },
          { title: 'Audit', titleKey: 'nav.content.audit', to: '/content/audit' },
        ],
      },
      {
        title: 'Video Studio',
        titleKey: 'nav.videoStudio',
        to: '/studio',
        icon: Film,
        children: [
          { title: 'Templates', titleKey: 'nav.videoStudio.templates', to: '/studio' },
          { title: 'Jobs', titleKey: 'nav.videoStudio.jobs', to: '/studio?tab=jobs' },
          { title: 'Flow Studio', titleKey: 'nav.videoStudio.flow', to: '/studio?tab=flow' },
          { title: 'Video library', titleKey: 'nav.bw.library', to: '/studio?tab=library' },
          { title: 'AI Video Factory', titleKey: 'nav.bw.factory', to: '/bluewind/factory-demo', sim: true },
          { title: 'AI thumbnails', titleKey: 'nav.videoStudio.thumbnails', to: '/thumbnails' },
          { title: 'Video prep', titleKey: 'nav.videoStudio.videoPrep', to: '/marketing/video' },
          { title: 'Settings', titleKey: 'nav.videoStudio.settings', to: '/studio?tab=settings' },
        ],
      },
      {
        title: 'Advertising',
        titleKey: 'nav.adsGroup',
        to: '/marketing/ads',
        icon: BadgeDollarSign,
        children: [
          { title: 'Facebook Ads', titleKey: 'nav.ads', to: '/marketing/ads' },
          { title: 'Ads & Revenue', titleKey: 'nav.bw.ads', to: '/bluewind/ads', sim: true },
        ],
      },
    ],
  },
  {
    label: 'Brand',
    labelKey: 'nav.group.brand',
    items: [
      {
        title: 'Brand DNA',
        titleKey: 'nav.bw.brand',
        to: '/bluewind/brand',
        icon: Fingerprint,
        children: [
          { title: 'Brand DNA', titleKey: 'nav.brandDna.dna', to: '/bluewind/brand', sim: true },
          { title: 'AI KOLs', titleKey: 'nav.bw.kol', to: '/bluewind/kol' },
          { title: 'Brand setup', titleKey: 'nav.brandSetup', to: '/marketing/setup' },
          { title: 'Personas & voice', titleKey: 'nav.brandSetup.personas', to: '/marketing/setup?tab=personas' },
          { title: 'Channels', titleKey: 'nav.brandSetup.channels', to: '/marketing/setup?tab=channels' },
          { title: 'Brain sources', titleKey: 'nav.brandSetup.brain', to: '/marketing/setup?tab=brain' },
        ],
      },
      { title: 'Brand Guard', titleKey: 'nav.brandGuard', to: '/brand-guard', icon: ShieldAlert }, // luật cứng R1–R7
      {
        title: 'Brain',
        titleKey: 'nav.brain',
        to: '/brain',
        icon: Brain,
        children: [
          { title: 'Vault', titleKey: 'nav.brain.vault', to: '/brain' },
          { title: 'Business model', titleKey: 'nav.business', to: '/brain?tab=business' },
          { title: 'Graph', titleKey: 'nav.brain.graph', to: '/brain?tab=graph' },
          { title: 'Folders', titleKey: 'nav.brain.folders', to: '/brain?tab=folders' },
          { title: 'Memory', titleKey: 'nav.brain.memory', to: '/brain?tab=memory' },
          { title: 'Self-learning', titleKey: 'nav.brain.learning', to: '/brain?tab=learning' },
        ],
      },
    ],
  },
  {
    label: 'AI team',
    labelKey: 'nav.group.aiTeam',
    items: [
      {
        title: 'Bot team',
        titleKey: 'nav.bots',
        to: '/genbot',
        icon: Bot,
        children: [
          { title: 'Bots', titleKey: 'nav.bots.list', to: '/genbot' },
          { title: 'Bot City', titleKey: 'nav.botCity', to: '/bot-city' },
          { title: 'AI staff', titleKey: 'nav.bw.team', to: '/bluewind/team', sim: true },
        ],
      },
      { title: 'Skills Library', titleKey: 'nav.skills', to: '/skills', icon: LayoutGrid },
      {
        title: 'Routines & runs',
        titleKey: 'nav.schedule',
        to: '/routines',
        icon: CalendarClock,
        children: [
          { title: 'Routines', titleKey: 'nav.routines', to: '/routines' },
          { title: 'Runs', titleKey: 'nav.runs', to: '/runs' },
        ],
      },
    ],
  },
  {
    label: 'Admin',
    labelKey: 'nav.group.admin',
    items: [
      // to = /accounting (chuyển sang /accounting/overview) để mọi tab /accounting/* đều sáng mục này.
      {
        title: 'Accounting',
        titleKey: 'nav.accounting',
        to: '/accounting',
        icon: Calculator,
        adminOnly: true,
        children: [
          { title: 'Overview', titleKey: 'nav.accounting.overview', to: '/accounting/overview' },
          { title: 'Receivables', titleKey: 'nav.accounting.receivables', to: '/accounting/receivables' },
          { title: 'Ledger', titleKey: 'nav.accounting.ledger', to: '/accounting/ledger' },
          { title: 'Settings', titleKey: 'nav.accounting.settings', to: '/accounting/settings' },
        ],
      },
      {
        title: 'Connections',
        titleKey: 'nav.connections',
        to: '/connections',
        icon: Plug,
        adminOnly: true,
        children: [
          { title: 'Services', titleKey: 'nav.connections.services', to: '/connections' },
          { title: 'Social channels', titleKey: 'nav.connections.social', to: '/marketing/channels' },
        ],
      },
      { title: 'Settings', titleKey: 'nav.settings', to: '/settings', icon: SlidersHorizontal, badge: 'settings', adminOnly: true },
    ],
  },
]

/** Trang không có trong menu nhưng cần tên cho breadcrumb / ⌘K. */
export const EXTRA_PAGES: { title: string; titleKey: ShellKey; to: string; parent?: string; parentKey?: ShellKey; icon: LucideIcon }[] = [
  { title: 'Jarvis', titleKey: 'nav.extra.jarvis', to: '/jarvis', parent: 'Home', parentKey: 'nav.group.home', icon: AudioLines },
  { title: 'Broadcasts', titleKey: 'nav.broadcasts', to: '/care?tab=broadcasts', parent: 'Zalo Care', parentKey: 'nav.zaloCare', icon: Send },
  { title: 'Video Studio', titleKey: 'nav.videoStudio', to: '/content/posts', parent: 'Content', parentKey: 'nav.content', icon: Clapperboard },
  { title: 'All content', titleKey: 'nav.extra.allContent', to: '/content/all', parent: 'Content', parentKey: 'nav.content', icon: Megaphone },
  { title: 'Learn from posts', titleKey: 'nav.extra.learnFromPosts', to: '/marketing/learn', parent: 'Marketing', parentKey: 'nav.group.marketing', icon: Megaphone },
  { title: 'Social', titleKey: 'nav.extra.social', to: '/social', parent: 'Marketing', parentKey: 'nav.group.marketing', icon: Megaphone },
]

export function navText(key: ShellKey, locale?: Locale): string {
  return shellI18n.t(key, undefined, locale)
}

export function findNavEntry(pathname: string): { group: string; groupKey: ShellKey; item: NavItem } | undefined {
  const all = NAV.flatMap((g) => g.items.map((item) => ({ group: g.label, groupKey: g.labelKey, item })))
  return (
    all.find((e) => e.item.to === pathname) ??
    all.find((e) => e.item.children?.some((c) => c.to.split('?')[0] === pathname)) ??
    // [BW] Trang chi tiết của một mục con (vd. /runs/123 thuộc Lịch & lượt chạy).
    all.find((e) => e.item.children?.some((c) => c.to.split('?')[0] !== '/' && pathname.startsWith(`${c.to.split('?')[0]}/`))) ??
    all.filter((e) => e.item.to !== '/' && pathname.startsWith(e.item.to)).sort((a, b) => b.item.to.length - a.item.to.length)[0]
  )
}

/** Đường dẫn thuộc mục menu chỉ-quản-trị (kể cả mục con như /marketing/channels). */
export function isAdminOnlyPath(pathname: string): boolean {
  return NAV.some((g) =>
    g.items.some(
      (it) =>
        it.adminOnly === true &&
        (pathname === it.to || pathname.startsWith(`${it.to}/`) || (it.children ?? []).some((c) => c.to.split('?')[0] === pathname)),
    ),
  )
}

export function findNavItem(pathname: string): NavItem | undefined {
  return findNavEntry(pathname)?.item
}

/** [BW] Mục con có đang mở không: cùng đường dẫn và cùng ?tab= (mục con không có tab khớp khi URL không có tab). */
export function childActive(to: string, pathname: string, search: string): boolean {
  const [p, q = ''] = to.split('?')
  if (pathname !== p) return false
  return (new URLSearchParams(search).get('tab') ?? '') === (new URLSearchParams(q).get('tab') ?? '')
}
