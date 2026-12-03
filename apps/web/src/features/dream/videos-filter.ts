import { useCallback, useMemo, useRef } from 'react'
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
  // Bản mới nhất, cập nhật ngay khi gọi (không chờ URL vẽ lại) để bấm nhanh nhiều lần vẫn cộng dồn.
  const latest = useRef(filter)
  const seenRaw = useRef(raw)
  if (seenRaw.current !== raw) { seenRaw.current = raw; latest.current = filter }
  const setFilter = useCallback(
    (next: DreamVideoFilter) => {
      latest.current = next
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
  const patchFilter = useCallback((p: Partial<DreamVideoFilter> | ((cur: DreamVideoFilter) => Partial<DreamVideoFilter>)) => setFilter({ ...latest.current, ...(typeof p === 'function' ? p(latest.current) : p) }), [setFilter])
  return { filter, setFilter, patchFilter }
}

/** Tạo giá trị tham số `f` để sang tab Video lọc theo một kênh. */
export const channelFilterParam = (channelId: string) => JSON.stringify({ channels: [channelId], sort: 'newest' })
