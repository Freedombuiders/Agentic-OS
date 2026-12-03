import { useQuery } from '@tanstack/react-query'
import type {
  StudioAudioOptions, StudioBot, StudioEngineStatus, StudioJob, StudioJobCreate, StudioKind,
  StudioRewriteResult, StudioTemplate, StudioTemplateDetail, StudioUpload,
} from '@aios/shared'
import { api } from '@/lib/api'

const json = (v: unknown) => JSON.stringify(v)
const q = (kind: string, ref: string) => `kind=${kind}&ref=${encodeURIComponent(ref)}`

export const studioApi = {
  templates: () => api<StudioTemplate[]>('/studio/templates'),
  detail: (kind: StudioKind, ref: string) => api<StudioTemplateDetail>(`/studio/template?${q(kind, ref)}`),
  audio: () => api<StudioAudioOptions>('/studio/audio-options'),
  rewrite: (b: { templateRef: string; content: string; durationS: number }) =>
    api<StudioRewriteResult>('/studio/rewrite', { method: 'POST', body: json(b) }),
  jobs: () => api<StudioJob[]>('/studio/jobs'),
  create: (b: StudioJobCreate) => api<StudioJob[]>('/studio/jobs', { method: 'POST', body: json(b) }),
  dispatch: (id: string) => api<StudioJob[]>(`/studio/jobs/${id}/dispatch`, { method: 'POST' }),
  revise: (id: string, message: string) => api<StudioJob>(`/studio/jobs/${id}/revise`, { method: 'POST', body: json({ message }) }),
  cancel: (id: string) => api<StudioJob>(`/studio/jobs/${id}/cancel`, { method: 'POST' }),
  remove: (id: string) => api<{ ok: true }>(`/studio/jobs/${id}`, { method: 'DELETE' }),
  bots: () => api<StudioBot[]>('/studio/bots'),
  setBot: (kind: StudioKind, botId: string | null) => api<StudioBot>('/studio/bots', { method: 'PUT', body: json({ kind, botId }) }),
  engine: () => api<StudioEngineStatus>('/studio/engine'),
  restart: () => api<StudioEngineStatus>('/studio/engine/restart', { method: 'POST' }),
  link: () => api<StudioEngineStatus>('/studio/engine/link', { method: 'POST' }),
}

export const thumbUrl = (kind: StudioKind, ref: string) => `/api/studio/thumb?${q(kind, ref)}`
export const chatLink = (j: { genbotBotId: string | null; thread: string | null }): string | null => {
  if (!j.genbotBotId) return null
  const p = new URLSearchParams({ bot: j.genbotBotId })
  if (j.thread) p.set('thread', j.thread)
  return `/genbot?${p.toString()}`
}

export const useTemplates = () => useQuery({ queryKey: ['studio', 'templates'], queryFn: studioApi.templates, staleTime: 5 * 60_000 })
export const useTemplateDetail = (kind: StudioKind, ref: string | null) =>
  useQuery({ queryKey: ['studio', 'detail', kind, ref], queryFn: () => studioApi.detail(kind, ref as string), enabled: !!ref, staleTime: 5 * 60_000 })
export const useAudioOptions = () => useQuery({ queryKey: ['studio', 'audio'], queryFn: studioApi.audio, staleTime: 5 * 60_000 })
export const useJobs = () => useQuery({ queryKey: ['studio', 'jobs'], queryFn: studioApi.jobs, refetchInterval: 10_000 })
export const useStudioBots = () => useQuery({ queryKey: ['studio', 'bots'], queryFn: studioApi.bots })
export const useEngine = () => useQuery({ queryKey: ['studio', 'engine'], queryFn: studioApi.engine })

/** Tải clip lên bằng XHR để có thanh tiến độ. */
export function uploadClip(file: File, onProgress: (pct: number) => void): Promise<StudioUpload> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest()
    x.open('POST', `/api/studio/uploads?name=${encodeURIComponent(file.name)}`)
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)) }
    x.onload = () => {
      let body: unknown = null
      try { body = JSON.parse(x.responseText) } catch { /* bỏ qua */ }
      if (x.status >= 200 && x.status < 300 && body) resolve(body as StudioUpload)
      else reject(new Error((body as { error?: string } | null)?.error ?? `Tải lên lỗi (HTTP ${x.status})`))
    }
    x.onerror = () => reject(new Error('Không tải lên được, kiểm tra kết nối.'))
    x.send(file)
  })
}

export const fmtSize = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
export const RATIO_LABELS: Record<string, string> = { '9:16': '9:16 · Reels/TikTok', '16:9': '16:9 · YouTube', '4:3': '4:3', '3:4': '3:4 · Feed' }
