import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { MktComment, MktCommentRules, MktCommentSettings, MktCommentTestResult, MktPatchCommentSettings } from '@aios/shared'
import { api } from '@/lib/api'

const enc = encodeURIComponent
const json = (b: unknown) => JSON.stringify(b)
export type CommentGroup = 'drafts' | 'review' | 'log'

export const commentsApi = {
  settings: () => api<{ settings: MktCommentSettings[] }>('/marketing/comments/settings').then((r) => r.settings),
  patch: (channelId: string, b: MktPatchCommentSettings) =>
    api<{ settings: MktCommentSettings }>(`/marketing/comments/settings/${enc(channelId)}`, { method: 'PATCH', body: json(b) }).then((r) => r.settings),
  items: (group: CommentGroup) => api<{ items: MktComment[] }>(`/marketing/comments/items?group=${group}`).then((r) => r.items),
  approve: (id: string, text?: string) =>
    api<{ item: MktComment }>(`/marketing/comments/items/${enc(id)}/approve`, { method: 'POST', body: json(text ? { text } : {}) }).then((r) => r.item),
  discard: (id: string) => api<{ ok: true }>(`/marketing/comments/items/${enc(id)}/discard`, { method: 'POST' }),
  poll: () => api<{ ok: true }>('/marketing/comments/poll', { method: 'POST' }),
  test: (b: { channelId: string; text: string; authorName: string; rules?: MktCommentRules }) =>
    api<{ result: MktCommentTestResult }>('/marketing/comments/test', { method: 'POST', body: json(b) }).then((r) => r.result),
}

export const useCommentSettings = () => useQuery({ queryKey: ['mkt', 'comments', 'settings'], queryFn: commentsApi.settings })
export const useCommentItems = (group: CommentGroup) =>
  useQuery({ queryKey: ['mkt', 'comments', 'items', group], queryFn: () => commentsApi.items(group), refetchInterval: 30_000 })

export function useCommentAction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (f: () => Promise<unknown>) => f(),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['mkt', 'comments'] }),
  })
}
