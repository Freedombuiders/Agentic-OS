import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CareAgentDoc, CareAgentRun, CareAgentProfile, CareAgentProfileUpdate, CareAiMode, CareMember, CareMessage, CareReactionEmoji, CareSendBody, CareStickerItem, CareActivity, CareAction, CareAssignment, CareOverview, CareRules, CareThread, CareThreadDetail, CareThreadPatch, CareTag, CareQuickReply, CareAgent, CareRoute, PosShop, PancakePage, PancakeUserPage, PancakeUserTokenStatus, ZaloAccount, ZaloLoginSession } from '@aios/shared'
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

/** Bộ lọc hội thoại kiểu Pancake. Rỗng = không lọc. */
export interface ThreadFilter {
  channels?: string[] // zalo (nick Zalo + Zalo OA) | facebook | instagram | tiktok …
  unreplied?: boolean
  phone?: 'yes' | 'no'
  tags?: number[]
  tagMode?: 'any' | 'all'
  noTag?: boolean
  assignee?: string // user_id nhân viên Pancake, 'none' = chưa phân công
  source?: 'ad' | 'post'
  range?: 'today' | '7d' | '30d' | 'custom'
  from?: string // yyyy-mm-dd (range custom)
  to?: string
}

/** Khoảng thời gian → from/to ISO. */
function rangeOf(f: ThreadFilter): { from?: string; to?: string } {
  const start = new Date(); start.setHours(0, 0, 0, 0)
  if (f.range === 'today') return { from: start.toISOString() }
  if (f.range === '7d') return { from: new Date(start.getTime() - 6 * 86_400_000).toISOString() }
  if (f.range === '30d') return { from: new Date(start.getTime() - 29 * 86_400_000).toISOString() }
  if (f.range === 'custom') {
    return {
      from: f.from ? new Date(`${f.from}T00:00:00`).toISOString() : undefined,
      to: f.to ? new Date(`${f.to}T23:59:59.999`).toISOString() : undefined,
    }
  }
  return {}
}

export function threadFilterQuery(f: ThreadFilter): string {
  const p = new URLSearchParams()
  if (f.channels?.length) p.set('channel', f.channels.join(','))
  if (f.unreplied) p.set('unreplied', '1')
  if (f.phone) p.set('phone', f.phone)
  if (f.tags?.length) { p.set('tags', f.tags.join(',')); if (f.tagMode === 'all') p.set('tagMode', 'all') }
  if (f.noTag) p.set('notag', '1')
  if (f.assignee) p.set('assignee', f.assignee)
  if (f.source) p.set('source', f.source)
  const r = rangeOf(f)
  if (r.from) p.set('from', r.from)
  if (r.to) p.set('to', r.to)
  return p.toString()
}

/** Kênh của một nick/page, cùng cách gộp với server (care/thread-filters.ts channelOf). */
export function channelOfAccount(a: { channel?: string | null; platform?: string | null }): string {
  if (a.channel !== 'pancake' || !a.platform || a.platform === 'zalo' || a.platform === 'zalo_oa') return 'zalo'
  return a.platform
}

/** Số mục lọc đang bật (hiện trên nút Lọc). */
export function activeFilterCount(f: ThreadFilter): number {
  return [f.channels?.length, f.unreplied, f.phone, f.tags?.length, f.noTag, f.assignee, f.source, f.range].filter(Boolean).length
}

export const useThreads = (tab: Tab, q: string, unread: boolean, account: string | null = null, filter: ThreadFilter = {}) => {
  const extra = threadFilterQuery(filter)
  return useQuery({
    queryKey: ['care', 'threads', tab, q, unread, account, extra],
    queryFn: () =>
      api<{ threads: CareThread[] }>(`/care/threads?tab=${tab}&q=${encodeURIComponent(q)}${unread ? '&unread=1' : ''}${account ? `&account=${encodeURIComponent(account)}` : ''}${extra ? `&${extra}` : ''}`),
    refetchInterval: POLL,
  })
}

/** Nhân viên Pancake của page (lọc theo người phụ trách). */
export const useStaff = (account: string | null) =>
  useQuery({
    queryKey: ['care', 'staff', account],
    queryFn: () => api<{ staff: { accountId: string; id: string; name: string }[]; hasAssignments: boolean; hasAds: boolean; hasPosts: boolean }>(`/care/staff${account ? `?account=${encodeURIComponent(account)}` : ''}`),
    staleTime: 60_000,
  })

/** Thẻ hội thoại (của một nick/page, hoặc tất cả). */
export const useTags = (account: string | null) =>
  useQuery({ queryKey: ['care', 'tags', account], queryFn: () => api<{ tags: CareTag[] }>(`/care/tags${account ? `?account=${encodeURIComponent(account)}` : ''}`), staleTime: 30_000 })

