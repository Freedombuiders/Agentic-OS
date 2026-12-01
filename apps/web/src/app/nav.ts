import type { LucideIcon } from 'lucide-react'
import { GROWTH_TABS, growthHref } from '@/features/growth/routes'
import {
  BadgeDollarSign,
  MessageSquareReply,
  Target,
  Cable,
  Clapperboard,
  Radar,
  TrendingUp,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  Settings,
  AppWindow,
  BookOpen,
  Package,
  GraduationCap,
} from 'lucide-react'

export interface NavItem {
  title: string
  to: string
  icon: LucideIcon
  /** Giai đoạn trong docs/KE-HOACH.md mà màn này được làm thật. */
  phase: string
  /** Mục con (hiện khi đang ở trang cha). to có thể kèm ?tab=. */
  children?: { title: string; to: string }[]
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const NAV: NavGroup[] = [
  {
    label: 'Tổng quan',
    items: [{ title: 'Hôm nay', to: '/', icon: LayoutDashboard, phase: 'P1' }],
  },
  {
    label: 'Sales',
    items: [
      { title: 'Chăm sóc Zalo', to: '/care', icon: MessageCircle, phase: 'P2' },
      {
        title: 'CRM',
        to: '/growth',
        icon: Target,
        phase: 'P3',
        children: GROWTH_TABS.map((t) => ({ title: t.label, to: growthHref(t.id) })),
      },
      { title: 'Sản phẩm & dịch vụ', to: '/products', icon: Package, phase: 'P3' },
    ],
  },
  {
    label: 'Marketing',
    items: [
      { title: 'Social', to: '/social', icon: TrendingUp, phase: 'P5' },
      { title: 'Nội dung', to: '/content', icon: Megaphone, phase: 'P5' },
      { title: 'Quảng cáo', to: '/marketing/ads', icon: BadgeDollarSign, phase: 'P5' },
      { title: 'Bình luận AI', to: '/marketing/comments', icon: MessageSquareReply, phase: 'P5' },
      { title: 'Học từ bài đăng', to: '/marketing/learn', icon: GraduationCap, phase: 'P5' },
      { title: 'Dream 100', to: '/dream', icon: Clapperboard, phase: 'P4' },
      { title: 'Theo dõi chuyên gia', to: '/experts', icon: Radar, phase: 'P4' },
      { title: 'Kênh & kết nối', to: '/marketing/channels', icon: Cable, phase: 'P5' },
    ],
  },
  {
    label: 'Đội AI · GenBot',
    items: [
      { title: 'Kho kiến thức', to: '/brain', icon: BookOpen, phase: 'P6' },
      { title: 'GenBot (nhúng)', to: '/genbot', icon: AppWindow, phase: 'P1' },
    ],
  },
  {
    label: 'Hệ thống',
    items: [{ title: 'Cài đặt', to: '/settings', icon: Settings, phase: 'P1' }],
  },
]

export function findNavEntry(pathname: string): { group: string; item: NavItem } | undefined {
  const all = NAV.flatMap((g) => g.items.map((item) => ({ group: g.label, item })))
  return (
    all.find((e) => e.item.to === pathname) ??
    all.filter((e) => e.item.to !== '/' && pathname.startsWith(e.item.to)).sort((a, b) => b.item.to.length - a.item.to.length)[0]
  )
}

export function findNavItem(pathname: string): NavItem | undefined {
  return findNavEntry(pathname)?.item
}
