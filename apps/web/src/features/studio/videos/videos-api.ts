import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { VlChannel, VlChannelInput, VlGraph, VlPost, VlVideo, VlVideoInput } from '@aios/shared'
import { api } from '@/lib/api'

const json = (b: unknown) => JSON.stringify(b)
const KEY = ['videos'] as const

export const vlApi = {
  graph: () => api<VlGraph>('/videos/graph'),
  createVideo: (b: Partial<VlVideoInput>) => api<VlVideo>('/videos', { method: 'POST', body: json(b) }),
  updateVideo: ({ id, ...b }: Partial<VlVideoInput> & { id: string }) => api<VlVideo>(`/videos/${id}`, { method: 'PATCH', body: json(b) }),
  deleteVideo: (id: string) => api<{ ok: true }>(`/videos/${id}`, { method: 'DELETE' }),
  addPost: ({ videoId, ...b }: { videoId: string; channelId: string; url: string; postedAt: string | null; views: number | null; likes: number | null; force?: boolean }) =>
    api<VlPost>(`/videos/${videoId}/posts`, { method: 'POST', body: json(b) }),
  deletePost: (id: string) => api<{ ok: true }>(`/videos/posts/${id}`, { method: 'DELETE' }),
  createChannel: (b: Partial<VlChannelInput>) => api<VlChannel>('/videos/channels', { method: 'POST', body: json(b) }),
  deleteChannel: (id: string) => api<{ ok: true }>(`/videos/channels/${id}`, { method: 'DELETE' }),
}

export const videoFileUrl = (id: string) => `/api/videos/${id}/file`
export const useVideoGraph = () => useQuery({ queryKey: [...KEY, 'graph'], queryFn: vlApi.graph, refetchInterval: 30_000 })

export function useVlMutation<A, R>(fn: (a: A) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) })
}
