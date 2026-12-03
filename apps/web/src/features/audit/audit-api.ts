import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AgentTask, AuditRecipe, AuditRecipeIdeasInput, ContentAudit, ContentAuditOverview, RecipeDimension } from '@aios/shared'
import { auditRecipeSchema, contentAuditOverviewSchema, contentAuditSchema } from '@aios/shared'
import { api } from '@/lib/api'
import { intlLocale, type Locale } from '@/lib/i18n'

const enc = encodeURIComponent
export type RecipeLocks = Partial<Record<RecipeDimension, string>>

/** Chuỗi truy vấn cho Shuffle: seed + các phần đã khoá (giá trị rỗng bị bỏ). */
export function recipeQuery(seed: number | string, locks: RecipeLocks): string {
  const q = new URLSearchParams({ seed: String(seed) })
  for (const k of ['topic', 'storyFormat', 'hook'] as const) if (locks[k]) q.set(k, locks[k] as string)
  return q.toString()
}

export const auditKeys = {
  all: ['audit'] as const,
  overview: (scope: string) => ['audit', 'overview', scope] as const,
  one: (id: string) => ['audit', 'one', id] as const,
}

export const auditApi = {
  overview: async (scope: string): Promise<ContentAuditOverview> => contentAuditOverviewSchema.parse(await api<unknown>(`/content-audit?scope=${enc(scope)}`)),
  get: async (id: string): Promise<ContentAudit> => contentAuditSchema.parse(await api<unknown>(`/content-audit/${enc(id)}`)),
  run: async (scope: string, limit = 50): Promise<ContentAudit> =>
    contentAuditSchema.parse(await api<unknown>('/content-audit/run', { method: 'POST', body: JSON.stringify({ scope, limit }) })),
  recipe: async (id: string, seed: number | string, locks: RecipeLocks): Promise<AuditRecipe> =>
    auditRecipeSchema.parse(await api<unknown>(`/content-audit/${enc(id)}/recipe?${recipeQuery(seed, locks)}`)),
  ideas: (id: string, b: Omit<AuditRecipeIdeasInput, 'count'> & { count?: number }) =>
    api<AgentTask>(`/content-audit/${enc(id)}/ideas`, { method: 'POST', body: JSON.stringify({ count: 5, ...b }) }),
  tagAll: (scope: string) => api<{ started: true }>(`/content-audit/tag-all?scope=${encodeURIComponent(scope)}`, { method: 'POST' }),
}

export const useAuditOverview = (scope: string) =>
  useQuery({ queryKey: auditKeys.overview(scope), queryFn: () => auditApi.overview(scope) })

const busy = (a?: ContentAudit) => a?.status === 'computing' || a?.status === 'writing'

/** Hỏi lại mỗi 5 giây khi audit còn computing/writing; dừng khi done hoặc error. */
export function useAudit(id: string | null) {
  return useQuery({
    queryKey: auditKeys.one(id ?? ''),
    queryFn: () => auditApi.get(id as string),
    enabled: !!id,
    refetchInterval: (q) => (busy(q.state.data) ? 5000 : false),
  })
}

export function useRunAudit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { scope: string; limit?: number }) => auditApi.run(v.scope, v.limit),
    onSuccess: (a) => {
      qc.setQueryData(auditKeys.one(a.id), a)
      void qc.invalidateQueries({ queryKey: ['audit', 'overview'] })
    },
  })
}

export function useTagAll() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: auditApi.tagAll, onSuccess: () => void qc.invalidateQueries({ queryKey: ['audit', 'overview'] }) })
}

export const fmtCompact = (n: number | null | undefined, locale?: Locale) =>
  n == null ? '—' : new Intl.NumberFormat(intlLocale(locale), { notation: 'compact', maximumFractionDigits: Math.abs(n) >= 1000 ? 1 : 0 }).format(n)
export const fmtX = (n: number | null | undefined) => (n == null ? '—' : `${n >= 10 ? n.toFixed(0) : n.toFixed(1)}×`)

export function fmtAgo(iso: string, locale?: Locale, nowLabel = ''): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.round(diff / 60000)
  if (mins < 1) return nowLabel
  const rtf = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'auto', style: 'short' })
  if (mins < 60) return rtf.format(-mins, 'minute')
  if (mins < 1440) return rtf.format(-Math.round(mins / 60), 'hour')
  return rtf.format(-Math.round(mins / 1440), 'day')
}
