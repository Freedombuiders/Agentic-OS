// Gọi /api/spa/... cho catalog bằng TanStack Query.
// Không dùng helper @/lib/api vì module spa trả lỗi dạng { error: { code, message, field } }.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  SpaBrand,
  SpaCatalogTermInput,
  SpaCommissionRule,
  SpaCommissionRuleInput,
  SpaProduct,
  SpaProductCategory,
  SpaProductCost,
  SpaProductInput,
  SpaProductListResult,
  SpaProductPatch,
  SpaService,
  SpaServiceCategory,
  SpaServiceConsumable,
  SpaServiceConsumableInput,
  SpaServiceInput,
  SpaServiceListResult,
  SpaServicePatch,
} from '@aios/shared'

export class SpaApiError extends Error {
  status: number
  code: string
  field?: string
  usedCount?: number

  constructor(status: number, code: string, message: string, field?: string, usedCount?: number) {
    super(message)
    this.status = status
    this.code = code
    this.field = field
    this.usedCount = usedCount
  }
}

export const spaForbidden = (e: unknown): boolean => e instanceof SpaApiError && e.status === 403

async function spaApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/spa${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  const body = (await res.json().catch(() => null)) as
    | (T & { error?: { code?: string; message?: string; field?: string; used_count?: number } })
    | null
  if (!res.ok) {
    const e = body?.error
    throw new SpaApiError(res.status, e?.code ?? 'http', e?.message ?? `HTTP ${res.status}`, e?.field, e?.used_count)
  }
  return body as T
}

/** Bỏ khoá rỗng để không gửi `?q=` thừa lên server. */
function qs(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === '' || v === false) continue
    sp.set(k, v === true ? '1' : String(v))
  }
  const s = sp.toString()
  return s ? `?${s}` : ''
}

export const SPA_CATALOG_KEY = ['spa', 'catalog'] as const
const servicesKey = (q: SpaServiceFilters) => [...SPA_CATALOG_KEY, 'services', q] as const
const productsKey = (q: SpaProductFilters) => [...SPA_CATALOG_KEY, 'products', q] as const

// ---------- dịch vụ ----------

export interface SpaServiceFilters {
  q?: string
  category_id?: string
  status?: 'active' | 'blocked'
  needs_duration?: boolean
  no_category?: boolean
  page?: number
  size?: number
}

export const useSpaServices = (f: SpaServiceFilters) =>
  useQuery({
    queryKey: servicesKey(f),
    queryFn: () => spaApi<SpaServiceListResult>(`/services${qs({ ...f, page: f.page ?? 1, size: f.size ?? 100 })}`),
  })

export function useSaveSpaService() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: SpaServiceInput | SpaServicePatch }) =>
      id
        ? spaApi<SpaService>(`/services/${id}`, { method: 'PATCH', body: JSON.stringify(input) })
        : spaApi<SpaService>('/services', { method: 'POST', body: JSON.stringify(input) }),
    onSettled: () => void qc.invalidateQueries({ queryKey: SPA_CATALOG_KEY }),
  })
}

