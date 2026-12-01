import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import type { DreamVideoFilter } from '@aios/shared'

export const DEFAULT_VIDEO_FILTER: DreamVideoFilter = { minRatio: 2, days: 30, sort: 'ratio' }

export function parseFilterParam(raw: string | null): DreamVideoFilter {
  if (!raw) return DEFAULT_VIDEO_FILTER
  try {
    const v: unknown = JSON.parse(raw)
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as DreamVideoFilter
  } catch {
    /* tham số hỏng: dùng mặc định */
  }
  return DEFAULT_VIDEO_FILTER
}

/** Bộ lọc tab Video lưu trong URL (tham số `f` = JSON) để tải lại trang không mất. */
export function useVideoFilter() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('f')
  const filter = useMemo(() => parseFilterParam(raw), [raw])
  const setFilter = useCallback(
    (next: DreamVideoFilter) => {
      const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined && v !== '')) as DreamVideoFilter
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          p.set('f', JSON.stringify(clean))
          return p
        },
        { replace: true },
      )
    },
    [setParams],
  )
  return { filter, setFilter }
}

/** Tạo giá trị tham số `f` để sang tab Video lọc theo một kênh. */
export const channelFilterParam = (channelId: string) => JSON.stringify({ channels: [channelId], sort: 'newest' })
