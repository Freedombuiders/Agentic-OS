import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CareActivity, CareAction, CareAssignment, CareOverview, CareRules, CareThread, CareThreadDetail, CareThreadPatch, ZaloAccount, ZaloLoginSession } from '@aios/shared'
import { api } from '@/lib/api'

const POLL = 3000 // cập nhật bằng polling 3 giây: đơn giản và chắc chắn

export type Tab = 'reply' | 'waiting' | 'done'

export const useAccounts = () =>
  useQuery({ queryKey: ['zalo', 'accounts'], queryFn: () => api<{ accounts: ZaloAccount[] }>('/zalo/accounts'), refetchInterval: POLL })

export const useOverview = () =>
  useQuery({ queryKey: ['care', 'overview'], queryFn: () => api<CareOverview>('/care/overview'), refetchInterval: POLL })

export const useThreads = (tab: Tab, q: string, unread: boolean) =>
  useQuery({
    queryKey: ['care', 'threads', tab, q, unread],
    queryFn: () => api<{ threads: CareThread[] }>(`/care/threads?tab=${tab}&q=${encodeURIComponent(q)}${unread ? '&unread=1' : ''}`),
    refetchInterval: POLL,
  })

export const useThreadDetail = (id: number | null) =>
  useQuery({
    queryKey: ['care', 'thread', id],
    queryFn: () => api<CareThreadDetail>(`/care/threads/${id}`),
    enabled: id != null,
    refetchInterval: POLL,
  })

export const useAssignment = (accountId: string | null) =>
  useQuery({
    queryKey: ['care', 'assignment', accountId],
    queryFn: () => api<CareAssignment>(`/care/accounts/${accountId}/assignment`),
    enabled: accountId != null,
  })

export const useLoginSession = (sid: string | null) =>
  useQuery({
    queryKey: ['zalo', 'login', sid],
    queryFn: () => api<ZaloLoginSession>(`/zalo/accounts/login/${sid}`),
    enabled: sid != null,
    refetchInterval: (q) => (q.state.data && ['ok', 'cancelled', 'error', 'expired', 'declined'].includes(q.state.data.phase) ? false : 1500),
  })

export function useCareMutations() {
  const qc = useQueryClient()
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['care'] })
    void qc.invalidateQueries({ queryKey: ['zalo'] })
  }
  const post = (path: string, body?: unknown) => api<Record<string, unknown>>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })
  return {
    send: useMutation({ mutationFn: (v: { id: number; text: string; requestId: string }) => post(`/care/threads/${v.id}/messages`, { text: v.text, requestId: v.requestId }), onSettled: refresh }),
    askBot: useMutation({ mutationFn: (id: number) => post(`/care/threads/${id}/ask-bot`) as Promise<{ ok: boolean; action?: string; reason?: string }>, onSettled: refresh }),
    approve: useMutation({
      mutationFn: (v: { id: number; text?: string; requestId: string; expectedRevision: number }) =>
        post(`/care/drafts/${v.id}/approve`, { text: v.text, requestId: v.requestId, expectedRevision: v.expectedRevision }),
      onSettled: refresh,
    }),
    discard: useMutation({ mutationFn: (id: number) => post(`/care/drafts/${id}/discard`), onSettled: refresh }),
    patchThread: useMutation({
      mutationFn: (v: { id: number; patch: CareThreadPatch }) => api(`/care/threads/${v.id}`, { method: 'PATCH', body: JSON.stringify(v.patch) }),
      onSettled: refresh,
    }),
    saveAssignment: useMutation({
      mutationFn: (v: { accountId: string; value: CareAssignment }) => api<CareAssignment>(`/care/accounts/${v.accountId}/assignment`, { method: 'PUT', body: JSON.stringify(v.value) }),
      onSettled: refresh,
    }),
    markRead: useMutation({ mutationFn: (id: number) => post(`/care/threads/${id}/read`), onSettled: refresh }),
    patchAccount: useMutation({
      mutationFn: (v: { id: string; sendEnabled: boolean }) => api(`/zalo/accounts/${v.id}`, { method: 'PATCH', body: JSON.stringify({ sendEnabled: v.sendEnabled }) }),
      onSettled: refresh,
    }),
    logout: useMutation({ mutationFn: (id: string) => post(`/zalo/accounts/${id}/logout`), onSettled: refresh }),
    startLogin: useMutation({ mutationFn: () => post('/zalo/accounts/login') as Promise<{ sessionId: string }> }),
    cancelLogin: useMutation({ mutationFn: (sid: string) => post(`/zalo/accounts/login/${sid}/cancel`) }),
  }
}

export const newRequestId = () => crypto.randomUUID()

export function formatTime(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const now = new Date()
  const hm = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === now.toDateString()) return hm
  const y = new Date(now.getTime() - 86_400_000)
  if (d.toDateString() === y.toDateString()) return 'Hôm qua'
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
}

export const MODE_LABEL = { observe: 'Chỉ theo dõi', draft: 'Soạn nháp' } as const
export const SOURCE_LABEL = { conversation: 'riêng hội thoại', 'nick-dm': 'theo nick', 'nick-group': 'theo nick', default: 'mặc định' } as const

export const useRules = () => useQuery({ queryKey: ['care', 'rules'], queryFn: () => api<CareRules>('/care/rules') })

/** Hội thoại có bot hoặc chế độ riêng (ghi đè thiết lập nick). */
export const useOverrideThreads = () =>
  useQuery({ queryKey: ['care', 'threads', 'override'], queryFn: () => api<{ threads: CareThread[] }>('/care/threads?override=1') })

export type ActivityFilter = 'all' | CareAction
export const ACTION_LABEL: Record<CareAction, string> = { draft: 'Soạn nháp', skip: 'Bỏ qua', handoff: 'Chuyển người', error: 'Lỗi', other: 'Khác' }

export const useActivity = (action: ActivityFilter) =>
  useInfiniteQuery({
    queryKey: ['care', 'activity', action],
    queryFn: ({ pageParam }) =>
      api<{ activity: CareActivity[]; nextBefore: number | null }>(`/care/activity?limit=30&action=${action}${pageParam ? `&before=${pageParam}` : ''}`),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextBefore ?? undefined,
  })
