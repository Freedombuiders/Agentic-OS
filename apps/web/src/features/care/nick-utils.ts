import type { ZaloAccount } from '@aios/shared'
import { useAccounts } from './care-api'

export const CONNECTION: Record<ZaloAccount['connection'], { text: string; dot: string }> = {
  connected: { text: 'Đang hoạt động', dot: 'bg-emerald-500' },
  connecting: { text: 'Đang kết nối…', dot: 'bg-amber-500' },
  disconnected: { text: 'Mất kết nối, đang thử lại', dot: 'bg-red-500' },
  'need-login': { text: 'Cần đăng nhập lại', dot: 'bg-red-500' },
}

/** Tên hiển thị của nick: tên Zalo thật, không có thì nhãn đặt trong app. */
export const nickName = (a: Pick<ZaloAccount, 'displayName' | 'label'>) => a.displayName || a.label

/** Tra nick theo id (dùng ở danh sách hội thoại / header chat). */
export function useNickMap() {
  const list = useAccounts().data?.accounts ?? []
  return { list, byId: new Map(list.map((a) => [a.id, a])) }
}
