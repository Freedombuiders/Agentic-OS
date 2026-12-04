import type { KeToanKey } from '@/i18n/ke-toan'

export const KE_TOAN_TABS: readonly { id: 'overview' | 'receivables' | 'ledger' | 'settings'; labelKey: KeToanKey; path: string }[] = [
  { id: 'overview', labelKey: 'tab.overview', path: '/accounting/overview' },
  { id: 'receivables', labelKey: 'tab.receivables', path: '/accounting/receivables' },
  { id: 'ledger', labelKey: 'tab.ledger', path: '/accounting/ledger' },
  { id: 'settings', labelKey: 'tab.settings', path: '/accounting/settings' },
]
