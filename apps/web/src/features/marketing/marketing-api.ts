import { useEffect, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  AgentTask, MktAdAccount, MktAdAccountFull, MktAdOp, MktAdOpCreate, MktPatchAdAgent, MktAdEntity, MktAdRecommendation, MktAdsOverview, MktChannel, MktConnection, MktPatchAdAccount,
  MktPatchChannel, MktPost, MktPostAnalysis, MktSaveConnection, MktSocialOverview, MktSyncPart, MktSyncStatus,
} from '@aios/shared'
import { api, ApiError } from '@/lib/api'
import { intlLocale, type Locale } from '@/lib/i18n'
import { marketingI18n } from '@/i18n/marketing'

const enc = encodeURIComponent
const json = (b: unknown) => JSON.stringify(b)
const qs = (p: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== '') q.set(k, String(v))
  const s = q.toString()
  return s ? `?${s}` : ''
}

export interface PostsFilter { channelId?: string; platform?: string; status?: string; from?: string; to?: string; q?: string; limit?: number }

export interface InsightsStatus {
  running: boolean; lastRunAt: string | null; lastOkAt: string | null; lastError: string | null
  pages: { channelId: string; name: string; connected: boolean }[]; measured: number; thumbs: number
}
export interface PostSnapshot { capturedAt: string; ageHours: number | null; views: number | null; reach: number | null; reactions: number | null; comments: number | null; shares: number | null }
export interface AnalysisStatus {
  running: boolean; lastRunAt: string | null; lastError: string | null; analyzed: number; pending: number
  upcoming: { total: number; dat: number; canSua: number; chuaKiem: number }
}
export type AnalysisScope = 'upcoming' | 'recent' | 'all'
/** Endpoint chưa có (404) thì coi như chưa hỗ trợ: trả null thay vì lỗi. */
const soft = <T,>(p: Promise<T>): Promise<T | null> => p.catch((e) => { if (e instanceof ApiError && (e.status === 404 || e.status === 501)) return null; throw e })
const post = (path: string, body?: unknown) => api<unknown>(path, { method: 'POST', body: body === undefined ? undefined : json(body) })

export const mktApi = {
  insightsStatus: () => soft(api<InsightsStatus>('/marketing/insights/status')),
  insightsSync: () => soft(post('/marketing/insights/sync')),
  postHistory: (id: string) => soft(api<PostSnapshot[]>(`/marketing/insights/posts/${enc(id)}/history`)),
  analysisStatus: () => soft(api<AnalysisStatus>('/marketing/analysis/status')),
  runAnalysis: (scope: AnalysisScope) => post('/marketing/analysis/run', { scope }),
  reanalyze: (id: string) => api<MktPostAnalysis>(`/marketing/analysis/posts/${enc(id)}/reanalyze`, { method: 'POST' }),
  connection: () => api<{ connection: MktConnection }>('/marketing/connection').then((r) => r.connection),
  saveConnection: (b: MktSaveConnection) =>
    api<{ connection: MktConnection }>('/marketing/connection', { method: 'PUT', body: json(b) }).then((r) => r.connection),
  deleteConnection: () => api<{ connection: MktConnection }>('/marketing/connection', { method: 'DELETE' }),
  sync: () => api<{ status: MktSyncStatus }>('/marketing/sync').then((r) => r.status),
  startSync: (parts?: MktSyncPart[]) =>
    api<{ status: MktSyncStatus }>('/marketing/sync', { method: 'POST', body: json(parts ? { parts } : {}) }).then((r) => r.status),
  channels: () => api<{ channels: MktChannel[] }>('/marketing/channels').then((r) => r.channels),
  patchChannel: (id: string, b: MktPatchChannel) =>
    api<{ channel: MktChannel }>(`/marketing/channels/${enc(id)}`, { method: 'PATCH', body: json(b) }).then((r) => r.channel),
  socialOverview: (days: number, channelId?: string, platform?: string) =>
    api<{ overview: MktSocialOverview }>(`/marketing/social/overview${qs({ days, channelId, platform })}`).then((r) => r.overview),
  posts: (f: PostsFilter) => api<{ posts: MktPost[] }>(`/marketing/posts${qs({ ...f })}`).then((r) => r.posts),
  adAccounts: () => api<{ accounts: MktAdAccountFull[]; sources: { rocket: boolean; composio: boolean } }>('/marketing/ads/accounts'),
  patchAdAgent: (id: string, b: MktPatchAdAgent) =>
    api<{ account: MktAdAccountFull }>(`/marketing/ads/accounts/${enc(id)}/agent`, { method: 'PATCH', body: json(b) }).then((r) => r.account),
  adActions: (accountId: string | undefined, status?: string) =>
    api<{ actions: MktAdOp[] }>(`/marketing/ads/actions${qs({ accountId, status })}`).then((r) => r.actions),
  createAdOp: (accountId: string, b: MktAdOpCreate) =>
    api<{ action: MktAdOp }>(`/marketing/ads/actions${qs({ accountId })}`, { method: 'POST', body: json(b) }).then((r) => r.action),
  decideAdOp: (id: number, decision: 'approve' | 'reject') =>
    api<{ action: MktAdOp }>(`/marketing/ads/actions/${id}/decision`, { method: 'POST', body: json({ decision }) }).then((r) => r.action),
  reviewAds: (accountId: string, note?: string) =>
    api<{ task: AgentTask }>(`/marketing/ads/agent/review${qs({ accountId })}`, { method: 'POST', body: json({ note }) }).then((r) => r.task),
  patchAdAccount: (id: string, b: MktPatchAdAccount) =>
    api<{ account: MktAdAccount }>(`/marketing/ads/accounts/${enc(id)}`, { method: 'PATCH', body: json(b) }).then((r) => r.account),
  adsOverview: (accountId: string, days: number) =>
    api<{ overview: MktAdsOverview }>(`/marketing/ads/overview${qs({ accountId, days })}`).then((r) => r.overview),
  adsets: (accountId: string, days: number, campaignId: string) =>
    api<{ adsets: MktAdEntity[] }>(`/marketing/ads/adsets${qs({ accountId, days, campaignId })}`).then((r) => r.adsets),
  recommendations: (accountId: string) =>
    api<{ recommendations: MktAdRecommendation[] }>(`/marketing/ads/recommendations${qs({ accountId })}`).then((r) => r.recommendations),
  actRecommendation: (id: number, action: 'done' | 'snooze' | 'reopen') =>
    api<{ recommendation: MktAdRecommendation }>(`/marketing/ads/recommendations/${id}`, { method: 'POST', body: json({ action }) }).then((r) => r.recommendation),
}

