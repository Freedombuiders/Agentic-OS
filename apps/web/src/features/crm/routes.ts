// CRM là MỘT trang /crm nhiều tab (?tab=); tab hiện thành mục con của "CRM" trên thanh bên.
// Mở bản ghi: crmHref('customers', { id: '12' }) · navigate(crmHref('pipeline')).

export const CRM_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'customers', label: 'Customers' },
  { id: 'companies', label: 'Companies' },
  { id: 'pipeline', label: 'Pipeline' },
  { id: 'tasks', label: 'To-dos' },
  { id: 'contracts', label: 'Contracts & payments' },
  { id: 'import-export', label: 'Import / Export' },
  { id: 'settings', label: 'Settings' },
] as const

export type CrmTab = (typeof CRM_TABS)[number]['id']

export function crmHref(tab: CrmTab, params: Record<string, string | number> = {}): string {
  const p = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)]))
  const q = new URLSearchParams(tab === 'overview' ? p : { tab, ...p })
  const s = q.toString()
  return s ? `/crm?${s}` : '/crm'
}
