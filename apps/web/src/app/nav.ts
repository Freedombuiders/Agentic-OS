import type { LucideIcon } from 'lucide-react'
import { crmHref } from '@/features/crm/routes'
import { shellI18n } from '@/i18n/shell'
import type { Locale } from '@/lib/i18n'
import {
  AudioLines,
  BadgeDollarSign,
  Bot,
  Brain,
  Building2,
  Calculator,
  CalendarClock,
  Clapperboard,
  Fingerprint,
  Gauge,
  Film,
  House,
  LayoutDashboard,
  LineChart,
  Radar,
  Sparkles,
  Image,
  LayoutGrid,
  List,
  Megaphone,
  MessageCircle,
  Package,
  Plug,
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

export interface NavItem {
  title: string
  titleKey: ShellKey
  to: string
  icon: LucideIcon
  badge?: NavBadge
  /** Chỉ quản trị thấy và mở được (khoá API, kết nối, tiền, cài đặt hệ thống). Khớp danh sách ở apps/server/src/auth/policy.ts. */
  adminOnly?: boolean
  /** Mục con (hiện khi mở). to có thể kèm ?tab=. */
  children?: { title: string; titleKey: ShellKey; to: string }[]
}

export interface NavGroup {
  /** Nhãn nhóm hiện làm tiêu đề phân khu/phòng ban trên sidebar và breadcrumb. */
  label: string
  labelKey: ShellKey
  items: NavItem[]
}

export const NAV: NavGroup[] = [
  {
    label: 'Workspace',
    labelKey: 'nav.group.workspace',
    items: [
      { title: 'Hub', titleKey: 'nav.hub', to: '/', icon: House },
      { title: 'Mission Control', titleKey: 'nav.missionControl', to: '/mission-control', icon: Gauge },
      { title: 'Agents', titleKey: 'nav.agents', to: '/genbot', icon: Bot },
      { title: 'Bot City', titleKey: 'nav.botCity', to: '/bot-city', icon: Building2 },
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
        ],
      },
    ],
  },
  {
    // [BW] Bluewind Studio: 6 màn trực quan của bản demo (số liệu mô phỏng), xem StudioLayout.
    label: 'Bluewind Studio',
    labelKey: 'nav.group.bwStudio',
    items: [
      { title: 'Command Center', titleKey: 'nav.bw.center', to: '/bluewind/center', icon: LayoutDashboard },
      { title: 'Winning Video Radar', titleKey: 'nav.bw.radar', to: '/bluewind/radar', icon: Radar },
      { title: 'AI Video Factory', titleKey: 'nav.bw.factory', to: '/bluewind/factory', icon: Clapperboard },
      { title: 'Ads & Revenue', titleKey: 'nav.bw.ads', to: '/bluewind/ads', icon: LineChart },
      { title: 'Wind agent team', titleKey: 'nav.bw.team', to: '/bluewind/team', icon: Sparkles },
      { title: 'Brand DNA', titleKey: 'nav.bw.brand', to: '/bluewind/brand', icon: Fingerprint },
    ],
  },
  {
    label: 'Sales',
    labelKey: 'nav.group.sales',
    items: [
      // [BW] Đơn mọi sàn + tồn kho theo size. to = /sales; mục con theo ?tab=.
      {
        title: 'Omnichannel sales',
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
      { title: 'Zalo Care', titleKey: 'nav.zaloCare', to: '/care', icon: MessageCircle, badge: 'zalo' },
      {
        title: 'CRM',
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
      { title: 'Products', titleKey: 'nav.products', to: '/products', icon: Package },
    ],
  },
  {
    label: 'Work',
    labelKey: 'nav.group.work',
    items: [
      { title: 'Approvals', titleKey: 'nav.approvals', to: '/approvals', icon: ShieldCheck, badge: 'approvals' },
      { title: 'Runs', titleKey: 'nav.runs', to: '/runs', icon: List },
      { title: 'Routines', titleKey: 'nav.routines', to: '/routines', icon: CalendarClock },
      { title: 'Skills Library', titleKey: 'nav.skills', to: '/skills', icon: LayoutGrid },
    ],
  },
  {
    label: 'Marketing',
    labelKey: 'nav.group.marketing',
    items: [
      // to = /content (chuyển sang /content/production) để mọi tab /content/* đều sáng mục này.
      {
        title: 'Content',
        titleKey: 'nav.content',
        to: '/content',
        icon: Megaphone,
        children: [
          { title: 'Dream 100', titleKey: 'nav.content.dream100', to: '/content/dream100' },
          { title: 'Formats', titleKey: 'nav.content.formats', to: '/content/format' },
          { title: 'Ideas', titleKey: 'nav.content.ideas', to: '/content/ideas' },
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
          { title: 'Video prep', titleKey: 'nav.videoStudio.videoPrep', to: '/marketing/video' },
          { title: 'Settings', titleKey: 'nav.videoStudio.settings', to: '/studio?tab=settings' },
        ],
      },
      { title: 'AI Thumbnail Studio', titleKey: 'nav.thumbnails', to: '/thumbnails', icon: Image },
      { title: 'Brand Guard', titleKey: 'nav.brandGuard', to: '/brand-guard', icon: ShieldAlert }, // [BW] luật cứng R1–R7
      { title: 'Ads', titleKey: 'nav.ads', to: '/marketing/ads', icon: BadgeDollarSign },
      {
        title: 'Brand setup',
        titleKey: 'nav.brandSetup',
        to: '/marketing/setup',
        icon: Fingerprint,
        children: [
          { title: 'Brand', titleKey: 'nav.brandSetup.brand', to: '/marketing/setup' },
          { title: 'Personas & voice', titleKey: 'nav.brandSetup.personas', to: '/marketing/setup?tab=personas' },
          { title: 'Channels', titleKey: 'nav.brandSetup.channels', to: '/marketing/setup?tab=channels' },
          { title: 'Brain sources', titleKey: 'nav.brandSetup.brain', to: '/marketing/setup?tab=brain' },
        ],
      },
    ],
  },
  {
    label: 'Finance',
    labelKey: 'nav.group.finance',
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
    ],
  },
  {
    label: 'System',
    labelKey: 'nav.group.system',
    items: [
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
  { title: 'Jarvis', titleKey: 'nav.extra.jarvis', to: '/jarvis', parent: 'Workspace', parentKey: 'nav.group.workspace', icon: AudioLines },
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
