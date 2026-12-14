import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CareAiMode, CareMember, CareMessage, CareReactionEmoji, CareSendBody, CareStickerItem, CareActivity, CareAction, CareAssignment, CareOverview, CareRules, CareThread, CareThreadDetail, CareThreadPatch, PancakePage, ZaloAccount, ZaloLoginSession } from '@aios/shared'
import { api, ApiError } from '@/lib/api'
import { intlLocale, type Locale } from '@/lib/i18n'
import { careI18n } from '@/i18n/care'

const POLL = 3000 // cập nhật bằng polling 3 giây: đơn giản và chắc chắn

export type CareMention = NonNullable<CareSendBody['mentions']>[number]
export type CareReaction = CareMessage['reactions'][number]

export type Tab = 'reply' | 'waiting' | 'done'

export const useAccounts = () =>
  useQuery({ queryKey: ['zalo', 'accounts'], queryFn: () => api<{ accounts: ZaloAccount[] }>('/zalo/accounts'), refetchInterval: POLL })

export const useOverview = () =>
  useQuery({ queryKey: ['care', 'overview'], queryFn: () => api<CareOverview>('/care/overview'), refetchInterval: POLL })

export const useThreads = (tab: Tab, q: string, unread: boolean, account: string | null = null) =>
  useQuery({
    queryKey: ['care', 'threads', tab, q, unread, account],
    queryFn: () =>
      api<{ threads: CareThread[] }>(`/care/threads?tab=${tab}&q=${encodeURIComponent(q)}${unread ? '&unread=1' : ''}${account ? `&account=${encodeURIComponent(account)}` : ''}`),
    refetchInterval: POLL,
  })

/** Tất cả nhóm của một nick (để phân nhóm cho bot). */
export const useGroupThreads = (account: string) =>
  useQuery({
    queryKey: ['care', 'threads', 'groups', account],
    queryFn: () => api<{ threads: CareThread[] }>(`/care/threads?tab=all&kind=group&account=${encodeURIComponent(account)}`),
  })

export const useThreadDetail = (id: number | null) =>
  useQuery({
    queryKey: ['care', 'thread', id],
    queryFn: () => api<CareThreadDetail>(`/care/threads/${id}`),
    enabled: id != null,
    refetchInterval: POLL,
  })

export const useStickers = (q: string, enabled = true) =>
  useQuery({
    queryKey: ['care', 'stickers', q],
    queryFn: () => api<CareStickerItem[]>(`/care/stickers?q=${encodeURIComponent(q)}`),
    enabled,
    staleTime: 5 * 60_000,
  })

export const useMembers = (id: number, enabled: boolean) =>
  useQuery({
    queryKey: ['care', 'members', id],
    queryFn: () => api<CareMember[]>(`/care/threads/${id}/members`),
    enabled,
    staleTime: 60_000,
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
    send: useMutation({
      mutationFn: (v: { id: number; text: string; requestId: string; replyToId?: number; mentions?: CareMention[]; urgency?: 0 | 1 | 2 }) =>
        post(`/care/threads/${v.id}/messages`, { text: v.text, requestId: v.requestId, replyToId: v.replyToId, mentions: v.mentions?.length ? v.mentions : undefined, urgency: v.urgency || undefined }),
      onSettled: refresh,
    }),
    react: useMutation({
      mutationFn: (v: { msgId: number; emoji: CareReactionEmoji | null }) => post(`/care/messages/${v.msgId}/reactions`, { emoji: v.emoji }) as Promise<{ ok: boolean; reactions: CareReaction[] }>,
      onSettled: refresh,
    }),
    recall: useMutation({ mutationFn: (msgId: number) => post(`/care/messages/${msgId}/recall`), onSettled: refresh }),
    sendSticker: useMutation({
      mutationFn: (v: { id: number; sticker: CareStickerItem; requestId: string }) =>
        post(`/care/threads/${v.id}/sticker`, { id: v.sticker.id, cateId: v.sticker.cateId, type: v.sticker.type, requestId: v.requestId }),
      onSettled: refresh,
    }),
    sendAttachment: useMutation({ mutationFn: sendAttachment, onSettled: refresh }),
    askBot: useMutation({ mutationFn: (id: number) => post(`/care/threads/${id}/ask-bot`) as Promise<{ ok: boolean; action?: string; reason?: string }>, onSettled: refresh }),
    approve: useMutation({
      mutationFn: (v: { id: number; text?: string; requestId: string; expectedRevision: number; images?: string[] }) =>
        post(`/care/drafts/${v.id}/approve`, { text: v.text, requestId: v.requestId, expectedRevision: v.expectedRevision, images: v.images }) as Promise<{ ok?: boolean; imageErrors?: string[] }>,
      onSettled: refresh,
    }),
    discard: useMutation({ mutationFn: (id: number) => post(`/care/drafts/${id}/discard`), onSettled: refresh }),
    assignThreads: useMutation({
      mutationFn: (v: { ids: number[]; botId: string | null }) => api<{ ok: boolean; changed: number }>('/care/threads/assign', { method: 'POST', body: JSON.stringify(v) }),
      onSettled: refresh,
    }),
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
    refreshProfiles: useMutation({ mutationFn: (id: string) => post(`/zalo/accounts/${id}/refresh-profiles`) as Promise<{ ok: boolean; queued: number }>, onSettled: refresh }),
    logout: useMutation({ mutationFn: (id: string) => post(`/zalo/accounts/${id}/logout`), onSettled: refresh }),
    startLogin: useMutation({ mutationFn: () => post('/zalo/accounts/login') as Promise<{ sessionId: string }> }),
    cancelLogin: useMutation({ mutationFn: (sid: string) => post(`/zalo/accounts/login/${sid}/cancel`) }),
  }
}

