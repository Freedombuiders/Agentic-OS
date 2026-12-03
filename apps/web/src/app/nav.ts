import type { LucideIcon } from 'lucide-react'
import { CRM_TABS, crmHref } from '@/features/crm/routes'
import { OUTREACH_TABS } from '@/features/zalo-outreach/routes'
import {
  BadgeDollarSign,
  Target,
  Cable,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  Settings,
  AppWindow,
  BookOpen,
  Package,
  Fingerprint,
  Video,
  Film,
  UsersRound,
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
    items: [{ title: 'Dashboard agent', to: '/', icon: LayoutDashboard, phase: 'P1' }],
  },
  {
    label: 'Sales',
    items: [
      { title: 'Chăm sóc Zalo', to: '/care', icon: MessageCircle, phase: 'P2' },
      {
        title: 'Nhóm & gửi hàng loạt',
        to: '/zalo-tools',
        icon: UsersRound,
        phase: 'P2',
        children: OUTREACH_TABS.map((t) => ({ title: t.label, to: `/zalo-tools?tab=${t.id}` })),
      },
      {
        title: 'CRM',
        to: '/crm',
        icon: Target,
        phase: 'P3',
        children: CRM_TABS.map((t) => ({ title: t.label, to: crmHref(t.id) })),
      },
      { title: 'Sản phẩm & dịch vụ', to: '/products', icon: Package, phase: 'P3' },
    ],
  },
  {
    label: 'Marketing',
    items: [
      { title: 'Nền móng thương hiệu', to: '/marketing/setup', icon: Fingerprint, phase: 'P5', children: [
        { title: 'Thương hiệu', to: '/marketing/setup' },
        { title: 'Nhân vật & giọng', to: '/marketing/setup?tab=personas' },
        { title: 'Gán kênh', to: '/marketing/setup?tab=channels' },
        { title: 'Nguồn Brain', to: '/marketing/setup?tab=brain' },
      ] },
      // to = /content (chuyển sang /content/san-xuat) để mọi tab /content/* đều sáng mục này.
      { title: 'Kho nội dung', to: '/content', icon: Megaphone, phase: 'P5', children: [
        { title: 'Dream 100', to: '/content/dream100' },
        { title: 'Format', to: '/content/format' },
        { title: 'Ý tưởng', to: '/content/y-tuong' },
        { title: 'Sản xuất', to: '/content/san-xuat' },
        { title: 'Kết quả & học', to: '/content/ket-qua' },
      ] },
      { title: 'Video Studio', to: '/studio', icon: Film, phase: 'P5', children: [
        { title: 'Mẫu video', to: '/studio' },
        { title: 'Việc đang làm', to: '/studio?tab=viec' },
        { title: 'Flow Studio', to: '/studio?tab=flow' },
        { title: 'Cài đặt', to: '/studio?tab=cai-dat' },
      ] },
      { title: 'Chuẩn bị video', to: '/marketing/video', icon: Video, phase: 'P5' },
      { title: 'Quảng cáo', to: '/marketing/ads', icon: BadgeDollarSign, phase: 'P5' },
      { title: 'Kết nối dịch vụ', to: '/marketing/channels', icon: Cable, phase: 'P5' },
    ],
  },
  {
    label: 'Đội AI · GenBot',
    items: [
      { title: 'Brains', to: '/brain', icon: BookOpen, phase: 'P6' },
      { title: 'Agents', to: '/genbot', icon: AppWindow, phase: 'P1' },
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
