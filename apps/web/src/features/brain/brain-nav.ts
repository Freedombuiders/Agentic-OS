import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

export const BRAIN_TABS = ['notes', 'business', 'graph', 'folders', 'memory', 'learning'] as const
export type BrainTab = (typeof BRAIN_TABS)[number]

/** Điều hướng bằng tham số URL: tab, folder (id thư mục), note (đường dẫn ghi chú). */
export function useBrainNav() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: BrainTab = raw && (BRAIN_TABS as readonly string[]).includes(raw) ? (raw as BrainTab) : 'notes'
  const folder = params.get('folder')
  const note = params.get('note')

  const patch = useCallback(
    (changes: Record<string, string | null>, replace = false) =>
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          for (const [k, v] of Object.entries(changes)) {
            if (v === null) p.delete(k)
            else p.set(k, v)
          }
          return p
        },
        { replace },
      ),
    [setParams],
  )
  return {
    tab, folder, note,
    goTab: (t: BrainTab) => patch({ tab: t === 'notes' ? null : t, view: null, step: null }),
    setFolder: (id: string) => patch({ folder: id, note: null }),
    openNote: (folderId: string, path: string) => patch({ tab: null, folder: folderId, note: path, view: null, step: null }),
    closeNote: () => patch({ note: null }),
  }
}
