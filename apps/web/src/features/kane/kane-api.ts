import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type {
  AgentTask, KaneBoard, KaneDispatch, KaneFormat, KaneFormatDetail, KaneFormatInput, KaneGsbInput, KaneGsbRow, KaneHypothesis,
  KaneIdea, KaneIdeaCreate, KaneJob, KanePublicationInput, KaneSettings, KaneTier, KaneStage, KanePlatform,
} from '@aios/shared'
import { api } from '@/lib/api'
import { intlLocale, type Locale } from '@/lib/i18n'
import { kaneI18n } from '@/i18n/kane'

const j = (b: unknown) => JSON.stringify(b)
const enc = encodeURIComponent
export const errMsg = (e: unknown, locale?: Locale) => (e instanceof Error ? e.message : kaneI18n.t('common.error', undefined, locale))

export const kaneApi = {
  formats: () => api<KaneFormat[]>('/kane/formats'),
  createFormat: (b: KaneFormatInput) => api<KaneFormat>('/kane/formats', { method: 'POST', body: j(b) }),
  format: (id: string) => api<KaneFormatDetail>(`/kane/formats/${enc(id)}`),
  patchFormat: (id: string, b: Partial<KaneFormatInput>) => api<KaneFormat>(`/kane/formats/${enc(id)}`, { method: 'PATCH', body: j(b) }),
  deleteFormat: (id: string) => api<{ ok: true }>(`/kane/formats/${enc(id)}`, { method: 'DELETE' }),
  recompute: (id: string) => api<KaneFormat>(`/kane/formats/${enc(id)}/recompute`, { method: 'POST' }),
  addGsb: (id: string, b: KaneGsbInput) => api<KaneGsbRow>(`/kane/formats/${enc(id)}/gsb`, { method: 'POST', body: j(b) }),
  gsbFromVideo: (b: { videoId: string; formatId: string; tier?: KaneTier }) => api<KaneGsbRow>('/kane/gsb/from-video', { method: 'POST', body: j(b) }),
  patchGsb: (rowId: string, b: Partial<KaneGsbInput>) => api<KaneGsbRow>(`/kane/gsb/${enc(rowId)}`, { method: 'PATCH', body: j(b) }),
  deleteGsb: (rowId: string) => api<{ ok: true }>(`/kane/gsb/${enc(rowId)}`, { method: 'DELETE' }),
  addHypothesis: (id: string, b: { text: string; evidence?: string; status?: string }) => api<KaneHypothesis>(`/kane/formats/${enc(id)}/hypotheses`, { method: 'POST', body: j(b) }),
  patchHypothesis: (id: string, b: Record<string, unknown>) => api<KaneHypothesis>(`/kane/hypotheses/${enc(id)}`, { method: 'PATCH', body: j(b) }),
  deleteHypothesis: (id: string) => api<{ ok: true }>(`/kane/hypotheses/${enc(id)}`, { method: 'DELETE' }),
  hypothesisToLessons: (id: string) => api<KaneHypothesis>(`/kane/hypotheses/${enc(id)}/send-to-lessons`, { method: 'POST' }),
  formatIdeas: (id: string) => api<AgentTask>(`/kane/formats/${enc(id)}/ideas`, { method: 'POST' }),
  ideas: (p: { status?: string; formatId?: string } = {}) => {
    const q = new URLSearchParams()
    if (p.status) q.set('status', p.status)
    if (p.formatId) q.set('formatId', p.formatId)
    const s = q.toString()
    return api<KaneIdea[]>(`/kane/ideas${s ? `?${s}` : ''}`)
  },
  createIdea: (b: Partial<KaneIdeaCreate> & { title: string }) => api<KaneIdea>('/kane/ideas', { method: 'POST', body: j(b) }),
  patchIdea: (id: number, b: Record<string, unknown>) => api<KaneIdea>(`/kane/ideas/${id}`, { method: 'PATCH', body: j(b) }),
  generateIdeas: () => api<AgentTask>('/kane/ideas/generate', { method: 'POST' }),
  board: () => api<KaneBoard>('/kane/board'),
  dispatch: (b: Partial<KaneDispatch>) => api<{ jobs: KaneJob[]; errors: string[] }>('/kane/jobs/dispatch', { method: 'POST', body: j(b) }),
  job: (id: string) => api<KaneJob>(`/kane/jobs/${enc(id)}`),
  patchJob: (id: string, b: Record<string, unknown>) => api<KaneJob>(`/kane/jobs/${enc(id)}`, { method: 'PATCH', body: j(b) }),
  approve: (id: string) => api<KaneJob>(`/kane/jobs/${enc(id)}/approve`, { method: 'POST' }),
  redo: (id: string, message: string) => api<KaneJob>(`/kane/jobs/${enc(id)}/redo`, { method: 'POST', body: j({ message }) }),
  publish: (id: string) => api<KaneJob>(`/kane/jobs/${enc(id)}/publish`, { method: 'POST' }),
  setPublication: (id: string, platform: KanePlatform, b: KanePublicationInput) => api<KaneJob>(`/kane/jobs/${enc(id)}/publications/${platform}`, { method: 'PUT', body: j(b) }),
  settings: () => api<KaneSettings>('/kane/settings'),
  saveSettings: (b: Partial<KaneSettings>) => api<KaneSettings>('/kane/settings', { method: 'PUT', body: j(b) }),
}

