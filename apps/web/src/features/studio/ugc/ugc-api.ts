import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  RefItem, UgcApprove, UgcHuntItem, UgcHuntItemInput, UgcHuntRun, UgcHuntStatus, UgcJob, UgcJobCreate, UgcSettings,
} from '@aios/shared'
import { api } from '@/lib/api'

const json = (b: unknown) => JSON.stringify(b)
const KEY = ['ugc'] as const

export const ugcApi = {
  settings: () => api<UgcSettings>('/ugc/settings'),
  setBot: (botId: string | null) => api<UgcSettings>('/ugc/settings', { method: 'PUT', body: json({ botId }) }),
  jobs: () => api<UgcJob[]>('/ugc/jobs'),
  create: (b: UgcJobCreate) => api<UgcJob>('/ugc/jobs', { method: 'POST', body: json(b) }),
  dispatch: (id: string) => api<UgcJob>(`/ugc/jobs/${id}/dispatch`, { method: 'POST' }),
  approve: (id: string, b: UgcApprove) => api<UgcJob>(`/ugc/jobs/${id}/approve`, { method: 'POST', body: json(b) }),
  cancel: (id: string) => api<UgcJob>(`/ugc/jobs/${id}/cancel`, { method: 'POST' }),
  remove: (id: string) => api<{ ok: true }>(`/ugc/jobs/${id}`, { method: 'DELETE' }),
  hunt: () => api<UgcHuntItem[]>('/ugc/hunt'),
  huntAdd: (items: UgcHuntItemInput[]) => api<{ added: UgcHuntItem[]; skipped: number }>('/ugc/hunt', { method: 'POST', body: json({ items }) }),
  huntRun: (f: Partial<UgcHuntRun>) => api<{ taskId: string; botName: string }>('/ugc/hunt/run', { method: 'POST', body: json(f) }),
  huntSet: (id: string, status: UgcHuntStatus) => api<UgcHuntItem>(`/ugc/hunt/${id}`, { method: 'PATCH', body: json({ status }) }),
  device: () => api<GenbotDevice>('/genbot/device'),
  login: () => api<GenbotDevice>('/genbot/device/login', { method: 'POST' }),
  pair: (code: string) => api<GenbotDevice>('/genbot/device', { method: 'POST', body: json({ code }) }),
  ensureBot: () => api<UgcSettings & { genbotBotId: string; created: boolean; soulUpdated: boolean; skill: boolean | null }>('/ugc/bot/ensure', { method: 'POST' }),
  genbotBots: () => api<{ id: string; name: string; linked: boolean; linkedId: string | null }[]>('/genbot/bots'),
  /** Liên kết bot bằng khoá Bot API chép từ GenBot rồi chọn cho Xưởng UGC. */
  linkWithKey: async ({ genbotId, key }: { genbotId: string; key: string }) => {
    const r = await api<{ id: string }>(`/genbot/bots/${encodeURIComponent(genbotId)}/link`, { method: 'POST', body: json({ key }) })
    return api<UgcSettings>('/ugc/settings', { method: 'PUT', body: json({ botId: r.id }) })
  },
  refs: (q: string) => api<{ items: RefItem[] }>(`/refs?q=${encodeURIComponent(q)}&limit=8`),
  resolve: (text: string) => api<{ resolved: RefItem[]; unresolved: { said: string; reason: string }[] }>('/refs/resolve', { method: 'POST', body: json({ text }) }),
}

export interface GenbotDevice { paired: boolean; label: string | null; pending: { code: string; expiresAt: number } | null; error: string | null }

export const keyframeUrl = (id: string, scene: number, v: string) => `/api/ugc/jobs/${id}/keyframes/${scene}?v=${encodeURIComponent(v)}`
export const videoUrl = (id: string, v: string) => `/api/ugc/jobs/${id}/video?v=${encodeURIComponent(v)}`

export const useUgcSettings = () => useQuery({ queryKey: [...KEY, 'settings'], queryFn: ugcApi.settings })
export const useGenbotDevice = () =>
  useQuery({ queryKey: [...KEY, 'device'], queryFn: ugcApi.device, refetchInterval: (q) => (q.state.data?.pending ? 2_000 : false) })
export const useUgcJobs = () => useQuery({ queryKey: [...KEY, 'jobs'], queryFn: ugcApi.jobs, refetchInterval: 8_000 })
export const useUgcHunt = () => useQuery({ queryKey: [...KEY, 'hunt'], queryFn: ugcApi.hunt, refetchInterval: 20_000 })

/** Mutation làm mới mọi dữ liệu Xưởng UGC khi xong. */
export function useUgcMutation<A, R>(fn: (a: A) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) })
}
