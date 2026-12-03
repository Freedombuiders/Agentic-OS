// CRM là MỘT trang /crm nhiều tab (?tab=); tab hiện thành mục con của "CRM" trên thanh bên.
// Mở bản ghi: crmHref('khach-hang', { id: '12' }) · navigate(crmHref('pipeline')).

export const CRM_TABS = [
  { id: 'tong-quan', label: 'Overview' },
  { id: 'khach-hang', label: 'Customers' },
  { id: 'cong-ty', label: 'Companies' },
  { id: 'pipeline', label: 'Pipeline' },
  { id: 'viec-can-lam', label: 'To-dos' },
  { id: 'hop-dong', label: 'Contracts & payments' },
  { id: 'nhap-xuat', label: 'Import / Export' },
  { id: 'cai-dat', label: 'Settings' },
] as const

export type CrmTab = (typeof CRM_TABS)[number]['id']

export function crmHref(tab: CrmTab, params: Record<string, string | number> = {}): string {
  const p = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)]))
  const q = new URLSearchParams(tab === 'tong-quan' ? p : { tab, ...p })
  const s = q.toString()
  return s ? `/crm?${s}` : '/crm'
}