export const kaneKeys = {
  formats: ['kane', 'formats'] as const,
  format: (id: string) => ['kane', 'format', id] as const,
  ideas: ['kane', 'ideas'] as const,
  board: ['kane', 'board'] as const,
  job: (id: string) => ['kane', 'job', id] as const,
  settings: ['kane', 'settings'] as const,
}

export const useFormats = () => useQuery({ queryKey: kaneKeys.formats, queryFn: kaneApi.formats })
export const useFormatDetail = (id: string | null) => useQuery({ queryKey: kaneKeys.format(id ?? ''), queryFn: () => kaneApi.format(id as string), enabled: !!id })
/** Mọi ý tưởng (lọc ở phía web để đếm badge theo trạng thái). */
export const useIdeas = () => useQuery({ queryKey: kaneKeys.ideas, queryFn: () => kaneApi.ideas() })
export const useBoard = () => useQuery({ queryKey: kaneKeys.board, queryFn: kaneApi.board, refetchInterval: 15000 })
export const useJob = (id: string) => useQuery({ queryKey: kaneKeys.job(id), queryFn: () => kaneApi.job(id), refetchInterval: 15000 })
export const useKaneSettings = () => useQuery({ queryKey: kaneKeys.settings, queryFn: kaneApi.settings })

/** Mutation chung: báo lỗi bằng toast, làm mới nhóm query liên quan. */
export function useKaneMutation<A, R>(fn: (a: A) => Promise<R>, opts: { keys?: (readonly unknown[])[]; ok?: string | ((r: R) => void) } = {}) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      for (const k of opts.keys ?? [['kane']]) void qc.invalidateQueries({ queryKey: k })
      if (typeof opts.ok === 'string') toast.success(opts.ok)
      else opts.ok?.(r)
    },
    onError: (e) => toast.error(errMsg(e)),
  })
}

export const STAGE_ORDER: KaneStage[] = ['working', 'review', 'approved', 'published', 'ranked']
export const fmtNum = (n: number | null | undefined, locale?: Locale) => (n == null ? '—' : new Intl.NumberFormat(intlLocale(locale)).format(n))
export const fmtDateTime = (iso: string | null, locale?: Locale) => (iso ? new Date(iso).toLocaleString(intlLocale(locale), { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '—')
export const fmtDate = (iso: string | null, locale?: Locale) => (iso ? new Date(iso).toLocaleDateString(intlLocale(locale)) : '—')
export const TIER_CLASS: Record<KaneTier, string> = {
  gold: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-200',
  silver: 'bg-slate-200 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200',
  bronze: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200',
}
export const rankLabel = (r: number | null, locale?: Locale) => (r == null ? kaneI18n.t('ideas.unscored', undefined, locale) : kaneI18n.t('ideas.rankN', { n: r }, locale))
