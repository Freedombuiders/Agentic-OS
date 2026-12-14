// Gọi /api/spa/customers* + hook TanStack Query. Mọi màn khách hàng của Lenxy SMP dùng file này.
// Khác @/lib/api ở một chỗ: module spa trả lỗi dạng { error: { code, message, field } }
// (xem 03-api-spec.md), nên cần bộ đọc lỗi riêng để form tô đỏ đúng ô.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type {
  SpaCustomer,
  SpaCustomerGroup,
  SpaCustomerInput,
  SpaCustomerListItem,
  SpaCustomerListQuery,
  SpaCustomerMergeResult,
  SpaCustomerOverview,
  SpaCustomerPatch,
  SpaCustomerSource,
  SpaList,
  SpaMedicalRecord,
  SpaMedicalRecordInput,
  SpaPhoneCheck,
  SpaPhoto,
  SpaTag,
  SpaTimelineItem,
} from '@aios/shared'

/** Lỗi có mã + tên ô, để màn hình đặt thông báo ngay dưới ô sai. */
export class SpaApiError extends Error {
  readonly status: number
  readonly code: string
  readonly field?: string
  /** Hồ sơ đang giữ số điện thoại trùng, server gửi kèm lỗi 409. */
  readonly customer?: SpaCustomer

  constructor(status: number, code: string, message: string, field?: string, customer?: SpaCustomer) {
    super(message)
    this.status = status
    this.code = code
    this.field = field
    this.customer = customer
  }
}

const qs = (p: Record<string, string | number | boolean | null | undefined>) => {
  const s = new URLSearchParams()
  for (const [k, v] of Object.entries(p)) {
    if (v === undefined || v === null || v === '' || v === false) continue
    s.set(k, String(v))
  }
  const out = s.toString()
  return out ? `?${out}` : ''
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/spa${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as
      | { error?: { code?: string; message?: string; field?: string; customer?: SpaCustomer } | string }
      | null
    const e = typeof body?.error === 'string' ? { message: body.error } : (body?.error ?? {})
    throw new SpaApiError(res.status, e.code ?? 'http_error', e.message ?? `HTTP ${res.status}`, e.field, e.customer)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
})

export interface SpaCustomerMeta {
  groups: SpaCustomerGroup[]
  sources: SpaCustomerSource[]
  tags: SpaTag[]
  staff: { id: string; full_name: string; code: string }[]
  revisit_days: number
}

export const spaCustomerApi = {
  meta: () => call<SpaCustomerMeta>('/customer-meta'),
  list: (p: SpaCustomerListQuery = {}) => call<SpaList<SpaCustomerListItem>>(`/customers${qs(p as unknown as Record<string, string | number | boolean | undefined>)}`),
  get: (id: string) => call<SpaCustomer>(`/customers/${id}`),
  overview: (id: string) => call<SpaCustomerOverview>(`/customers/${id}/overview`),
  timeline: (id: string, page = 1, size = 30) => call<SpaList<SpaTimelineItem>>(`/customers/${id}/timeline${qs({ page, size })}`),
  create: (b: SpaCustomerInput) => call<SpaCustomer>('/customers', json('POST', b)),
  update: (id: string, b: SpaCustomerPatch) => call<SpaCustomer>(`/customers/${id}`, json('PATCH', b)),
  checkPhone: (phone: string, excludeId?: string) => call<SpaPhoneCheck>(`/customers/check-phone${qs({ phone, exclude_id: excludeId })}`),
  merge: (keep_id: string, merge_id: string) => call<SpaCustomerMergeResult>('/customers/merge', json('POST', { keep_id, merge_id })),
  medical: (id: string) => call<SpaMedicalRecord>(`/customers/${id}/medical`),
  saveMedical: (id: string, b: SpaMedicalRecordInput) => call<SpaMedicalRecord>(`/customers/${id}/medical`, json('PUT', b)),
  photos: (id: string) => call<SpaPhoto[]>(`/customers/${id}/photos`),
}

// ---------- hook ----------

const KEY = ['spa', 'customer'] as const

export function useSpaCustomerMeta() {
  return useQuery({ queryKey: [...KEY, 'meta'], queryFn: spaCustomerApi.meta, staleTime: 5 * 60_000 })
}

export function useSpaCustomers(p: SpaCustomerListQuery) {
  return useQuery({
    queryKey: [...KEY, 'list', p],
    queryFn: () => spaCustomerApi.list(p),
    placeholderData: (prev) => prev, // giữ bảng cũ khi đổi trang, khỏi nhấp nháy
  })
}

export function useSpaCustomerOverview(id: string | undefined) {
  return useQuery({
    queryKey: [...KEY, 'overview', id],
    queryFn: () => spaCustomerApi.overview(id!),
    enabled: !!id,
  })
}

export function useSpaCustomerTimeline(id: string | undefined, page = 1, size = 30) {
  return useQuery({
    queryKey: [...KEY, 'timeline', id, page, size],
    queryFn: () => spaCustomerApi.timeline(id!, page, size),
    enabled: !!id,
  })
}

export function useSpaMedical(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [...KEY, 'medical', id],
    queryFn: () => spaCustomerApi.medical(id!),
    enabled: !!id && enabled,
    retry: false, // 403 vì thiếu quyền thì đừng thử lại
  })
}

/** Làm mới mọi truy vấn của lát cắt khách hàng sau khi ghi. */
function useInvalidate() {
  const qc = useQueryClient()
  return () => void qc.invalidateQueries({ queryKey: KEY })
}

export function useCreateSpaCustomer() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (b: SpaCustomerInput) => spaCustomerApi.create(b),
    onSuccess: invalidate,
  })
}

export function useUpdateSpaCustomer(id: string) {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (b: SpaCustomerPatch) => spaCustomerApi.update(id, b),
    onSuccess: invalidate,
  })
}

export function useSaveSpaMedical(id: string) {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (b: SpaMedicalRecordInput) => spaCustomerApi.saveMedical(id, b),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  })
}