/** Mẫu trả lời nhanh của một nick/page (kèm mẫu dùng chung). */
export const useQuickReplies = (account: string | null) =>
  useQuery({
    queryKey: ['care', 'quick-replies', account],
    queryFn: () => api<{ quickReplies: CareQuickReply[] }>(`/care/quick-replies${account ? `?account=${encodeURIComponent(account)}` : ''}`),
    staleTime: 60_000,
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
    setTags: useMutation({
      mutationFn: (v: { id: number; tagIds: number[] }) => api<{ thread: CareThread }>(`/care/threads/${v.id}/tags`, { method: 'PUT', body: JSON.stringify({ tagIds: v.tagIds }) }),
      onSettled: refresh,
    }),
    createTag: useMutation({
      mutationFn: (v: { accountId: string; name: string; color?: string | null }) => api<{ tag: CareTag }>('/care/tags', { method: 'POST', body: JSON.stringify(v) }),
      onSettled: refresh,
    }),
    createQuickReply: useMutation({
      mutationFn: (v: { accountId: string | null; text: string; shortcut?: string; topic?: string }) => api<{ quickReply: CareQuickReply }>('/care/quick-replies', { method: 'POST', body: JSON.stringify(v) }),
      onSettled: refresh,
    }),
    deleteQuickReply: useMutation({ mutationFn: (id: number) => api(`/care/quick-replies/${id}`, { method: 'DELETE' }), onSettled: refresh }),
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

export const MODE_LABEL = { off: 'Off', draft: 'Draft for approval', on: 'On' } as const
export const SOURCE_LABEL = { conversation: 'this conversation', 'nick-dm': 'account setting', 'nick-group': 'account setting', default: 'default' } as const

export function modeLabel(mode: CareAiMode, locale?: Locale): string {
  return careI18n.t(mode === 'on' ? 'mode.on' : mode === 'draft' ? 'mode.draft' : 'mode.off', undefined, locale)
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
    syncMeta: useMutation({ mutationFn: (id: string) => api<{ ok: boolean; page: PancakePage }>(`/pancake/pages/${encodeURIComponent(id)}/meta`, { method: 'POST' }), onSettled: refresh }),
    userPages: useMutation({ mutationFn: (token?: string) => api<{ pages: PancakeUserPage[] }>('/pancake/user/pages', { method: 'POST', body: JSON.stringify({ token: token || undefined }) }) }),
    userConnect: useMutation({
      mutationFn: (v: { token?: string; pageIds: string[]; readOnly?: boolean }) =>
        api<{ ok: boolean; added: string[]; errors: { pageId: string; error: string }[] }>('/pancake/user/connect', { method: 'POST', body: JSON.stringify({ token: v.token || undefined, pageIds: v.pageIds, readOnly: v.readOnly }) }),
      onSettled: refresh,
    }),
  }
}

export const usePancakeUserStatus = () =>
  useQuery({ queryKey: ['pancake', 'user-status'], queryFn: () => api<{ envToken: boolean } & PancakeUserTokenStatus>('/pancake/user/status'), retry: false, staleTime: 60_000 })

export function usePancakeUserToken() {
  const qc = useQueryClient()
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['pancake'] }); void qc.invalidateQueries({ queryKey: ['care-agents', 'pos'] }) }
  return {
    save: useMutation({ mutationFn: (token: string) => api<PancakeUserTokenStatus>('/pancake/user/token', { method: 'PUT', body: JSON.stringify({ token }) }), onSettled: refresh }),
    clear: useMutation({ mutationFn: () => api<PancakeUserTokenStatus>('/pancake/user/token', { method: 'DELETE' }), onSettled: refresh }),
  }
}

// ---------- Agent chăm sóc, định tuyến theo page, Pancake POS (/api/care-agents) ----------
export interface CareAgentInfo { restBase: string; mcpUrl: string; publicUrl: boolean; envAgent: { hasWebhook: boolean } | null; runner: { url: string; up: boolean; models: string[] } }
export const useCareAgentInfo = () => useQuery({ queryKey: ['care-agents', 'info'], queryFn: () => api<CareAgentInfo>('/care-agents/info'), staleTime: 30_000, refetchInterval: 60_000 })
export const useCareAgents = () => useQuery({ queryKey: ['care-agents', 'list'], queryFn: async () => (await api<{ agents: CareAgent[] }>('/care-agents/agents')).agents.filter(a => a.builtin) })
export const useCareRoutes = () => useQuery({ queryKey: ['care-agents', 'routes'], queryFn: () => api<{ routes: Record<string, CareRoute>; direct: Record<string, { mode: CareAiMode; botName: string | null }> }>('/care-agents/routes') })
export const usePosShops = () => useQuery({ queryKey: ['care-agents', 'pos', 'shops'], queryFn: async () => (await api<{ shops: PosShop[] }>('/care-agents/pos/shops')).shops })
export const usePosAvailable = (enabled: boolean) =>
  useQuery({ queryKey: ['care-agents', 'pos', 'available'], queryFn: async () => (await api<{ shops: { id: string; name: string; added: boolean }[] }>('/care-agents/pos/available')).shops, enabled, retry: false })