export const useConnection = () => useQuery({ queryKey: ['mkt', 'connection'], queryFn: mktApi.connection })
export const useChannels = () => useQuery({ queryKey: ['mkt', 'channels'], queryFn: mktApi.channels })
export const useSocialOverview = (days: number, channelId?: string, platform?: string) =>
  useQuery({ queryKey: ['mkt', 'social', days, channelId ?? '', platform ?? ''], queryFn: () => mktApi.socialOverview(days, channelId, platform) })
export const usePosts = (f: PostsFilter) => useQuery({ queryKey: ['mkt', 'posts', f], queryFn: () => mktApi.posts(f) })
export const useInsightsStatus = () =>
  useQuery({ queryKey: ['mkt-insights'], queryFn: mktApi.insightsStatus, retry: false, refetchInterval: (q) => (q.state.data?.running ? 3000 : false) })
export const usePostHistory = (id: string | undefined) =>
  useQuery({ queryKey: ['mkt', 'history', id], queryFn: () => mktApi.postHistory(id!), enabled: !!id, retry: false })
export const useAnalysisStatus = () =>
  useQuery({ queryKey: ['mkt', 'analysis-status'], queryFn: mktApi.analysisStatus, retry: false, refetchInterval: (q) => (q.state.data?.running ? 3000 : false) })
export function useRunAnalysis() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (scope: AnalysisScope) => mktApi.runAnalysis(scope),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['mkt'] }),
  })
}
export function useReanalyze() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => mktApi.reanalyze(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['mkt'] }),
  })
}
export const useAdActions = (accountId: string | undefined, status?: string) =>
  useQuery({ queryKey: ['mkt', 'ad-actions', accountId ?? '', status ?? ''], queryFn: () => mktApi.adActions(accountId, status), refetchInterval: 15_000 })
export const useAdAccounts = () => useQuery({ queryKey: ['mkt', 'ad-accounts'], queryFn: mktApi.adAccounts })
export const useAdsOverview = (accountId: string | undefined, days: number) =>
  useQuery({ queryKey: ['mkt', 'ads', accountId, days], queryFn: () => mktApi.adsOverview(accountId!, days), enabled: !!accountId })
export const useRecommendations = (accountId: string | undefined) =>
  useQuery({ queryKey: ['mkt', 'recs', accountId], queryFn: () => mktApi.recommendations(accountId!), enabled: !!accountId })

/** Đồng bộ: hỏi trạng thái mỗi 2 giây khi đang chạy; xong thì làm mới mọi dữ liệu marketing. */
export function useMktSync() {
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: ['mkt-sync'],
    queryFn: mktApi.sync,
    refetchInterval: (query) => (query.state.data?.running ? 2000 : false),
  })
  const was = useRef(false)
  const running = q.data?.running ?? false
  useEffect(() => {
    if (was.current && !running) void qc.invalidateQueries({ queryKey: ['mkt'] })
    was.current = running
  }, [running, qc])
  const start = useMutation({
    mutationFn: async (parts?: MktSyncPart[]) => {
      const s = await mktApi.startSync(parts)
      void mktApi.insightsSync().then(() => qc.invalidateQueries({ queryKey: ['mkt-insights'] })).catch(() => undefined)
      return s
    },
    onSuccess: (s) => qc.setQueryData(['mkt-sync'], s),
  })
  const ins = useInsightsStatus()
  const insRunning = ins.data?.running ?? false
  const wasIns = useRef(false)
  useEffect(() => {
    if (wasIns.current && !insRunning) void qc.invalidateQueries({ queryKey: ['mkt'] })
    wasIns.current = insRunning
  }, [insRunning, qc])
  const lastOk = q.data?.parts.map((p) => p.lastOkAt).filter((x): x is string => !!x).sort().at(-1) ?? null
  return { status: q.data, insights: ins.data ?? null, running: running || insRunning || start.isPending, start: start.mutate, lastOk, error: start.error }
}

