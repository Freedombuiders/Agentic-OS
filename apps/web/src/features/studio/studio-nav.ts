import { useCallback } from 'react'
import { useSearchParams } from 'react-router'
import { STUDIO_TAB_ALIASES, useAliasedParam } from '@/lib/tab-alias'

export const STUDIO_TABS = ['templates', 'library', 'jobs', 'ugc', 'videos', 'locations', 'flow', 'settings'] as const
export type StudioTab = (typeof STUDIO_TABS)[number]
export const DEFAULT_TAB: StudioTab = 'library'

export function useStudioTab() {
  const [, setParams] = useSearchParams()
  const raw = useAliasedParam('tab', STUDIO_TAB_ALIASES)
  // Tab mặc định là Kho Template (mẫu đã phân tích). Thư viện mẫu cũ (motion, Flow, Viral…) đã ẩn: link cũ ?tab=templates về đây.
  const picked = raw === 'templates' ? DEFAULT_TAB : raw
  const tab: StudioTab = picked && (STUDIO_TABS as readonly string[]).includes(picked) ? (picked as StudioTab) : DEFAULT_TAB
  const goTab = useCallback((t: StudioTab) => setParams(t === DEFAULT_TAB ? {} : { tab: t }, { replace: true }), [setParams])
  return { tab, goTab }
}
