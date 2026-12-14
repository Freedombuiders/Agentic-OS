// Thư viện nhân vật: gọi /api/cast bằng react-query. Mọi thao tác ghi đều làm mới danh sách.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  CastCharacter, CastFlowSyncInput, CastGenerateInput, CastImage, CastImageEngine, CastImageRole, CastInput, StudioLocation, StudioLocationInput,
} from '@aios/shared'
import { api, ApiError } from '@/lib/api'

export const CAST_KEY = ['cast'] as const

export const castImageUrl = (c: CastCharacter) => `/api/cast/${c.id}/image?v=${encodeURIComponent(c.updatedAt)}`

export const useCast = () =>
  useQuery({ queryKey: CAST_KEY, queryFn: () => api<{ characters: CastCharacter[] }>('/cast').then((r) => r.characters) })

/** Đẩy ảnh thô lên (PUT body = bytes ảnh); không dùng helper api vì nó ép Content-Type JSON. */
async function putImage(id: string, file: File): Promise<CastCharacter> {
  const res = await fetch(`/api/cast/${id}/image`, { method: 'PUT', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file })
  const body = (await res.json().catch(() => null)) as { character?: CastCharacter; error?: string } | null
  if (!res.ok || !body?.character) throw new ApiError(res.status, body?.error ?? `HTTP ${res.status}`)
  return body.character
}

/** Tạo hoặc sửa nhân vật; nếu có ảnh mới thì tải lên ngay sau đó. */
export function useSaveCast() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, input, image }: { id?: string; input: CastInput; image?: File | null }) => {
      const { character } = id
        ? await api<{ character: CastCharacter }>(`/cast/${id}`, { method: 'PATCH', body: JSON.stringify(input) })
        : await api<{ character: CastCharacter }>('/cast', { method: 'POST', body: JSON.stringify(input) })
      return image ? putImage(character.id, image) : character
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: CAST_KEY }),
  })
}

export function useDeleteCast() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api<{ ok: true }>(`/cast/${id}`, { method: 'DELETE' }),
    onSettled: () => void qc.invalidateQueries({ queryKey: CAST_KEY }),
  })
}

/** Codex vẽ chân dung từ look (1–3 phút); vẽ lại giữ khuôn mặt của ảnh hiện tại. */
export function useDrawPortrait() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      api<{ character: CastCharacter }>(`/cast/${id}/portrait`, { method: 'POST', body: JSON.stringify(note ? { note } : {}) }).then((r) => r.character),
    onSettled: () => void qc.invalidateQueries({ queryKey: CAST_KEY }),
  })
}

/** Tạo/đồng bộ dự án Google Flow riêng + đăng ký nhân vật & giọng cố định lên Flow. */
export function useSyncCastFlow() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & Partial<CastFlowSyncInput>) =>
      api<{ character: CastCharacter }>(`/cast/${id}/flow-sync`, { method: 'POST', body: JSON.stringify(body) }).then((r) => r.character),
    onSettled: () => void qc.invalidateQueries({ queryKey: CAST_KEY }),
  })
}

// ── Bộ ảnh nhân vật ─────────────────────────────────────────────────────────────────────────────────────────────

export const packImageUrl = (c: CastCharacter, img: CastImage) => `/api/cast/${c.id}/images/${img.id}/file?v=${encodeURIComponent(img.createdAt + (img.path ?? ''))}`

/** Có ảnh đang tạo thì danh sách tự làm mới mỗi 5 giây. */
export const useCastLive = () =>
  useQuery({
    queryKey: CAST_KEY,
    queryFn: () => api<{ characters: CastCharacter[] }>('/cast').then((r) => r.characters),
    refetchInterval: (q) => ((q.state.data ?? []).some((c) => c.images.some((i) => i.status === 'generating')) ? 5000 : false),
  })

export function useGeneratePack() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & CastGenerateInput) =>
      api<{ images: CastImage[] }>(`/cast/${id}/images/generate`, { method: 'POST', body: JSON.stringify(body) }),
    onSettled: () => void qc.invalidateQueries({ queryKey: CAST_KEY }),
  })
}

