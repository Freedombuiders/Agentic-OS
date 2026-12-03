import type { ZaloAccount } from '@aios/shared'
import { useLocale, type Locale } from '@/lib/i18n'
import { careI18n } from '@/i18n/care'
import { useAccounts } from './care-api'

export const CONNECTION: Record<ZaloAccount['connection'], { text: string; dot: string }> = {
  connected: { text: 'Active', dot: 'bg-emerald-500' },
  connecting: { text: 'Connecting…', dot: 'bg-amber-500' },
  disconnected: { text: 'Disconnected, retrying', dot: 'bg-red-500' },
  'need-login': { text: 'Login required', dot: 'bg-red-500' },
}

const CONNECTION_KEY = {
  connected: 'conn.connected',
  connecting: 'conn.connecting',
  disconnected: 'conn.disconnected',
  'need-login': 'conn.needLogin',
} as const satisfies Record<ZaloAccount['connection'], keyof typeof careI18n.messages>

export function connectionLabel(status: ZaloAccount['connection'], locale?: Locale): string {
  const key = CONNECTION_KEY[status] ?? CONNECTION_KEY.connecting
  return careI18n.t(key, undefined, locale)
}

export function useConnectionMeta(status: ZaloAccount['connection']): { text: string; dot: string } {
  const locale = useLocale()
  const base = CONNECTION[status] ?? CONNECTION.connecting
  return { dot: base.dot, text: connectionLabel(status, locale) }
}

/** Tên hiển thị của nick: tên Zalo thật, không có thì nhãn đặt trong app. */
export const nickName = (a: Pick<ZaloAccount, 'displayName' | 'label'>) => a.displayName || a.label

/** Tra nick theo id (dùng ở danh sách hội thoại / header chat). */
export function useNickMap() {
  const list = useAccounts().data?.accounts ?? []
  return { list, byId: new Map(list.map((a) => [a.id, a])) }
}
