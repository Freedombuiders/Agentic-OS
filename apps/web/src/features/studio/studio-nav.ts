import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

export const STUDIO_TABS = ['mau', 'viec', 'flow', 'cai-dat'] as const
export type StudioTab = (typeof STUDIO_TABS)[number]

export function useStudioTab() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: StudioTab = raw && (STUDIO_TABS as readonly string[]).includes(raw) ? (raw as StudioTab) : 'mau'
  const goTab = useCallback((t: StudioTab) => setParams(t === 'mau' ? {} : { tab: t }, { replace: true }), [setParams])
  return { tab, goTab }
}
