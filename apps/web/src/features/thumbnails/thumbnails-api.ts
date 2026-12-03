import type { ThumbnailBot, ThumbnailJob, ThumbnailJobCreate, ThumbnailStatus, ThumbnailTemplate, ThumbnailUpload } from '@aios/shared'
import { api, ApiError } from '@/lib/api'

export const thumbnailsApi = {
  status: () => api<ThumbnailStatus>('/thumbnails/status'),
  setBot: (botId: string | null) => api<{ bot: ThumbnailBot }>('/thumbnails/bot', { method: 'PUT', body: JSON.stringify({ botId }) }),
  setupBot: () => api<{ status: ThumbnailStatus }>('/thumbnails/bot/setup', { method: 'POST' }),
  templates: () => api<{ templates: ThumbnailTemplate[] }>('/thumbnails/templates').then((r) => r.templates),
  /** Tải ảnh tham chiếu: body thô, không dùng Content-Type JSON. */
  upload: async (file: File): Promise<ThumbnailUpload> => {
    const res = await fetch(`/api/thumbnails/uploads?name=${encodeURIComponent(file.name || 'image')}`, { method: 'POST', headers: { 'Content-Type': file.type }, body: file })
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null
      throw new ApiError(res.status, body?.error ?? `HTTP ${res.status}`)
    }
    return ((await res.json()) as { upload: ThumbnailUpload }).upload
  },
  jobs: () => api<{ jobs: ThumbnailJob[] }>('/thumbnails/jobs').then((r) => r.jobs),
  createJob: (body: ThumbnailJobCreate) => api<{ job: ThumbnailJob }>('/thumbnails/jobs', { method: 'POST', body: JSON.stringify(body) }).then((r) => r.job),
  followUp: (id: string, message: string) =>
    api<{ job: ThumbnailJob }>(`/thumbnails/jobs/${encodeURIComponent(id)}/follow-up`, { method: 'POST', body: JSON.stringify({ message }) }).then((r) => r.job),
  deleteImage: (id: string) => api<{ ok: true }>(`/thumbnails/images/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}

/** Link mở chat GenBot của việc thumbnail; null khi chưa có bot. */
export function jobChatUrl(job: { genbotBotId: string | null; thread: string | null }): string | null {
  if (!job.genbotBotId) return null
  const q = new URLSearchParams({ bot: job.genbotBotId })
  if (job.thread) q.set('thread', job.thread)
  return `/genbot?${q.toString()}`
}
