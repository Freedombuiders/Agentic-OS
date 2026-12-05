// Phòng Bluewind: gọi /api/bluewind bằng react-query. Mọi thao tác ghi đều làm mới dữ liệu liên quan.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  AgentTask, BwAsk, BwLintResult, BwPhotoRole, BwProduct, BwProductInput, BwProductPatch, BwTeamStatus,
  BwVideo, BwVideoInput, BwVideoPatch,
} from '@aios/shared'
import { api, ApiError } from '@/lib/api'

const B = '/bluewind'
export const BW_KEY = ['bluewind'] as const
const PRODUCTS_KEY = [...BW_KEY, 'products'] as const
const VIDEOS_KEY = [...BW_KEY, 'videos'] as const
const TEAM_KEY = [...BW_KEY, 'team'] as const

export const errText = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** Địa chỉ ảnh sản phẩm (dùng làm src của <img>). */
export const bwPhotoUrl = (productId: string, file: string) =>
  `/api${B}/products/${productId}/photo/${encodeURIComponent(file)}`
/** Địa chỉ xem file của video (clip, final, khung QC), có hỗ trợ tua. */
export const bwVideoFileUrl = (videoId: string, path: string) =>
  `/api${B}/videos/${videoId}/file?path=${encodeURIComponent(path)}`
export const bwIsVideoFile = (path: string) => /\.(mp4|webm|mov|m4v)$/i.test(path)

// ---------------------------------------------------------------- Sản phẩm

export const useProducts = () =>
  useQuery({ queryKey: PRODUCTS_KEY, queryFn: () => api<{ products: BwProduct[] }>(`${B}/products`).then((r) => r.products) })

export function useSaveProduct() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: BwProductInput | BwProductPatch }) =>
      (id
        ? api<{ product: BwProduct }>(`${B}/products/${id}`, { method: 'PATCH', body: JSON.stringify(input) })
        : api<{ product: BwProduct }>(`${B}/products`, { method: 'POST', body: JSON.stringify(input) })
      ).then((r) => r.product),
    onSettled: () => void qc.invalidateQueries({ queryKey: PRODUCTS_KEY }),
  })
}

export function useDeleteProduct() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api<{ ok: true }>(`${B}/products/${id}`, { method: 'DELETE' }),
    onSettled: () => void qc.invalidateQueries({ queryKey: BW_KEY }),
  })
}

export function useSeedProducts() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api<{ created: string[]; skipped: string[] }>(`${B}/seed`, { method: 'POST' }),
    onSettled: () => void qc.invalidateQueries({ queryKey: PRODUCTS_KEY }),
  })
}

/** Tải ảnh thô lên (PUT body = bytes ảnh); không dùng helper api vì nó ép Content-Type JSON. */
async function putPhoto(productId: string, colorId: string, file: File, role: BwPhotoRole, label: string): Promise<BwProduct> {
  const q = new URLSearchParams({ role })
  if (label.trim()) q.set('label', label.trim())
  const res = await fetch(`/api${B}/products/${productId}/photos/${encodeURIComponent(colorId)}?${q}`, {
    method: 'PUT',
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
    body: file,
  })
  const body = (await res.json().catch(() => null)) as { product?: BwProduct; error?: string } | null
  if (!res.ok || !body?.product) throw new ApiError(res.status, body?.error ?? `HTTP ${res.status}`)
  return body.product
}

export function useUploadPhoto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (a: { productId: string; colorId: string; file: File; role: BwPhotoRole; label: string }) =>
      putPhoto(a.productId, a.colorId, a.file, a.role, a.label),
    onSettled: () => void qc.invalidateQueries({ queryKey: BW_KEY }),
  })
}

export function useDeletePhoto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (a: { productId: string; colorId: string; file: string }) =>
      api<{ product: BwProduct }>(`${B}/products/${a.productId}/photos/${encodeURIComponent(a.colorId)}/${encodeURIComponent(a.file)}`, { method: 'DELETE' }).then((r) => r.product),
    onSettled: () => void qc.invalidateQueries({ queryKey: BW_KEY }),
  })
}

/** Khối khoá sản phẩm đầy đủ cho một màu (đã thế {{COLORWAY}}). `version` đổi khi sản phẩm đổi để tải lại. */
export const useLock = (productId: string | null, colorId: string | null, version: string) =>
  useQuery({
    queryKey: [...BW_KEY, 'lock', productId, colorId, version],
    queryFn: () => api<{ text: string }>(`${B}/products/${productId}/lock/${encodeURIComponent(colorId ?? '')}`).then((r) => r.text),
    enabled: !!productId && !!colorId,
    retry: false,
  })

// ---------------------------------------------------------------- Video

export const useVideos = (productId?: string) =>
  useQuery({
    queryKey: [...VIDEOS_KEY, productId ?? 'all'],
    queryFn: () => api<{ videos: BwVideo[] }>(`${B}/videos${productId ? `?productId=${productId}` : ''}`).then((r) => r.videos),
    // Có video đang chạy bước clip/dựng/QC thì tự làm mới để thấy tiến độ.
    refetchInterval: (q) => ((q.state.data ?? []).some((v) => ['clips', 'edit', 'qc'].includes(v.status)) ? 8000 : false),
  })

export function useCreateVideo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: BwVideoInput) =>
      api<{ video: BwVideo }>(`${B}/videos`, { method: 'POST', body: JSON.stringify(input) }).then((r) => r.video),
    onSettled: () => void qc.invalidateQueries({ queryKey: VIDEOS_KEY }),
  })
}

export function usePatchVideo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: BwVideoPatch }) =>
      api<{ video: BwVideo }>(`${B}/videos/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }).then((r) => r.video),
    onSettled: () => void qc.invalidateQueries({ queryKey: VIDEOS_KEY }),
  })
}

export function useDeleteVideo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api<{ ok: true }>(`${B}/videos/${id}`, { method: 'DELETE' }),
    onSettled: () => void qc.invalidateQueries({ queryKey: VIDEOS_KEY }),
  })
}

export function useLint() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (a: { text?: string; videoId?: string; productId?: string }) =>
      api<BwLintResult>(`${B}/lint`, { method: 'POST', body: JSON.stringify(a) }),
    onSettled: () => void qc.invalidateQueries({ queryKey: VIDEOS_KEY }),
  })
}

// ---------------------------------------------------------------- Đội bot

export const useTeam = () =>
  useQuery({ queryKey: TEAM_KEY, queryFn: () => api<BwTeamStatus>(`${B}/team`) })

export function useSetupTeam() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api<BwTeamStatus>(`${B}/team/setup`, { method: 'POST' }),
    onSuccess: (data) => qc.setQueryData(TEAM_KEY, data),
    onSettled: () => void qc.invalidateQueries({ queryKey: TEAM_KEY }),
  })
}

/** Giao việc cho một vai (bot GenBot). Làm mới video và đội để thấy việc gần nhất. */
export function useAskTeam() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (a: Omit<BwAsk, 'note'> & { note?: string }) =>
      api<{ task: AgentTask }>(`${B}/team/ask`, { method: 'POST', body: JSON.stringify({ note: '', ...a }) }).then((r) => r.task),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: TEAM_KEY })
      void qc.invalidateQueries({ queryKey: VIDEOS_KEY })
    },
  })
}