/** Hồ sơ agent ngoài (lời dặn, nhóm chặn) và mục kiến thức. */
export function useAgentProfile(agentId: string | null) {
  return useQuery({
    queryKey: ['care-agents', 'profile', agentId],
    queryFn: () => api<{ profile: CareAgentProfile; docs: CareAgentDoc[] }>(`/care-agents/agents/${agentId}/profile`),
    enabled: !!agentId,
  })
}
/** Lịch sử chạy AI của agent (mới nhất trước). */
export function useAgentRuns(agentId: string | null, f: { action?: string; kind?: string }) {
  return useInfiniteQuery({
    queryKey: ['care-agents', 'runs', agentId, f],
    queryFn: ({ pageParam }) => {
      const q = new URLSearchParams({ limit: '40' })
      if (pageParam) q.set('before', String(pageParam))
      if (f.action) q.set('action', f.action)
      if (f.kind) q.set('kind', f.kind)
      return api<{ runs: CareAgentRun[] }>(`/care-agents/agents/${agentId}/runs?${q}`)
    },
    initialPageParam: 0,
    getNextPageParam: (last) => (last.runs.length === 40 ? last.runs.at(-1)!.id : undefined),
    enabled: !!agentId,
    refetchInterval: 15_000,
  })
}
export function useAgentRun(agentId: string, runId: number | null) {
  return useQuery({
    queryKey: ['care-agents', 'run', agentId, runId],
    queryFn: () => api<{ run: CareAgentRun }>(`/care-agents/agents/${agentId}/runs/${runId}`),
    enabled: runId !== null,
  })
}

export function useAgentProfileMutations(agentId: string) {
  const qc = useQueryClient()
  const refresh = () => void qc.invalidateQueries({ queryKey: ['care-agents', 'profile', agentId] })
  const base = `/care-agents/agents/${agentId}`
  return {
    save: useMutation({ mutationFn: (v: CareAgentProfileUpdate) => api<{ profile: CareAgentProfile }>(`${base}/profile`, { method: 'PUT', body: JSON.stringify(v) }), onSettled: refresh }),
    reset: useMutation({ mutationFn: () => api(`${base}/profile`, { method: 'DELETE' }), onSettled: refresh }),
    importDefaults: useMutation({ mutationFn: () => api<{ docs: number }>(`${base}/profile/import`, { method: 'POST' }), onSettled: refresh }),
    addDoc: useMutation({ mutationFn: (v: { title: string; body: string }) => api<{ doc: CareAgentDoc }>(`${base}/docs`, { method: 'POST', body: JSON.stringify(v) }), onSettled: refresh }),
    saveDoc: useMutation({ mutationFn: (v: { id: number; title?: string; body?: string }) => api<{ doc: CareAgentDoc }>(`${base}/docs/${v.id}`, { method: 'PATCH', body: JSON.stringify({ title: v.title, body: v.body }) }), onSettled: refresh }),
    removeDoc: useMutation({ mutationFn: (id: number) => api(`${base}/docs/${id}`, { method: 'DELETE' }), onSettled: refresh }),
  }
}

export function useCareAgentMutations() {
  const qc = useQueryClient()
  const refresh = () => void qc.invalidateQueries({ queryKey: ['care-agents'] })
  return {
    create: useMutation({ mutationFn: (v: { name: string; instructions: string }) => api<{ agent: CareAgent; key: string }>('/care-agents/agents', { method: 'POST', body: JSON.stringify(v) }), onSettled: refresh }),
    update: useMutation({ mutationFn: (v: { id: string; patch: { name?: string; webhookUrl?: string | null; enabled?: boolean; emailConnectionId?: string | null } }) => api<{ agent: CareAgent }>(`/care-agents/agents/${v.id}`, { method: 'PATCH', body: JSON.stringify(v.patch) }), onSettled: refresh }),
    rotate: useMutation({ mutationFn: (id: string) => api<{ agent: CareAgent; key: string }>(`/care-agents/agents/${id}/rotate`, { method: 'POST' }), onSettled: refresh }),
    remove: useMutation({ mutationFn: (id: string) => api(`/care-agents/agents/${id}`, { method: 'DELETE' }), onSettled: refresh }),
    saveAgentPos: useMutation({
      mutationFn: ({ agentId, grants }: { agentId: string; grants: (Pick<CareRoute, 'posShopId' | 'posAccess'> & { accountId: string })[] }) =>
        api(`/care-agents/agents/${encodeURIComponent(agentId)}/pos`, { method: 'PUT', body: JSON.stringify(grants) }),
      onSettled: refresh,
    }),
    saveRoute: useMutation({ mutationFn: (v: { accountId: string; route: CareRoute; assignment: CareAssignment }) => api<{ route: CareRoute }>(`/care-agents/routes/${encodeURIComponent(v.accountId)}`, { method: 'PUT', body: JSON.stringify({ ...v.route, assignment: v.assignment }) }), onSettled: () => { refresh(); void qc.invalidateQueries({ queryKey: ['care'] }) } }),
    addShop: useMutation({ mutationFn: (v: { shopId: string; apiKey?: string }) => api<{ shop: PosShop }>('/care-agents/pos/shops', { method: 'POST', body: JSON.stringify(v) }), onSettled: refresh }),
    removeShop: useMutation({ mutationFn: (id: string) => api(`/care-agents/pos/shops/${id}`, { method: 'DELETE' }), onSettled: refresh }),
  }
}
