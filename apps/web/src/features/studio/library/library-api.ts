import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { VideoTemplate, VideoTemplateCreateInput, VideoTemplateUpdateInput } from '@aios/shared'
import { api } from '@/lib/api'

export const VIDEO_TEMPLATES_KEY = ['video-templates'] as const

export function useVideoTemplates(q = '', category = 'all') {
  const params = new URLSearchParams()
  if (q.trim()) params.set('q', q.trim())
  if (category && category !== 'all') params.set('category', category)
  const qs = params.toString()
  return useQuery({
    queryKey: [...VIDEO_TEMPLATES_KEY, q, category],
    queryFn: () => api<{ templates: VideoTemplate[] }>(`/video-templates${qs ? `?${qs}` : ''}`).then((r) => r.templates),
  })
}

export function useCreateVideoTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: Partial<VideoTemplateCreateInput>) =>
      api<{ template: VideoTemplate }>('/video-templates', { method: 'POST', body: JSON.stringify(input) }).then((r) => r.template),
    onSettled: () => void qc.invalidateQueries({ queryKey: VIDEO_TEMPLATES_KEY }),
  })
}

export function useUpdateVideoTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: VideoTemplateUpdateInput }) =>
      api<{ template: VideoTemplate }>(`/video-templates/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }).then((r) => r.template),
    onSettled: () => void qc.invalidateQueries({ queryKey: VIDEO_TEMPLATES_KEY }),
  })
}

export function useAnalyzeVideoTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      api<{ template: VideoTemplate }>(`/video-templates/${id}/analyze`, { method: 'POST' }).then((r) => r.template),
    onSettled: () => void qc.invalidateQueries({ queryKey: VIDEO_TEMPLATES_KEY }),
  })
}

export function useDeleteVideoTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api<{ ok: boolean }>(`/video-templates/${id}`, { method: 'DELETE' }),
    onSettled: () => void qc.invalidateQueries({ queryKey: VIDEO_TEMPLATES_KEY }),
  })
}
