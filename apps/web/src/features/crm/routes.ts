// CRM là MỘT trang /crm nhiều tab (?tab=); tab hiện thành mục con của "CRM" trên thanh bên.
// Mở bản ghi: crmHref('khach-hang', { id: '12' }) · navigate(crmHref('pipeline')).

export const CRM_TABS = [
  { id: 'tong-quan', label: 'Tổng quan' },
  { id: 'khach-hang', label: 'Khách hàng' },
  { id: 'cong-ty', label: 'Công ty' },
  { id: 'pipeline', label: 'Pipeline' },
  { id: 'viec-can-lam', label: 'Việc cần làm' },
  { id: 'hop-dong', label: 'Hợp đồng & thanh toán' },
  { id: 'nhap-xuat', label: 'Nhập / Xuất' },
  { id: 'cai-dat', label: 'Cài đặt' },
] as const

export type CrmTab = (typeof CRM_TABS)[number]['id']

export function crmHref(tab: CrmTab, params: Record<string, string | number> = {}): string {
  const p = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)]))
  const q = new URLSearchParams(tab === 'tong-quan' ? p : { tab, ...p })
  const s = q.toString()
  return s ? `/crm?${s}` : '/crm'
}
