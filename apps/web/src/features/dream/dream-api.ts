import { useEffect, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { AgentTask, DreamCloneBot, DreamContentKind, DreamChannel, DreamSchedule, DreamVideo, DreamVideosQuery, ScanRun } from '@aios/shared'
import { api } from '@/lib/api'
import { intlLocale, type Locale } from '@/lib/i18n'
import { dreamI18n } from '@/i18n/dream'
import type {
  BulkAddResult, DreamAnalysis, DreamChannelFull, DreamClonePick, DreamClonePicksAction, DreamClonePicksQuery, DreamClonePicksResult,
  DreamClonePickStatus, DreamCloneRule, DreamCloneRuleInput, DreamHook, DreamIdea, DreamIdeaStatus, DreamPersona, DreamRule, DreamRuleInput,
  DreamSavedFilter, DreamScript, DreamScriptStep, DreamVideoFilter, DreamVideoFull,
} from '@aios/shared'

export const dreamApi = {
  channels: () => api<{ channels: DreamChannel[] }>('/dream/channels').then((r) => r.channels),
  videos: (p: DreamVideosQuery = {}) => {
    const q = new URLSearchParams()
    if (p.outliersOnly) q.set('outliersOnly', '1')
    if (p.platform) q.set('platform', p.platform)
    if (p.channel) q.set('channel', p.channel)
    if (p.format) q.set('format', p.format)
    if (p.minRatio !== undefined) q.set('minRatio', String(p.minRatio))
    if (p.minViews !== undefined) q.set('minViews', String(p.minViews))
    if (p.days !== undefined && p.days > 0) q.set('days', String(p.days))
    if (p.q?.trim()) q.set('q', p.q.trim())
    if (p.sort && p.sort !== 'ratio') q.set('sort', p.sort)
    if (p.limit !== undefined) q.set('limit', String(p.limit))
    const qs = q.toString()
    return api<{ videos: DreamVideo[] }>(`/dream/videos${qs ? `?${qs}` : ''}`).then((r) => r.videos)
  },
  addChannel: (input: string, platform?: string) =>
    api<{ channel: DreamChannel }>('/dream/channels', { method: 'POST', body: JSON.stringify({ input, platform }) }),
  deleteChannel: (id: string) => api<{ ok: true }>(`/dream/channels/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  setEnabled: (id: string, enabled: boolean) =>
    api<{ channel: DreamChannel }>(`/dream/channels/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ enabled }) }),
  schedule: () => api<{ schedule: DreamSchedule }>('/dream/schedule').then((r) => r.schedule),
  saveSchedule: (s: DreamSchedule) => api<{ schedule: DreamSchedule }>('/dream/schedule', { method: 'PUT', body: JSON.stringify(s) }),
  /** channelIds: chỉ quét các kênh này (vd kênh vừa thêm: lấy 3 tháng gần nhất). */
  scanNow: (channelIds?: string[]) =>
    api<{ runId: number; alreadyRunning: boolean }>('/dream/scan', { method: 'POST', body: JSON.stringify(channelIds?.length ? { channelIds } : {}) }),
  latestRun: () => api<{ run: ScanRun | null }>('/dream/scan/latest').then((r) => r.run),
}

/** Lượt quét mới nhất; hỏi lại mỗi 2 giây khi đang chạy, xong thì làm mới kênh và video. */
export function useLatestRun() {
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: ['dream', 'run'],
    queryFn: dreamApi.latestRun,
    refetchInterval: (query) => (query.state.data?.status === 'running' ? 2000 : false),
  })
  const was = useRef<string | undefined>(undefined)
  const status = q.data?.status
  useEffect(() => {
    if (was.current === 'running' && status && status !== 'running') {
      void qc.invalidateQueries({ queryKey: ['dream', 'channels'] })
      void qc.invalidateQueries({ queryKey: ['dream', 'videos'] })
    }
    was.current = status
  }, [status, qc])
  return q
}