/** Lưu hàng loạt thời lượng: mỗi dòng một PATCH, báo lại số dòng hỏng để người nhập sửa tiếp. */
export function useSaveSpaDurations() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (rows: { id: string; duration_min: number }[]) => {
      const results = await Promise.allSettled(
        rows.map((r) =>
          spaApi<SpaService>(`/services/${r.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ duration_min: r.duration_min }),
          }),
        ),
      )
      const failed = results.filter((r) => r.status === 'rejected').length
      return { saved: rows.length - failed, failed }
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: SPA_CATALOG_KEY }),
  })
}

export const useSpaServiceCommission = (serviceId?: string) =>
  useQuery({
    queryKey: [...SPA_CATALOG_KEY, 'commission', serviceId],
    enabled: !!serviceId,
    queryFn: () => spaApi<{ items: SpaCommissionRule[] }>(`/services/${serviceId}/commission`).then((r) => r.items),
  })

export function useSaveSpaCommission() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ serviceId, rules }: { serviceId: string; rules: SpaCommissionRuleInput[] }) =>
      spaApi<{ items: SpaCommissionRule[] }>(`/services/${serviceId}/commission`, {
        method: 'PUT',
        body: JSON.stringify({ rules }),
      }).then((r) => r.items),
    onSettled: () => void qc.invalidateQueries({ queryKey: SPA_CATALOG_KEY }),
  })
}

export const useSpaConsumables = (serviceId?: string) =>
  useQuery({
    queryKey: [...SPA_CATALOG_KEY, 'consumables', serviceId],
    enabled: !!serviceId,
    queryFn: () => spaApi<{ items: SpaServiceConsumable[] }>(`/services/${serviceId}/consumables`).then((r) => r.items),
  })

export function useSaveSpaConsumables() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ serviceId, items }: { serviceId: string; items: SpaServiceConsumableInput[] }) =>
      spaApi<{ items: SpaServiceConsumable[] }>(`/services/${serviceId}/consumables`, {
        method: 'PUT',
        body: JSON.stringify({ items }),
      }).then((r) => r.items),
    onSettled: () => void qc.invalidateQueries({ queryKey: SPA_CATALOG_KEY }),
  })
}

// ---------- sản phẩm ----------

export interface SpaProductFilters {
  q?: string
  kind?: 'ban' | 'tieu_hao' | 'thuoc'
  brand_id?: string
  category_id?: string
  status?: 'active' | 'blocked'
  negative_only?: boolean
  page?: number
  size?: number
}

export const useSpaProducts = (f: SpaProductFilters) =>
  useQuery({
    queryKey: productsKey(f),
    queryFn: () => spaApi<SpaProductListResult>(`/products${qs({ ...f, page: f.page ?? 1, size: f.size ?? 100 })}`),
  })

export function useSaveSpaProduct() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: SpaProductInput | SpaProductPatch }) =>
      id
        ? spaApi<SpaProduct>(`/products/${id}`, { method: 'PATCH', body: JSON.stringify(input) })
        : spaApi<SpaProduct>('/products', { method: 'POST', body: JSON.stringify(input) }),
    onSettled: () => void qc.invalidateQueries({ queryKey: SPA_CATALOG_KEY }),
  })
}

/**
 * Giá nhập là dữ liệu nhạy cảm nên chỉ gọi khi người dùng bấm "hiện giá nhập".
 * Không có quyền thì server trả 403, web giữ nguyên **** chứ không đoán.
 */
export const useSpaProductCost = (id: string | null) =>
  useQuery({
    queryKey: [...SPA_CATALOG_KEY, 'cost', id],
    enabled: !!id,
    retry: false,
    staleTime: 60_000,
    queryFn: () => spaApi<SpaProductCost>(`/products/${id}/cost`),
  })

// ---------- danh mục & nhãn hiệu ----------

export const useSpaServiceCategories = () =>
  useQuery({
    queryKey: [...SPA_CATALOG_KEY, 'cat', 'service'],
    queryFn: () => spaApi<{ items: SpaServiceCategory[] }>('/categories/service').then((r) => r.items),
  })

export const useSpaProductCategories = () =>
  useQuery({
    queryKey: [...SPA_CATALOG_KEY, 'cat', 'product'],
    queryFn: () => spaApi<{ items: SpaProductCategory[] }>('/categories/product').then((r) => r.items),
  })

export const useSpaBrands = () =>
  useQuery({
    queryKey: [...SPA_CATALOG_KEY, 'brands'],
    queryFn: () => spaApi<{ items: SpaBrand[] }>('/brands').then((r) => r.items),
  })

export function useSaveSpaTerm(path: '/categories/service' | '/categories/product' | '/brands') {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: SpaCatalogTermInput }) =>
      id
        ? spaApi(`${path}/${id}`, { method: 'PATCH', body: JSON.stringify(input) })
        : spaApi(path, { method: 'POST', body: JSON.stringify(input) }),
    onSettled: () => void qc.invalidateQueries({ queryKey: SPA_CATALOG_KEY }),
  })
}
