import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

export const DREAM_TABS = ['channels', 'videos', 'clone', 'ideas', 'scripts', 'hooks', 'rules'] as const
export type DreamTab = (typeof DREAM_TABS)[number]

/**
 * Điều hướng trong trang Dream 100 bằng tham số URL:
 * - tab=<DreamTab> (mặc định videos)
 * - analysis=<videoId> mở ngăn Phân tích (Sheet) ở bất kỳ tab nào
 * - script=<id> mở kịch bản trong tab Kịch bản
 * - niche=<mã ngách | none> lọc nghiên cứu theo ngách (docs/NICHES.md); bỏ trống = mọi ngách
 */
export function useDreamNav() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: DreamTab = raw && (DREAM_TABS as readonly string[]).includes(raw) ? (raw as DreamTab) : 'videos'
  const analysisId = params.get('analysis')
  const scriptId = params.get('script') ? Number(params.get('script')) : null
  const niche = params.get('niche') ?? ''

  const patch = useCallback(
    (changes: Record<string, string | null>) =>
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          for (const [k, v] of Object.entries(changes)) {
            if (v === null) p.delete(k)
            else p.set(k, v)
          }
          return p
        },
        { replace: true },
      ),
    [setParams],
  )

  return {
    tab,
    analysisId,
    scriptId,
    niche,
    setNiche: (v: string) => patch({ niche: v || null }),
    goTab: (t: DreamTab) => patch({ tab: t === 'videos' ? null : t, script: null }),
    openAnalysis: (videoId: string) => patch({ analysis: videoId }),
    closeAnalysis: () => patch({ analysis: null }),
    openScript: (id: number | null) => patch({ tab: 'scripts', script: id === null ? null : String(id), analysis: null }),
  }
}
