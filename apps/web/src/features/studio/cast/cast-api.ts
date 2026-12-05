// Thư viện nhân vật: gọi /api/cast bằng react-query. Mọi thao tác ghi đều làm mới danh sách.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CastCharacter, CastInput } from '@aios/shared'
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
