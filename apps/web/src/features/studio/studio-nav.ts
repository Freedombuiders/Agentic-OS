import { useCallback } from 'react'
import { useSearchParams } from 'react-router'
import { STUDIO_TAB_ALIASES, useAliasedParam } from '@/lib/tab-alias'

export const STUDIO_TABS = ['templates', 'library', 'jobs', 'ugc', 'videos', 'characters', 'locations', 'flow', 'settings'] as const
export type StudioTab = (typeof STUDIO_TABS)[number]

export function useStudioTab() {
  const [, setParams] = useSearchParams()
  const raw = useAliasedParam('tab', STUDIO_TAB_ALIASES)
  const tab: StudioTab = raw && (STUDIO_TABS as readonly string[]).includes(raw) ? (raw as StudioTab) : 'templates'
  const goTab = useCallback((t: StudioTab) => setParams(t === 'templates' ? {} : { tab: t }, { replace: true }), [setParams])
  return { tab, goTab }
}
