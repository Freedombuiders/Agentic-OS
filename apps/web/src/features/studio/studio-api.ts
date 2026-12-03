import { useQuery } from '@tanstack/react-query'
import type {
  AgentTask, FlowTemplatesStatus, GhostStatus, StudioAudioOptions, StudioBot, StudioEngineStatus, StudioJob, StudioJobCreate, StudioKind,
  StudioRewriteResult, StudioTemplate, StudioTemplateDetail, StudioUpload, ViralPromptsStatus,
} from '@aios/shared'
import { api } from '@/lib/api'
import { studioI18n } from '@/i18n/studio'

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
  ghost: () => api<GhostStatus>('/studio/ghost'),
  ghostDoctor: () => api<GhostStatus>('/studio/ghost/doctor', { method: 'POST' }),
  ghostSetup: () => api<AgentTask>('/studio/ghost/setup', { method: 'POST' }),
  pickIdea: (id: string, index: number, note: string) => api<StudioJob>(`/studio/jobs/${id}/pick-idea`, { method: 'POST', body: json({ index, note }) }),
  viralPrompts: () => api<ViralPromptsStatus>('/studio/viral-prompts'),
  flowTemplates: () => api<FlowTemplatesStatus>('/studio/flow-templates'),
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
export const useGhost = () => useQuery({ queryKey: ['studio', 'ghost'], queryFn: studioApi.ghost })
export const useFlowTemplates = () => useQuery({ queryKey: ['studio', 'flow-templates'], queryFn: studioApi.flowTemplates })
export const useViralPrompts = () => useQuery({ queryKey: ['studio', 'viral-prompts'], queryFn: studioApi.viralPrompts })
export const useEngine = () => useQuery({ queryKey: ['studio', 'engine'], queryFn: studioApi.engine })

/** Tải clip lên bằng XHR để có thanh tiến độ. */
export function uploadClip(file: File, onProgress: (pct: number) => void, type: 'video' | 'image' = 'video'): Promise<StudioUpload> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest()
    x.open('POST', `/api/studio/uploads?name=${encodeURIComponent(file.name)}${type === 'image' ? '&type=image' : ''}`)
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)) }
    x.onload = () => {
      let body: unknown = null
      try { body = JSON.parse(x.responseText) } catch { /* bỏ qua */ }
      if (x.status >= 200 && x.status < 300 && body) resolve(body as StudioUpload)
      else reject(new Error((body as { error?: string } | null)?.error ?? studioI18n.t('upload.failedHttp', { status: x.status })))
    }
    x.onerror = () => reject(new Error(studioI18n.t('upload.failedNetwork')))
    x.send(file)
  })
}

export const fmtSize = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
export function ratioLabel(ratio: string): string {
  switch (ratio) {
    case '9:16': return studioI18n.t('ratio.9:16')
    case '16:9': return studioI18n.t('ratio.16:9')
    case '4:3': return studioI18n.t('ratio.4:3')
    case '3:4': return studioI18n.t('ratio.3:4')
    default: return ratio
  }
}