export const newRequestId = () => crypto.randomUUID()

/** Gửi một ảnh/tệp (multipart): không dùng api() vì api() ép Content-Type JSON. */
async function sendAttachment(v: { id: number; file: File; caption?: string; requestId: string }) {
  const form = new FormData()
  form.append('file', v.file)
  form.append('requestId', v.requestId)
  if (v.caption?.trim()) form.append('caption', v.caption.trim())
  const res = await fetch(`/api/care/threads/${v.id}/attachments`, { method: 'POST', body: form })
  const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null
  if (!res.ok || !body?.ok) throw new ApiError(res.status, body?.error ?? `HTTP ${res.status}`)
  return body
}

export function formatTime(iso: string | null, locale?: Locale): string {
  if (!iso) return ''
  const d = new Date(iso)
  const now = new Date()
  const tag = intlLocale(locale)
  const hm = d.toLocaleTimeString(tag, { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === now.toDateString()) return hm
  const y = new Date(now.getTime() - 86_400_000)
  if (d.toDateString() === y.toDateString()) return careI18n.t('time.yesterday', undefined, locale)
  return d.toLocaleDateString(tag, { day: '2-digit', month: '2-digit' })
}

export const MODE_LABEL = { off: 'Off', on: 'On' } as const
export const SOURCE_LABEL = { conversation: 'this conversation', 'nick-dm': 'account setting', 'nick-group': 'account setting', default: 'default' } as const

export function modeLabel(mode: CareAiMode, locale?: Locale): string {
  return careI18n.t(mode === 'on' ? 'mode.on' : 'mode.off', undefined, locale)
}

const SOURCE_KEY = {
  conversation: 'source.conversation',
  'nick-dm': 'source.nickDm',
  'nick-group': 'source.nickGroup',
  default: 'source.default',
} as const satisfies Record<keyof typeof SOURCE_LABEL, keyof typeof careI18n.messages>

export function sourceLabel(source: keyof typeof SOURCE_LABEL, locale?: Locale): string {
  return careI18n.t(SOURCE_KEY[source], undefined, locale)
}

export const useRules = () => useQuery({ queryKey: ['care', 'rules'], queryFn: () => api<CareRules>('/care/rules') })

/** Hội thoại có bot hoặc chế độ riêng (ghi đè thiết lập nick). */
export const useOverrideThreads = () =>
  useQuery({ queryKey: ['care', 'threads', 'override'], queryFn: () => api<{ threads: CareThread[] }>('/care/threads?override=1') })

export type ActivityFilter = 'all' | CareAction
export const ACTION_LABEL: Record<CareAction, string> = { sent: 'Replied', draft: 'Drafted', skip: 'Skipped', handoff: 'Handed off', error: 'Error', other: 'Other' }

const ACTION_KEY = {
  sent: 'action.sent',
  draft: 'action.draft',
  skip: 'action.skip',
  handoff: 'action.handoff',
  error: 'action.error',
  other: 'action.other',
} as const satisfies Record<CareAction, keyof typeof careI18n.messages>

export function actionLabel(action: CareAction, locale?: Locale): string {
  return careI18n.t(ACTION_KEY[action], undefined, locale)
}

export const useActivity = (action: ActivityFilter) =>
  useInfiniteQuery({
    queryKey: ['care', 'activity', action],
    queryFn: ({ pageParam }) =>
      api<{ activity: CareActivity[]; nextBefore: number | null }>(`/care/activity?limit=30&action=${action}${pageParam ? `&before=${pageParam}` : ''}`),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextBefore ?? undefined,
  })

/** Mục @All khi nhắc mọi người trong nhóm (uid '-1'). */
export const ALL_MEMBER: CareMember = { uid: '-1', name: 'All', avatar: null }

// ---------- Pancake (chỉ quản trị) ----------

export const usePancakePages = () =>
  useQuery({ queryKey: ['pancake', 'pages'], queryFn: () => api<{ pages: PancakePage[] }>('/pancake/pages'), refetchInterval: 5000, retry: false })

export function usePancakeMutations() {
  const qc = useQueryClient()
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['pancake'] })
    void qc.invalidateQueries({ queryKey: ['zalo', 'accounts'] })
    void qc.invalidateQueries({ queryKey: ['care'] })
  }
  return {
    add: useMutation({
      mutationFn: (v: { pageId: string; token: string; label?: string }) => api<{ page: PancakePage }>('/pancake/pages', { method: 'POST', body: JSON.stringify(v) }),
      onSettled: refresh,
    }),
    updateToken: useMutation({
      mutationFn: (v: { id: string; token: string }) => api(`/pancake/pages/${encodeURIComponent(v.id)}/token`, { method: 'PATCH', body: JSON.stringify({ token: v.token }) }),
      onSettled: refresh,
    }),
    sync: useMutation({ mutationFn: (id: string) => api(`/pancake/pages/${encodeURIComponent(id)}/sync`, { method: 'POST' }), onSettled: refresh }),
    remove: useMutation({ mutationFn: (id: string) => api(`/pancake/pages/${encodeURIComponent(id)}`, { method: 'DELETE' }), onSettled: refresh }),
  }
}