export function useUploadPackImage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, role, file, outfit }: { id: string; role: CastImageRole; file: File; outfit?: string }) => {
      const q = new URLSearchParams(outfit ? { outfit } : {})
      const res = await fetch(`/api/cast/${id}/images/${role}?${q}`, { method: 'PUT', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file })
      const body = (await res.json().catch(() => null)) as { character?: CastCharacter; error?: string } | null
      if (!res.ok || !body?.character) throw new ApiError(res.status, body?.error ?? `HTTP ${res.status}`)
      return body.character
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: CAST_KEY }),
  })
}

export function useSetPackStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, imageId, status }: { id: string; imageId: string; status: 'approved' | 'rejected' | 'draft' }) =>
      api<{ character: CastCharacter }>(`/cast/${id}/images/${imageId}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSettled: () => void qc.invalidateQueries({ queryKey: CAST_KEY }),
  })
}

export function useDeletePackImage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, imageId }: { id: string; imageId: string }) => api<{ character: CastCharacter }>(`/cast/${id}/images/${imageId}`, { method: 'DELETE' }),
    onSettled: () => void qc.invalidateQueries({ queryKey: CAST_KEY }),
  })
}

export interface CastSettings { engine: CastImageEngine; threshold: number; engines: CastImageEngine[] }
const SETTINGS_KEY = ['cast', 'settings'] as const
export const useCastSettings = () => useQuery({ queryKey: SETTINGS_KEY, queryFn: () => api<CastSettings>('/cast/settings') })
export function useSaveCastSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: Partial<Pick<CastSettings, 'engine' | 'threshold'>>) => api<CastSettings>('/cast/settings', { method: 'PUT', body: JSON.stringify(body) }),
    onSuccess: (s) => qc.setQueryData(SETTINGS_KEY, s),
  })
}

// ── Thư viện bối cảnh ───────────────────────────────────────────────────────────────────────────────────────────

export const LOC_KEY = ['cast', 'locations'] as const
export const locationImageUrl = (l: StudioLocation, ratio: string) => `/api/cast/locations/${l.id}/image/${ratio.replace(':', 'x')}?v=${encodeURIComponent(l.updatedAt)}`

export const useLocations = () =>
  useQuery({
    queryKey: LOC_KEY,
    queryFn: () => api<{ locations: StudioLocation[] }>('/cast/locations').then((r) => r.locations),
    refetchInterval: (q) => ((q.state.data ?? []).some((l) => l.generating.length) ? 5000 : false),
  })

export function useSaveLocation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: StudioLocationInput }) =>
      (id
        ? api<{ location: StudioLocation }>(`/cast/locations/${id}`, { method: 'PATCH', body: JSON.stringify(input) })
        : api<{ location: StudioLocation }>('/cast/locations', { method: 'POST', body: JSON.stringify(input) })).then((r) => r.location),
    onSettled: () => void qc.invalidateQueries({ queryKey: LOC_KEY }),
  })
}

export function useDeleteLocation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api<{ ok: true }>(`/cast/locations/${id}`, { method: 'DELETE' }),
    onSettled: () => void qc.invalidateQueries({ queryKey: LOC_KEY }),
  })
}

export function useGenerateLocation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ratios, engine }: { id: string; ratios: Array<'9:16' | '16:9'>; engine?: CastImageEngine }) =>
      api<{ location: StudioLocation }>(`/cast/locations/${id}/generate`, { method: 'POST', body: JSON.stringify({ ratios, engine }) }),
    onSettled: () => void qc.invalidateQueries({ queryKey: LOC_KEY }),
  })
}

export function useApproveLocationImage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ratio, approved }: { id: string; ratio: string; approved: boolean }) =>
      api<{ location: StudioLocation }>(`/cast/locations/${id}/image/${ratio.replace(':', 'x')}`, { method: 'PATCH', body: JSON.stringify({ approved }) }),
    onSettled: () => void qc.invalidateQueries({ queryKey: LOC_KEY }),
  })
}

export function useUploadLocationImage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ratio, file }: { id: string; ratio: string; file: File }) => {
      const res = await fetch(`/api/cast/locations/${id}/image/${ratio.replace(':', 'x')}`, { method: 'PUT', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file })
      const body = (await res.json().catch(() => null)) as { location?: StudioLocation; error?: string } | null
      if (!res.ok || !body?.location) throw new ApiError(res.status, body?.error ?? `HTTP ${res.status}`)
      return body.location
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: LOC_KEY }),
  })
}
