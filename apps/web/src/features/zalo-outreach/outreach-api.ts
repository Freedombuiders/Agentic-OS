import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  ZgAddTargetsResult, ZgCampaign, ZgCampaignDetail, ZgCampaignInput, ZgCampaignPatch, ZgFriend, ZgGroup, ZgGroupBroadcast,
  ZgGroupBroadcastDetail, ZgGroupBroadcastInput, ZgLinkPreview, ZgMedia, ZgMemberFilter, ZgMemberPage, ZgRecipients, ZgRunDetail,
  ZgScan, ZgScanCreate, ZgSentRequest, ZgToCrm, ZgToCrmResult,
} from '@aios/shared'
import { api, ApiError } from '@/lib/api'

const BASE = '/zalo-outreach'
const POLL = 3000
const KEY = 'zalo-outreach'

const post = <T>(path: string, body?: unknown) => api<T>(`${BASE}${path}`, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })
const patch = <T>(path: string, body: unknown) => api<T>(`${BASE}${path}`, { method: 'PATCH', body: JSON.stringify(body) })
const del = <T>(path: string) => api<T>(`${BASE}${path}`, { method: 'DELETE' })
const qs = (o: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v))
  return p.toString()
}

/** Mutation gọn: tự làm mới cache của module, báo lỗi do nơi gọi (toast). */
function useAct<V, R>(fn: (v: V) => Promise<R>, keys: string[] = []) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => { void qc.invalidateQueries({ queryKey: [KEY] }); for (const k of keys) void qc.invalidateQueries({ queryKey: [k] }) },
  })
}

// ---------- Nhóm ----------
export const useGroups = (accountId: string | null) =>
  useQuery({ queryKey: [KEY, 'groups', accountId], enabled: !!accountId, queryFn: () => api<{ groups: ZgGroup[] }>(`${BASE}/groups?${qs({ accountId })}`) })
export const useSyncGroups = () => useAct((accountId: string) => post<{ ok: boolean; count: number }>('/groups/sync', { accountId }))
export const useLinkPreview = () => useMutation({ mutationFn: (v: { accountId: string; link: string }) => api<ZgLinkPreview>(`${BASE}/groups/link-preview?${qs(v)}`) })
export const useJoinGroup = () => useAct((v: { accountId: string; link: string }) => post<{ ok: boolean }>('/groups/join', v))
export const useLeaveGroup = () => useAct((v: { accountId: string; groupId: string }) => post<{ ok: boolean }>('/groups/leave', v))

// ---------- Bạn bè ----------
export const useFriends = (accountId: string | null, q: string) =>
  useQuery({ queryKey: [KEY, 'friends', accountId, q], enabled: !!accountId, queryFn: () => api<{ friends: ZgFriend[] }>(`${BASE}/friends?${qs({ accountId, q })}`) })
export const useSyncFriends = () => useAct((accountId: string) => post<{ ok: boolean; count: number }>('/friends/sync', { accountId }))
export const useSentRequests = (accountId: string | null) =>
  useQuery({ queryKey: [KEY, 'sent', accountId], enabled: !!accountId, queryFn: () => api<{ requests: ZgSentRequest[] }>(`${BASE}/friends/sent-requests?${qs({ accountId })}`) })
export const useUndoRequest = () => useAct((v: { accountId: string; uid: string }) => post<{ ok: boolean }>('/friends/undo-request', v))

// ---------- Quét ----------
const scanRunning = (s: ZgScan) => s.state === 'queued' || s.state === 'running'
export const useScans = (accountId: string | null) =>
  useQuery({
    queryKey: [KEY, 'scans', accountId],
    enabled: !!accountId,
    queryFn: () => api<{ scans: ZgScan[] }>(`${BASE}/scans?${qs({ accountId })}`),
    refetchInterval: (q) => (q.state.data?.scans.some(scanRunning) ? POLL : false),
  })
export const useCreateScan = () => useAct((v: ZgScanCreate) => post<{ scan: ZgScan }>('/scans', v))
export const useCancelScan = () => useAct((id: number) => post<{ ok: boolean }>(`/scans/${id}/cancel`))

// ---------- Thành viên ----------
export const useMembers = (f: Partial<ZgMemberFilter> & { accountId: string | null }) =>
  useQuery({
    queryKey: [KEY, 'members', f],
    enabled: !!f.accountId,
    queryFn: () => api<ZgMemberPage>(`${BASE}/members?${qs({ ...f })}`),
    placeholderData: (prev) => prev,
  })
