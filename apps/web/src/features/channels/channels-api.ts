// API /api/channels (hồ sơ kênh, tổng quan nhiều kênh) dùng chung cho Channels, Ideas, Production, Calendar, Review, Growth.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AgentTask, ChannelOverview, ChannelProfilePatch, ChannelsResponse } from '@aios/shared'
import { api } from '@/lib/api'

const enc = encodeURIComponent

export const channelsApi = {
  list: () => api<ChannelsResponse>('/channels'),
  get: (id: string) => api<ChannelOverview>(`/channels/${enc(id)}`),
  saveProfile: (id: string, b: ChannelProfilePatch) => api<ChannelOverview>(`/channels/${enc(id)}/profile`, { method: 'PUT', body: JSON.stringify(b) }),
  /** Giao bot Chiến lược đề xuất ý tưởng cho một kênh. */
  askIdeas: (id: string, count = 5) => api<AgentTask>(`/channels/${enc(id)}/ideas`, { method: 'POST', body: JSON.stringify({ count }) }),
  /** Giao ý tưởng cho mọi kênh sắp hết bài (hoặc các kênh đã chọn). */
  topUp: (channelIds?: string[]) => api<{ tasks: AgentTask[]; errors: string[] }>('/channels/top-up', { method: 'POST', body: JSON.stringify({ channelIds }) }),
}

export const CHANNELS_KEY = ['channels'] as const

/** Danh sách kênh + brand + người, dùng chung cho mọi bộ lọc phạm vi. */
export const useChannels = () => useQuery({ queryKey: CHANNELS_KEY, queryFn: channelsApi.list, staleTime: 30_000 })
export const useChannel = (id: string | undefined) =>
  useQuery({ queryKey: [...CHANNELS_KEY, id], queryFn: () => channelsApi.get(id!), enabled: !!id })

export function useSaveChannelProfile(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (b: ChannelProfilePatch) => channelsApi.saveProfile(id, b),
    onSuccess: () => qc.invalidateQueries({ queryKey: CHANNELS_KEY }),
  })
}
