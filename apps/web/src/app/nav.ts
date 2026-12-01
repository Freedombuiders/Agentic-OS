import type { LucideIcon } from 'lucide-react'
import {
  BadgeDollarSign,
  Cable,
  Clapperboard,
  TrendingUp,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  Settings,
  Users,
  AppWindow,
} from 'lucide-react'

export interface NavItem {
  title: string
  to: string
  icon: LucideIcon
  /** Giai đoạn trong docs/KE-HOACH.md mà màn này được làm thật. */
  phase: string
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
      { title: 'Khách hàng', to: '/customers', icon: Users, phase: 'P3' },
    ],
  },
  {
    label: 'Marketing',
    items: [
      { title: 'Social', to: '/social', icon: TrendingUp, phase: 'P5' },
      { title: 'Nội dung', to: '/content', icon: Megaphone, phase: 'P5' },
      { title: 'Quảng cáo', to: '/marketing/ads', icon: BadgeDollarSign, phase: 'P5' },
      { title: 'Dream 100', to: '/dream', icon: Clapperboard, phase: 'P4' },
      { title: 'Kênh & kết nối', to: '/marketing/channels', icon: Cable, phase: 'P5' },
    ],
  },
  {
    label: 'Đội AI · GenBot',
    items: [
      { title: 'GenBot (nhúng)', to: '/genbot', icon: AppWindow, phase: 'P1' },
    ],
  },
  {
    label: 'Hệ thống',
    items: [{ title: 'Cài đặt', to: '/settings', icon: Settings, phase: 'P1' }],
  },
]

export function findNavItem(pathname: string): NavItem | undefined {
  const all = NAV.flatMap((g) => g.items)
  return (
    all.find((i) => i.to === pathname) ??
    all.filter((i) => i.to !== '/' && pathname.startsWith(i.to)).sort((a, b) => b.to.length - a.to.length)[0]
  )
}
