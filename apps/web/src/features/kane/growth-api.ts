// API lịch theo kênh, tăng trưởng, nhân bài, duyệt hàng loạt. kane-api.ts do người khác giữ nên các hook mới nằm ở đây.
import { useQuery } from '@tanstack/react-query'
import type { KaneCalendar, KaneGrowth } from '@aios/shared'
import { api } from '@/lib/api'
import { kaneApi, useKaneMutation } from './kane-api'

const qs = (p: Record<string, string | number | null | undefined>) => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(p)) if (v != null && v !== '') q.set(k, String(v))
  const s = q.toString()
  return s ? `?${s}` : ''
}

export const growthApi = {
  calendar: (p: { from: string; to: string; brandId?: string | null; ownerId?: string | null }) => api<KaneCalendar>(`/kane/calendar${qs(p)}`),
  growth: (p: { brandId?: string | null; channelId?: string | null; days?: number }) => api<KaneGrowth>(`/kane/growth${qs(p)}`),
}

export const useCalendar = (p: { from: string; to: string; brandId: string | null; ownerId: string | null }) =>
  useQuery({ queryKey: ['kane', 'calendar', p], queryFn: () => growthApi.calendar(p), refetchInterval: 60_000 })

export const useGrowth = (p: { brandId: string | null; channelId: string | null; days?: number }) =>
  useQuery({ queryKey: ['kane', 'growth', p], queryFn: () => growthApi.growth(p), refetchInterval: 120_000 })

export const useRemix = (ok?: (n: number) => void) =>
  useKaneMutation((a: { id: string; channelIds: string[]; note?: string }) => kaneApi.remix(a.id, { channelIds: a.channelIds, note: a.note ?? '' }), { keys: [['kane', 'ideas']], ok: (r) => ok?.(r.length) })

const REVIEW_KEYS = [['kane'], ['agent-tasks']] as const
export const useApproveJob = (ok?: () => void) => useKaneMutation((id: string) => kaneApi.approve(id), { keys: [...REVIEW_KEYS], ok: () => ok?.() })
export const useRedoJob = (ok?: () => void) => useKaneMutation((a: { id: string; message: string }) => kaneApi.redo(a.id, a.message), { keys: [...REVIEW_KEYS], ok: () => ok?.() })
export const useDiscardJob = (ok?: () => void) => useKaneMutation((id: string) => kaneApi.patchJob(id, { stage: 'discarded' }), { keys: [...REVIEW_KEYS], ok: () => ok?.() })