// ---- định dạng ----
const NF_CACHE = {
  'en-US': {
    d1: new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }),
    d0: new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }),
  },
  'vi-VN': {
    d1: new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }),
    d0: new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }),
  },
} as const
const getNf = (locale?: Locale) => NF_CACHE[intlLocale(locale) === 'vi-VN' ? 'vi-VN' : 'en-US']

export const fmtNum = (n: number | null | undefined, locale?: Locale) => {
  if (n === null || n === undefined) return '—'
  const { d1, d0 } = getNf(locale)
  if (n >= 1_000_000) return `${d1.format(n / 1_000_000)}M`
  if (n >= 10_000) return `${d1.format(n / 1_000)}K`
  return d0.format(n)
}
/** 1234 -> 1,2K; 1 500 000 -> 1,5M (gọn cho ảnh bìa). */
export const fmtCompact = (n: number | null | undefined, locale?: Locale) => {
  if (n === null || n === undefined) return '—'
  const { d1, d0 } = getNf(locale)
  if (n >= 1_000_000) return `${d1.format(Math.round(n / 100_000) / 10)}M`
  if (n >= 1000) return `${d1.format(Math.round(n / 100) / 10)}K`
  return d0.format(n)
}
export const fmtDuration = (s: number | null | undefined) => {
  if (!s || s <= 0) return null
  const t = Math.round(s)
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}
export const fmtInt = (n: number | null | undefined, locale?: Locale) => (n === null || n === undefined ? '—' : getNf(locale).d0.format(n))
export const fmtMoney = (n: number | null | undefined, currency: string, locale?: Locale) => {
  if (n === null || n === undefined) return '—'
  try {
    const zero = ['VND', 'JPY', 'KRW'].includes(currency)
    const loc = currency === 'USD' ? 'en-US' : intlLocale(locale)
    return new Intl.NumberFormat(loc, { style: 'currency', currency, maximumFractionDigits: zero ? 0 : 2 }).format(n)
  } catch {
    return `${getNf(locale).d0.format(n)} ${currency}`
  }
}
export const fmtPct = (n: number | null | undefined, locale?: Locale) => (n === null || n === undefined ? '—' : `${getNf(locale).d1.format(n)}%`)
export const fmtClock = (iso: string | null, locale?: Locale) =>
  iso ? new Date(iso).toLocaleTimeString(intlLocale(locale), { hour: '2-digit', minute: '2-digit' }) : '—'
export const fmtDateTime = (iso: string | null, locale?: Locale) =>
  iso ? new Date(iso).toLocaleString(intlLocale(locale), { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'
export function fmtAgo(iso: string | null, locale?: Locale): string {
  if (!iso) return marketingI18n.t('time.never', undefined, locale)
  const d = Date.now() - new Date(iso).getTime()
  const m = Math.floor(d / 60000)
  if (m < 1) return marketingI18n.t('time.justNow', undefined, locale)
  if (m < 60) return marketingI18n.t('time.minutesAgo', { n: m }, locale)
  const h = Math.floor(m / 60)
  if (h < 24) return marketingI18n.t('time.hoursAgo', { n: h }, locale)
  return marketingI18n.t('time.daysAgo', { n: Math.floor(h / 24) }, locale)
}
export const PLATFORM_NAME: Record<string, string> = {
  facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok', zalo: 'Zalo', other: 'Other',
}
export const platformName = (platform: string, locale?: Locale) =>
  platform === 'other' ? marketingI18n.t('common.other', undefined, locale) : PLATFORM_NAME[platform] ?? platform

export const POST_STATUS_LABEL: Record<string, string> = {
  draft: 'Draft', scheduled: 'Scheduled', publishing: 'Publishing', published: 'Published', partial: 'Partly published',
  failed: 'Failed', cancelled: 'Cancelled', missed: 'Missed',
}
const POST_STATUS_KEYS = new Set(Object.keys(POST_STATUS_LABEL))
export const postStatusLabel = (status: string, locale?: Locale) =>
  POST_STATUS_KEYS.has(status)
    ? marketingI18n.t(`postStatus.${status}` as `postStatus.draft`, undefined, locale)
    : status

export const ROCKET_URL = 'https://aios.rocketai.dev'
