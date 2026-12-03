import type { KeToanKey } from '@/i18n/ke-toan'

export const KE_TOAN_TABS: readonly { id: 'tong-quan' | 'cong-no' | 'so-thu-chi' | 'cai-dat'; labelKey: KeToanKey; path: string }[] = [
  { id: 'tong-quan', labelKey: 'tab.tong-quan', path: '/ke-toan/tong-quan' },
  { id: 'cong-no', labelKey: 'tab.cong-no', path: '/ke-toan/cong-no' },
  { id: 'so-thu-chi', labelKey: 'tab.so-thu-chi', path: '/ke-toan/so-thu-chi' },
  { id: 'cai-dat', labelKey: 'tab.cai-dat', path: '/ke-toan/cai-dat' },
]
