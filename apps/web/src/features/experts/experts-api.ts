import { useEffect, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  ExpertDreamResult, ExpertOverview, ExpertPerson, ExpertPersonInput, ExpertPost, ExpertPostsMode, ExpertReport, ExpertReportListItem,
  ExpertRun, ExpertScanStart, ExpertSettingsPatch,
} from '@aios/shared'
import { api } from '@/lib/api'

const j = (body: unknown) => JSON.stringify(body)
const enc = encodeURIComponent

export const expertsApi = {
  overview: () => api<ExpertOverview>('/experts/overview'),
  saveSettings: (patch: ExpertSettingsPatch) => api<ExpertOverview>('/experts/settings', { method: 'PUT', body: j(patch) }),
  people: () => api<{ people: ExpertPerson[] }>('/experts/people').then((r) => r.people),
  addPerson: (p: ExpertPersonInput) => api<{ people: ExpertPerson[] }>('/experts/people', { method: 'POST', body: j(p) }).then((r) => r.people),
  updatePerson: (id: string, p: ExpertPersonInput) =>
    api<{ people: ExpertPerson[] }>(`/experts/people/${enc(id)}`, { method: 'PUT', body: j(p) }).then((r) => r.people),
  deletePerson: (id: string) => api<{ ok: true }>(`/experts/people/${enc(id)}`, { method: 'DELETE' }),
  setAccountStatus: (id: string, status: 'active' | 'paused') =>
    api<{ people: ExpertPerson[] }>(`/experts/accounts/${enc(id)}/status`, { method: 'POST', body: j({ status }) }),
  posts: (mode: ExpertPostsMode) => api<{ posts: ExpertPost[] }>(`/experts/posts?mode=${mode}`).then((r) => r.posts),
  toDream: (id: string) => api<ExpertDreamResult>(`/experts/posts/${enc(id)}/dream`, { method: 'POST' }),
  reports: () => api<{ reports: ExpertReportListItem[] }>('/experts/reports').then((r) => r.reports),
  report: (day: string) => api<{ report: ExpertReport }>(`/experts/reports/${enc(day)}`).then((r) => r.report),
  rerun: (day: string) => api<{ started: true }>(`/experts/reports/${enc(day)}/rerun`, { method: 'POST' }),
  runs: () => api<{ runs: ExpertRun[] }>('/experts/runs').then((r) => r.runs),
  scanNow: () => api<ExpertScanStart>('/experts/scan/run', { method: 'POST' }),
}

/** Tổng quan; hỏi lại mỗi 3 giây khi đang quét, xong thì làm mới mọi thứ. */
export function useOverview() {
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: ['experts', 'overview'],
    queryFn: expertsApi.overview,
    refetchInterval: (query) => (query.state.data?.running ? 3000 : false),
  })
  const was = useRef(false)
  const running = q.data?.running ?? false
  useEffect(() => {
    if (was.current && !running) void qc.invalidateQueries({ queryKey: ['experts'] })
    was.current = running
  }, [running, qc])
  return q
}

export const PLATFORM_LABEL: Record<string, string> = { github: 'GitHub', reddit: 'Reddit', x: 'X' }
export const RUN_LABEL: Record<ExpertRun['status'], string> = {
  running: 'Đang quét', ok: 'Xong', partial: 'Xong, có nguồn bị dừng', budget: 'Dừng vì hết ngân sách Treg', failed: 'Lỗi', interrupted: 'Bị gián đoạn',
}
export const SIGNAL_LABEL: Record<string, string> = { outlier: 'Bài vượt trội', co_star: 'Nhiều chuyên gia cùng star', new_repo: 'Repo, bản phát hành mới' }

const nf = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })
export const fmtNum = (n: number | null) => (n === null ? '—' : n >= 1_000_000 ? `${nf.format(n / 1_000_000)} Tr` : n >= 1_000 ? `${nf.format(n / 1_000)} N` : String(Math.round(n)))
export const fmtRatio = (r: number | null) => (r === null ? '—' : `x${nf.format(Math.round(r * 10) / 10)}`)
export const fmtTime = (ms: number | null) => (ms ? new Date(ms).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : 'chưa quét')
export const fmtDay = (day: string) => day.split('-').reverse().join('/')
export const fmtUsd = (n: number) => `${nf.format(Math.round(n * 10000) / 10000)} USD`
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Có lỗi xảy ra.')
