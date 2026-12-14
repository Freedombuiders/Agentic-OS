// Báo cáo tình trạng theo buổi: gọi /api/spa/cards/:id/reports … + hook TanStack Query.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { SpaScalpZone, SpaSessionPhotoKind, SpaSessionReport, SpaSessionReportInput } from '@aios/shared'
import { ApiError } from '@/lib/api'
import { shrinkSpaImage } from '../catalog/api'
import { spaReportI18n } from '@/i18n/spa-report'

export const spaReportKeys = {
  card: (cardId: string) => ['spa', 'card', 'reports', cardId] as const,
}

/** fetch /api/spa…; lỗi server dạng { error: { message } } thành ApiError mang đúng câu tiếng Việt. */
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/spa${path}`, init)
  const body = (await res.json().catch(() => null)) as (T & { error?: { message?: string } }) | null
  if (!res.ok) throw new ApiError(res.status, body?.error?.message ?? `HTTP ${res.status}`)
  return body as T
}

export function useSpaCardReports(cardId: string | undefined) {
  return useQuery({
    queryKey: spaReportKeys.card(cardId ?? ''),
    enabled: !!cardId,
    queryFn: async () => (await call<{ items: SpaSessionReport[] }>(`/cards/${cardId}/reports`)).items,
  })
}

const errMsg = (e: unknown) => (e instanceof Error && e.message ? e.message : String(e))

/** Ghi kết quả về cache danh sách báo cáo của thẻ, không phải tải lại. */
function useStoreReport(cardId: string) {
  const qc = useQueryClient()
  return (r: SpaSessionReport) =>
    qc.setQueryData<SpaSessionReport[]>(spaReportKeys.card(cardId), (old) => {
      const list = old ?? []
      return list.some((x) => x.id === r.id) ? list.map((x) => (x.id === r.id ? r : x)) : [...list, r]
    })
}

export function useSaveSpaReport(cardId: string, orderId: string) {
  const store = useStoreReport(cardId)
  return useMutation({
    mutationFn: (body: SpaSessionReportInput) =>
      call<SpaSessionReport>(`/cards/${cardId}/visits/${orderId}/report`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    onSuccess: (r) => {
      store(r)
      toast.success(spaReportI18n.t('saved'))
    },
    onError: (e) => toast.error(errMsg(e)),
  })
}

export function useUploadSpaReportPhotos(cardId: string, orderId: string) {
  const store = useStoreReport(cardId)
  return useMutation({
    mutationFn: async (v: { kind: SpaSessionPhotoKind; zone: SpaScalpZone | null; files: File[] }) => {
      const fd = new FormData()
      fd.append('kind', v.kind)
      if (v.zone) fd.append('zone', v.zone)
      // Ảnh soi giữ độ nét cao hơn ảnh thường: chi tiết nang tóc là thứ cần so giữa các buổi.
      const max = v.kind === 'soi' ? 2400 : 1800
      for (const f of await Promise.all(v.files.map((f) => shrinkSpaImage(f, max)))) fd.append('files', f)
      // Không đặt Content-Type: trình duyệt tự ghi multipart kèm boundary.
      return call<SpaSessionReport>(`/cards/${cardId}/visits/${orderId}/report/photos`, { method: 'POST', body: fd })
    },
    onSuccess: store,
    onError: (e) => toast.error(errMsg(e)),
  })
}

export function useDeleteSpaReportPhoto(cardId: string) {
  const store = useStoreReport(cardId)
  return useMutation({
    mutationFn: (photoId: string) => call<SpaSessionReport>(`/cards/${cardId}/report-photos/${photoId}`, { method: 'DELETE' }),
    onSuccess: store,
    onError: (e) => toast.error(errMsg(e)),
  })
}
