// CRM (10X Growth OS) là MỘT trang (/growth) nhiều tab; tab nằm ở tham số ?tab=, chọn tab bằng mục con trên thanh bên.
// Chuyển tab từ trong màn: navigate(GROWTH_ROUTES.customers) hoặc growthHref('khach-hang', { id: '10X-CUS-000001' }).

// Các tab hiện thành mục con của "CRM" trên thanh bên (step = bước trong quy trình WHO 10X).
export const GROWTH_TABS = [
  { id: 'tong-quan', label: 'Tổng quan' },
  { id: 'crm', label: 'Pipeline' },
  { id: 'market-research', label: 'Market Research', step: 0 },
  { id: 'khach-hang', label: 'Khách hàng', step: 1 },
  { id: 'khao-sat', label: 'Khảo sát', step: 2 },
  { id: 'top-20', label: 'Top 20%', step: 3 },
  { id: 'dac-diem', label: 'Đặc điểm chung', step: 4 },
  { id: 'marketing-sales', label: 'Marketing & Sales', step: 5 },
  { id: 'bao-cao', label: 'Báo cáo' },
  { id: 'nhap-xuat', label: 'Nhập / Xuất' },
  { id: 'cai-dat', label: 'Cài đặt' },
] as const

export type GrowthTab = (typeof GROWTH_TABS)[number]['id']

export function growthHref(tab: GrowthTab, params: Record<string, string> = {}): string {
  const q = new URLSearchParams(tab === 'tong-quan' ? params : { tab, ...params })
  const s = q.toString()
  return s ? `/growth?${s}` : '/growth'
}

export const GROWTH_ROUTES = {
  overview: growthHref('tong-quan'),
  marketResearch: growthHref('market-research'),
  customers: growthHref('khach-hang'),
  crm: growthHref('crm'),
  surveys: growthHref('khao-sat'),
  top20: growthHref('top-20'),
  features: growthHref('dac-diem'),
  marketing: growthHref('marketing-sales'),
  reports: growthHref('bao-cao'),
  io: growthHref('nhap-xuat'),
  settings: growthHref('cai-dat'),
} as const
