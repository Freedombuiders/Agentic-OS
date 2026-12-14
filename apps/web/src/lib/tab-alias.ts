import { useEffect } from 'react'
import { useSearchParams } from 'react-router'

/**
 * Link cũ mang giá trị tiếng Việt (?tab=khach-hang...). Đọc tham số `key`, đổi giá trị cũ sang giá trị tiếng Anh
 * theo bảng `aliases` (cũ → mới) và ghi lại URL bằng replace (không thêm mục lịch sử). Trả về giá trị đã chuẩn hoá.
 */
export function useAliasedParam(key: string, aliases: Record<string, string>): string | null {
  const [params, setParams] = useSearchParams()
  const raw = params.get(key)
  const next = raw !== null && Object.prototype.hasOwnProperty.call(aliases, raw) ? aliases[raw] : raw
  useEffect(() => {
    if (raw !== null && next !== raw) {
      setParams((p) => { const n = new URLSearchParams(p); n.set(key, next as string); return n }, { replace: true })
    }
  }, [raw, next, key, setParams])
  return next
}

export const STUDIO_TAB_ALIASES = { mau: 'templates', viec: 'jobs', 'cai-dat': 'settings', 'xuong-ugc': 'ugc', 'kho-video': 'videos' }
export const CRM_TAB_ALIASES = {
  'tong-quan': 'overview', 'khach-hang': 'customers', 'cong-ty': 'companies', 'viec-can-lam': 'tasks',
  'hop-dong': 'contracts', 'nhap-xuat': 'import-export', 'cai-dat': 'settings',
}
export const CRM_CONTRACT_SUB_ALIASES = { 'cong-no': 'receivables', 'hop-dong': 'contracts' }
export const OUTREACH_TAB_ALIASES = {
  nhom: 'groups', 'thanh-vien': 'members', 'gui-nhom': 'broadcasts', 'chien-dich': 'campaigns', 'ban-be': 'friends',
}
export const MARKETING_CONTENT_TAB_ALIASES = { kho: 'library', hoc: 'learn' }