const fmt1 = (locale?: Locale) => new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 1 })
export const fmtViews = (n: number | null, locale?: Locale) => {
  if (n === null) return '—'
  if (n >= 1_000_000) return `${fmt1(locale).format(n / 1_000_000)}M`
  if (n >= 1_000) return `${fmt1(locale).format(n / 1_000)}K`
  return String(n)
}
export const fmtRatio = (r: number, locale?: Locale) => `x${fmt1(locale).format(Math.round(r * 10) / 10)}`
export const fmtDay = (iso: string | null, locale?: Locale) => (iso ? new Date(iso).toLocaleDateString(intlLocale(locale)) : '—')
export const fmtTime = (iso: string | null, locale?: Locale) => (iso ? new Date(iso).toLocaleString(intlLocale(locale), { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : dreamI18n.t('common.notScanned', undefined, locale))
export const PLATFORM_LABEL: Record<string, string> = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', facebook: 'Facebook', douyin: 'Douyin', linkedin: 'LinkedIn' }

// ===================== Dream 100 mở rộng =====================
// Hợp đồng API giữa web và server (apps/server/src/dream/*-routes.ts). Mọi route nằm dưới /api/dream.

const j = (body: unknown) => JSON.stringify(body)
const enc = encodeURIComponent

export const studioApi = {
  getCloneBot: () => api<{ cloneBot: DreamCloneBot }>('/dream/clone-bot').then((r) => r.cloneBot),
  /** Bot clone theo loại nội dung: video → bot làm video, post → bot viết bài. */
  getCloneBotFor: (kind: DreamContentKind) => api<{ cloneBot: DreamCloneBot }>(`/dream/clone-bot?kind=${kind}`).then((r) => r.cloneBot),
  saveCloneBot: (botId: string | null, kind: DreamContentKind = 'video') =>
    api<{ cloneBot: DreamCloneBot }>(`/dream/clone-bot?kind=${kind}`, { method: 'PUT', body: j({ botId }) }).then((r) => r.cloneBot),
  cloneVideo: (videoId: string, note: string) => api<{ task: AgentTask }>(`/dream/videos/${enc(videoId)}/clone`, { method: 'POST', body: j({ note }) }).then((r) => r.task),
  cloneTasks: () => api<{ tasks: AgentTask[] }>('/dream/clone-tasks').then((r) => r.tasks),
  // ---- kênh ----
  channels: () => api<{ channels: DreamChannelFull[] }>('/dream/channels').then((r) => r.channels),
  bulkAddChannels: (text: string, opts: { platform?: string; group?: string; nicheId?: string } = {}) =>
    api<BulkAddResult>('/dream/channels/bulk', { method: 'POST', body: j({ text, ...opts }) }),
  patchChannel: (id: string, patch: { enabled?: boolean; group?: string | null; nicheId?: string | null }) =>
    api<{ channel: DreamChannelFull }>(`/dream/channels/${enc(id)}`, { method: 'PATCH', body: j(patch) }).then((r) => r.channel),
  groups: () => api<{ groups: string[] }>('/dream/channels/groups').then((r) => r.groups),

  // ---- video ----
  searchVideos: (f: DreamVideoFilter) => api<{ videos: DreamVideoFull[] }>('/dream/videos/search', { method: 'POST', body: j(f) }).then((r) => r.videos),
  video: (id: string) => api<{ video: DreamVideoFull }>(`/dream/videos/${enc(id)}`).then((r) => r.video),
  addVideo: (url: string, analyze = true) => api<{ video: DreamVideoFull }>('/dream/videos', { method: 'POST', body: j({ url, analyze }) }).then((r) => r.video),
  /** Link tải CSV (mở bằng <a href download>). */
  exportCsvUrl: (f: DreamVideoFilter) => `/api/dream/videos/export.csv?filter=${enc(JSON.stringify(f))}`,

  // ---- bộ lọc đã lưu ----
  filters: () => api<{ filters: DreamSavedFilter[] }>('/dream/filters').then((r) => r.filters),
  saveFilter: (name: string, filter: DreamVideoFilter) => api<{ filter: DreamSavedFilter }>('/dream/filters', { method: 'POST', body: j({ name, filter }) }).then((r) => r.filter),
  deleteFilter: (id: number) => api<{ ok: true }>(`/dream/filters/${id}`, { method: 'DELETE' }),

  // ---- phân tích sâu ----
  analyze: (videoId: string, force = false) =>
    api<{ analysis: DreamAnalysis }>(`/dream/videos/${enc(videoId)}/analyze${force ? '?force=1' : ''}`, { method: 'POST' }).then((r) => r.analysis),
  analysis: (videoId: string) => api<{ analysis: DreamAnalysis | null }>(`/dream/analyses/${enc(videoId)}`).then((r) => r.analysis),
  /** Hàng đợi: các lượt queued + running. */
  analysisQueue: () => api<{ analyses: DreamAnalysis[] }>('/dream/analyses?status=queued,running').then((r) => r.analyses),
  removeAnalysis: (videoId: string) => api<{ ok: true }>(`/dream/analyses/${enc(videoId)}`, { method: 'DELETE' }),
  exportForLlm: (videoId: string) => api<{ markdown: string }>(`/dream/videos/${enc(videoId)}/export-llm`).then((r) => r.markdown),

  // ---- kho hook ----
  hooks: (q = '') => api<{ hooks: DreamHook[] }>(`/dream/hooks${q.trim() ? `?q=${enc(q.trim())}` : ''}`).then((r) => r.hooks),
  saveHook: (h: { videoId?: string; category: string; formula: string; example?: string }) =>
    api<{ hook: DreamHook }>('/dream/hooks', { method: 'POST', body: j(h) }).then((r) => r.hook),
  /** Lưu hook của video đã phân tích (server tự lấy loại/công thức/câu gốc). */
  saveHookFromVideo: (videoId: string) => api<{ hook: DreamHook }>('/dream/hooks/from-video', { method: 'POST', body: j({ videoId }) }).then((r) => r.hook),
  deleteHook: (id: number) => api<{ ok: true }>(`/dream/hooks/${id}`, { method: 'DELETE' }),

  // ---- ý tưởng ----
  ideas: (status: DreamIdeaStatus, sort: 'ratio' | 'views' | 'newest' = 'ratio') =>
    api<{ ideas: DreamIdea[]; counts: Record<DreamIdeaStatus, number> }>(`/dream/ideas?status=${status}&sort=${sort}`),
  createIdea: (b: { videoId?: string; title?: string; summary?: string }) => api<{ idea: DreamIdea }>('/dream/ideas', { method: 'POST', body: j(b) }).then((r) => r.idea),
  patchIdea: (id: number, p: { status?: DreamIdeaStatus; notes?: string; title?: string }) =>
    api<{ idea: DreamIdea }>(`/dream/ideas/${id}`, { method: 'PATCH', body: j(p) }).then((r) => r.idea),
  deleteIdea: (id: number) => api<{ ok: true }>(`/dream/ideas/${id}`, { method: 'DELETE' }),
  discardInbox: () => api<{ discarded: number }>('/dream/ideas/discard-inbox', { method: 'POST' }),
  regenerateAngles: (id: number) => api<{ idea: DreamIdea }>(`/dream/ideas/${id}/angles`, { method: 'POST' }).then((r) => r.idea),

  // ---- quy tắc tự động ----
  rules: () => api<{ rules: DreamRule[] }>('/dream/rules').then((r) => r.rules),
  createRule: (r: DreamRuleInput) => api<{ rule: DreamRule }>('/dream/rules', { method: 'POST', body: j(r) }).then((x) => x.rule),
  updateRule: (id: number, r: DreamRuleInput) => api<{ rule: DreamRule }>(`/dream/rules/${id}`, { method: 'PUT', body: j(r) }).then((x) => x.rule),
  deleteRule: (id: number) => api<{ ok: true }>(`/dream/rules/${id}`, { method: 'DELETE' }),
  runRules: () => api<{ queued: number }>('/dream/rules/run', { method: 'POST' }),

  // ---- đề xuất clone ----
  cloneRules: () => api<{ rules: DreamCloneRule[] }>('/dream/clone-rules').then((r) => r.rules),
  createCloneRule: (r: DreamCloneRuleInput) => api<{ rule: DreamCloneRule; added: number }>('/dream/clone-rules', { method: 'POST', body: j(r) }),
  updateCloneRule: (id: number, r: DreamCloneRuleInput) => api<{ rule: DreamCloneRule; added: number }>(`/dream/clone-rules/${id}`, { method: 'PUT', body: j(r) }),
  deleteCloneRule: (id: number) => api<{ ok: true }>(`/dream/clone-rules/${id}`, { method: 'DELETE' }),
  previewCloneRule: (r: Partial<DreamCloneRuleInput>) => api<{ count: number; videos: DreamVideoFull[] }>('/dream/clone-rules/preview', { method: 'POST', body: j(r) }),
  runCloneRules: () => api<{ added: number }>('/dream/clone-rules/run', { method: 'POST' }),
  clonePicks: (q: DreamClonePicksQuery) =>
    api<{ picks: DreamClonePick[]; counts: Record<DreamClonePickStatus, number> }>('/dream/clone-picks/search', { method: 'POST', body: j(q) }),
  clonePicksAction: (a: DreamClonePicksAction) => api<DreamClonePicksResult>('/dream/clone-picks/action', { method: 'POST', body: j(a) }),

  // ---- kịch bản ----
  scripts: () => api<{ scripts: DreamScript[] }>('/dream/scripts').then((r) => r.scripts),
  script: (id: number) => api<{ script: DreamScript }>(`/dream/scripts/${id}`).then((r) => r.script),
  createScript: (b: { ideaId?: number; title?: string; body?: string }) => api<{ script: DreamScript }>('/dream/scripts', { method: 'POST', body: j(b) }).then((r) => r.script),
  patchScript: (id: number, p: { title?: string; step?: DreamScriptStep; topic?: string; research?: string; chosenHook?: string; body?: string }) =>
    api<{ script: DreamScript }>(`/dream/scripts/${id}`, { method: 'PATCH', body: j(p) }).then((r) => r.script),
  deleteScript: (id: number) => api<{ ok: true }>(`/dream/scripts/${id}`, { method: 'DELETE' }),
  /** GenBot soạn ghi chú tư liệu từ ý tưởng + lời thoại video nguồn. */
  draftResearch: (id: number) => api<{ script: DreamScript }>(`/dream/scripts/${id}/research`, { method: 'POST' }).then((r) => r.script),
  generateHooks: (id: number, b: { hookIds?: number[]; count?: number } = {}) =>
    api<{ script: DreamScript }>(`/dream/scripts/${id}/hooks`, { method: 'POST', body: j(b) }).then((r) => r.script),
  writeScript: (id: number, b: { instruction?: string; rewrite?: boolean } = {}) =>
    api<{ script: DreamScript }>(`/dream/scripts/${id}/write`, { method: 'POST', body: j(b) }).then((r) => r.script),

  // ---- bot AI cho Dream (id hàng bảng bots; null = dùng bot vai trò Nội dung) ----
  bot: () => api<{ botId: string | null }>('/dream/bot').then((r) => r.botId),
  saveBot: (botId: string | null) => api<{ botId: string | null }>('/dream/bot', { method: 'PUT', body: j({ botId }) }).then((r) => r.botId),

  // ---- giọng của tôi ----
  persona: () => api<{ persona: DreamPersona }>('/dream/persona').then((r) => r.persona),
  savePersona: (p: DreamPersona) => api<{ persona: DreamPersona }>('/dream/persona', { method: 'PUT', body: j(p) }).then((r) => r.persona),
}

export const fmtPct = (n: number | null, locale?: Locale) => (n === null ? '—' : `${fmt1(locale).format(Math.round(n * 10) / 10)}%`)