export const membersCsvUrl = (f: Partial<ZgMemberFilter> & { accountId: string }) => `/api${BASE}/members/export.csv?${qs({ ...f, page: undefined, pageSize: undefined })}`
export const useToCrm = () => useAct((v: ZgToCrm) => post<ZgToCrmResult>('/members/to-crm', v), ['crm'])

// ---------- Ảnh ----------
export async function uploadMedia(file: File): Promise<ZgMedia> {
  const fd = new FormData()
  fd.append('file', file)
  const res = await fetch(`/api${BASE}/media`, { method: 'POST', body: fd })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new ApiError(res.status, body?.error ?? `HTTP ${res.status}`)
  }
  return ((await res.json()) as { media: ZgMedia }).media
}

// ---------- Gửi vào nhóm ----------
export const useGroupBroadcasts = () =>
  useQuery({
    queryKey: [KEY, 'gb'],
    queryFn: () => api<{ items: ZgGroupBroadcast[] }>(`${BASE}/group-broadcasts`),
    refetchInterval: (q) => (q.state.data?.items.some((b) => b.lastRun?.state === 'running' || b.lastRun?.state === 'pending') ? POLL : false),
  })
export const useGroupBroadcast = (id: number | null) =>
  useQuery({
    queryKey: [KEY, 'gb', id],
    enabled: id != null,
    queryFn: () => api<ZgGroupBroadcastDetail>(`${BASE}/group-broadcasts/${id}`),
    refetchInterval: (q) => (q.state.data?.runs.some((r) => r.state === 'running' || r.state === 'pending') ? POLL : false),
  })
export const useSaveGroupBroadcast = () =>
  useAct((v: { id?: number; body: ZgGroupBroadcastInput }) => (v.id ? patch<{ item: ZgGroupBroadcast }>(`/group-broadcasts/${v.id}`, v.body) : post<{ item: ZgGroupBroadcast }>('/group-broadcasts', v.body)))
export const useDeleteGroupBroadcast = () => useAct((id: number) => del<{ ok: boolean }>(`/group-broadcasts/${id}`))
export const useGroupBroadcastAction = () => useAct((v: { id: number; action: 'activate' | 'pause' | 'run-now' }) => post<unknown>(`/group-broadcasts/${v.id}/${v.action}`))
export const useRunDetail = (runId: number | null) =>
  useQuery({
    queryKey: [KEY, 'run', runId],
    enabled: runId != null,
    queryFn: () => api<ZgRunDetail>(`${BASE}/group-broadcasts/runs/${runId}`),
    refetchInterval: (q) => (q.state.data && (q.state.data.run.state === 'running' || q.state.data.run.state === 'pending') ? POLL : false),
  })

// ---------- Chiến dịch 1-1 / kết bạn ----------
export const useCampaigns = () =>
  useQuery({
    queryKey: [KEY, 'camp'],
    queryFn: () => api<{ items: ZgCampaign[] }>(`${BASE}/campaigns`),
    refetchInterval: (q) => (q.state.data?.items.some((c) => c.state === 'active') ? POLL : false),
  })
export const useCampaign = (id: number | null) =>
  useQuery({
    queryKey: [KEY, 'camp', id],
    enabled: id != null,
    queryFn: () => api<ZgCampaignDetail>(`${BASE}/campaigns/${id}`),
    refetchInterval: (q) => (q.state.data?.item.state === 'active' ? POLL : false),
  })
export const useCreateCampaign = () => useAct((body: ZgCampaignInput) => post<{ item: ZgCampaign }>('/campaigns', body))
export const usePatchCampaign = () => useAct((v: { id: number; body: ZgCampaignPatch }) => patch<{ item: ZgCampaign }>(`/campaigns/${v.id}`, v.body))
export const useDeleteCampaign = () => useAct((id: number) => del<{ ok: boolean }>(`/campaigns/${id}`))
export const useAddTargets = () => useAct((v: { id: number; body: ZgRecipients }) => post<ZgAddTargetsResult>(`/campaigns/${v.id}/targets`, v.body))
export const useCampaignAction = () => useAct((v: { id: number; action: 'activate' | 'pause' }) => post<unknown>(`/campaigns/${v.id}/${v.action}`))
