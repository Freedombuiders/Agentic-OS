import { useQuery } from '@tanstack/react-query'
import type {
  LearnConfigInput, LearnContentLab, LearnLesson, LearnNewLessonInput, LearnProposal, LearnScoreDraftInput, LearnScoreResult, LearnStatus,
  LearnWeek, LearnWeekRow, LearnState,
} from '@aios/shared'
import { api } from '@/lib/api'

const post = (body?: unknown) => ({ method: 'POST', ...(body !== undefined ? { body: JSON.stringify(body) } : {}) })

export const learnApi = {
  status: () => api<LearnStatus>('/learn/status'),
  setConfig: (c: LearnConfigInput) => api<LearnStatus>('/learn/config', { method: 'PUT', body: JSON.stringify(c) }),
  sync: () => api<{ result: { created: number; updated: number; measured: number; error?: string }; status: LearnStatus }>('/learn/sync', post()),
  contentLab: (moc: string, days: number) => api<LearnContentLab>(`/learn/content-lab?moc=${moc}&days=${days}`),
  playbook: () => api<{ lessons: LearnLesson[]; counts: Record<LearnState, number> }>('/learn/playbook'),
  createLesson: (b: LearnNewLessonInput) => api<{ lesson: LearnLesson }>('/learn/playbook', post(b)),
  transition: (path: string, to: LearnState) => api<unknown>('/learn/playbook/transition', post({ path, to })),
  confirm: (path: string) => api<unknown>('/learn/playbook/confirm', post({ path })),
  evaluate: () => api<{ moved: unknown[]; proposed: number }>('/learn/playbook/evaluate', post()),
  pending: () => api<{ proposals: LearnProposal[] }>('/learn/pending').then((r) => r.proposals),
  suggest: () => api<{ added: number; note: string | null }>('/learn/pending/suggest', post()),
  accept: (id: number) => api<unknown>(`/learn/pending/${id}/accept`, post()),
  dismiss: (id: number) => api<unknown>(`/learn/pending/${id}/dismiss`, post()),
  weeks: () => api<{ weeks: LearnWeekRow[] }>('/learn/weekly').then((r) => r.weeks),
  week: (y: number, w: number) => api<{ week: LearnWeek }>(`/learn/weekly/${y}/${w}`).then((r) => r.week),
  runWeekly: () => api<{ result: { created: boolean; path: string } | null }>('/learn/weekly/run', post()),
  approve: (y: number, w: number, lines: number[]) => api<unknown>(`/learn/weekly/${y}/${w}/approve`, post({ lines })),
  score: (b: LearnScoreDraftInput) => api<LearnScoreResult>('/learn/score-draft', post(b)),
}

export const useLearnStatus = () => useQuery({ queryKey: ['learn', 'status'], queryFn: learnApi.status })
