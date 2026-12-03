import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ContentItem, ContentLearnings, ContentTaxonomy, ContentUpdateInput, McpLinkStatus } from '@aios/shared'
import { api } from '@/lib/api'

export interface ContentFilter { status?: string; scriptType?: string; hookType?: string; q?: string; limit?: number }

const qs = (p: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== '') q.set(k, String(v))
  const s = q.toString()
  return s ? `?${s}` : ''
}

export const contentApi = {
  list: (f: ContentFilter) => api<{ items: ContentItem[] }>(`/content${qs({ ...f })}`).then((r) => r.items),
  patch: (id: string, b: ContentUpdateInput) =>
    api<{ item: ContentItem }>(`/content/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(b) }).then((r) => r.item),
  remove: (id: string) => api<{ ok: boolean }>(`/content/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  taxonomy: () => api<{ taxonomy: ContentTaxonomy }>('/content/taxonomy').then((r) => r.taxonomy),
  learnings: (days: number) => api<{ learnings: ContentLearnings; note: string | null }>(`/content/learnings${qs({ days })}`),
  mcp: () => api<{ status: McpLinkStatus }>('/mcp-link').then((r) => r.status),
  mcpRegister: () => api<{ status: McpLinkStatus }>('/mcp-link', { method: 'POST' }).then((r) => r.status),
  mcpAuto: (autoRegister: boolean) =>
    api<{ status: McpLinkStatus }>('/mcp-link', { method: 'PUT', body: JSON.stringify({ autoRegister }) }).then((r) => r.status),
}

export const useContentList = (f: ContentFilter) => useQuery({ queryKey: ['content', 'list', f], queryFn: () => contentApi.list(f) })
export const useTaxonomy = () => useQuery({ queryKey: ['content', 'taxonomy'], queryFn: contentApi.taxonomy, staleTime: 300_000 })
export const useLearnings = (days: number) => useQuery({ queryKey: ['content', 'learnings', days], queryFn: () => contentApi.learnings(days) })
export const useMcpLink = () => useQuery({ queryKey: ['content', 'mcp'], queryFn: contentApi.mcp, retry: false })

export function useMcpMutation(fn: (arg: boolean) => Promise<McpLinkStatus>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: (s) => qc.setQueryData(['content', 'mcp'], s) })
}

export function useContentPatch() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string; body: ContentUpdateInput }) => contentApi.patch(v.id, v.body),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['content'] }),
  })
}
export function useContentDelete() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => contentApi.remove(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['content'] }),
  })
}

// ---- định dạng ----
export const fmtInt = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString('vi-VN'))
export const fmtEr = (n: number | null | undefined) =>
  n == null ? '—' : `${n.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`
export const fmtShort = (iso: string | null) => {
  if (!iso) return '—'
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`
}
export const label = (map: Record<string, string> | undefined, code: string | undefined) => (code ? (map?.[code] ?? code) : '—')
