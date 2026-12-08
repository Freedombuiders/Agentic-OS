// Gọi /api/spa cho lát cắt bán hàng.
// Server trả lỗi dạng { error: { code, message, field } } nên cần bộ đọc riêng,
// api() dùng chung của AIOS chỉ hiểu { error: string }.
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { handleAuthResponse } from '@/lib/auth'
import type { SpaCommission, SpaOrder, SpaPayMethod } from '@aios/shared'

export class SpaApiError extends Error {
  readonly status: number
  readonly code: string
  readonly field?: string
  constructor(status: number, code: string, message: string, field?: string) {
    super(message)
    this.status = status
    this.code = code
    this.field = field
  }
}

export async function spaApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/spa${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (!res.ok) {
    await handleAuthResponse(res)
    const body = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string; field?: string } | string } | null
    const err = body?.error
    if (typeof err === 'string') throw new SpaApiError(res.status, 'error', err)
    throw new SpaApiError(res.status, err?.code ?? 'error', err?.message ?? `HTTP ${res.status}`, err?.field)
  }
  return (await res.json()) as T
}

/** Mỗi lệnh ghi mang một Idempotency-Key: bấm hai lần không thu tiền hai lần. */
export function writeInit(body: unknown, method: 'POST' | 'PATCH' | 'DELETE' = 'POST'): RequestInit {
  return {
    method,
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify(body ?? {}),
  }
}

export interface SpaDebtBucketRow {
  key: '0-7' | '8-30' | '31-90' | '90+'
  orders: number
  debt: number
}
export interface SpaOrderListResponse {
  items: SpaOrder[]
  total: number
  page: number
  size: number
  debt_buckets: SpaDebtBucketRow[]
}

export interface SpaCustomerSnapshot {
  customer_id: string
  orders: number
  debt: number
  last_at: string | null
  spend: number
}

/** Mặt hàng rút gọn dùng chung cho 4 tab của POS. */
export interface SpaCatalogItem {
  id: string
  code?: string
  name: string
  price: number
  kind: 'dich_vu' | 'san_pham' | 'goi_lieu_trinh' | 'the_tra_truoc'
}

const ORDERS = ['spa', 'orders'] as const

export function useOrderList(params: Record<string, string | undefined>): UseQueryResult<SpaOrderListResponse> {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v)
  const search = qs.toString()
  return useQuery({
    queryKey: [...ORDERS, 'list', search],
    queryFn: () => spaApi<SpaOrderListResponse>(`/orders${search ? `?${search}` : ''}`),
  })
}

export function useOrder(id: string | undefined): UseQueryResult<SpaOrder> {
  return useQuery({
    queryKey: [...ORDERS, 'one', id],
    queryFn: () => spaApi<SpaOrder>(`/orders/${id}`),
    enabled: !!id,
  })
}

export function useOrderCommissions(id: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: [...ORDERS, 'commissions', id],
    queryFn: () => spaApi<{ items: SpaCommission[] }>(`/orders/${id}/commissions`),
    enabled: !!id && enabled,
  })
}

export interface SpaAuditRow {
  id: string
  entity: string
  entity_id: string
  action: string
  actor_id: string
  created_at: string
}

export function useOrderAudit(id: string | undefined) {
  return useQuery({
    queryKey: [...ORDERS, 'audit', id],
    queryFn: () => spaApi<{ items: SpaAuditRow[] }>(`/orders/${id}/audit`),
    enabled: !!id,
  })
}

export function useCustomerSnapshot(customerId: string | null) {
  return useQuery({
    queryKey: [...ORDERS, 'snapshot', customerId],
    queryFn: () => spaApi<SpaCustomerSnapshot>(`/orders/customer-snapshot?customer_id=${encodeURIComponent(customerId!)}`),
    enabled: !!customerId,
  })
}

/**
 * Danh mục hàng hoá cho POS. Bốn tab gọi bốn endpoint của lát cắt danh mục;
 * lát cắt đó chưa lên thì query lỗi và màn hình hiện trạng thái "chưa sẵn sàng"
 * kèm lối thoát "thêm dòng bằng tay" — thu ngân vẫn bán được.
 */
export function useCatalog(kind: SpaCatalogItem['kind'], q: string) {
  const path =
    kind === 'dich_vu' ? '/services' : kind === 'san_pham' ? '/products' : kind === 'goi_lieu_trinh' ? '/packages' : '/prepaid-values'
  return useQuery({
    queryKey: ['spa', 'catalog', kind, q],
    queryFn: async (): Promise<SpaCatalogItem[]> => {
      const qs = q ? `?q=${encodeURIComponent(q)}` : ''
      const raw = await spaApi<{ items?: Record<string, unknown>[] } | Record<string, unknown>[]>(`${path}${qs}`)
      const items = Array.isArray(raw) ? raw : (raw.items ?? [])
      return items.map((r) => ({
        id: String(r.id),
        code: r.code ? String(r.code) : undefined,
        name: String(r.name ?? ''),
        price: Number(r.sale_price && Number(r.sale_price) > 0 ? r.sale_price : (r.price ?? r.face_value ?? 0)),
        kind,
      }))
    },
    retry: false,
  })
}

/** Tìm khách theo tên/số điện thoại. Thuộc lát cắt khách hàng; chưa lên thì trả lỗi. */
export function useCustomerSearch(q: string) {
  return useQuery({
    queryKey: ['spa', 'customers', 'search', q],
    queryFn: async () => {
      const raw = await spaApi<{ items?: Record<string, unknown>[] } | Record<string, unknown>[]>(
        `/customers?q=${encodeURIComponent(q)}&size=10`,
      )
      const items = Array.isArray(raw) ? raw : (raw.items ?? [])
      return items.map((r) => ({ id: String(r.id), name: String(r.full_name ?? r.name ?? ''), phone: String(r.phone ?? '') }))
    },
    enabled: q.trim().length >= 2,
    retry: false,
  })
}

export interface SpaCardBrief {
  id: string
  code: string
  remaining: number | null
  name: string
}

/** Thẻ còn buổi của khách. Thuộc lát cắt thẻ; chưa lên thì hiện "chưa sẵn sàng". */
export function useCustomerCards(customerId: string | null) {
  return useQuery({
    queryKey: ['spa', 'cards', 'of', customerId],
    queryFn: async (): Promise<SpaCardBrief[]> => {
      const raw = await spaApi<{ items?: Record<string, unknown>[] } | Record<string, unknown>[]>(
        `/cards?customer_id=${encodeURIComponent(customerId!)}&status=active`,
      )
      const items = Array.isArray(raw) ? raw : (raw.items ?? [])
      return items.map((r) => ({
        id: String(r.id),
        code: String(r.code ?? ''),
        name: String(r.package_name ?? r.name ?? ''),
        remaining: r.remaining === undefined || r.remaining === null ? null : Number(r.remaining),
      }))
    },
    enabled: !!customerId,
    retry: false,
  })
}

/**
 * Danh sách KTV để gán cho từng dòng giỏ hàng. Thuộc lát cắt đội ngũ;
 * chưa lên thì trả mảng rỗng và ô chọn KTV tự ẩn đi.
 */
export function useStaffList() {
  return useQuery({
    queryKey: ['spa', 'staff', 'bookable'],
    queryFn: async (): Promise<{ id: string; name: string }[]> => {
      const raw = await spaApi<{ items?: Record<string, unknown>[] } | Record<string, unknown>[]>('/staff?status=active')
      const items = Array.isArray(raw) ? raw : (raw.items ?? [])
      return items.map((r) => ({ id: String(r.id), name: String(r.full_name ?? r.name ?? r.nickname ?? '') }))
    },
    retry: false,
    staleTime: 300_000,
  })
}

// ---------------------------------------------------------------- lệnh ghi

export function useInvalidateOrders() {
  const qc = useQueryClient()
  return (id?: string) => {
    void qc.invalidateQueries({ queryKey: ORDERS })
    if (id) void qc.invalidateQueries({ queryKey: [...ORDERS, 'one', id] })
  }
}

export interface CreateOrderBody {
  customer_id?: string
  walkin?: { name: string; phone?: string }
  lines: Record<string, unknown>[]
  discount_amount?: number
  discount_percent?: number
  service_charge_percent?: number
  vat_percent?: number
  note?: string
  payments?: { method: SpaPayMethod; amount: number }[]
  expect?: Record<string, number>
}

export function useCreateOrder() {
  const invalidate = useInvalidateOrders()
  return useMutation({
    mutationFn: (body: CreateOrderBody) => spaApi<{ order: SpaOrder }>('/orders', writeInit(body)),
    onSuccess: () => invalidate(),
  })
}

export function useAddPayment(orderId: string) {
  const invalidate = useInvalidateOrders()
  return useMutation({
    mutationFn: (body: { method: SpaPayMethod; amount: number; note?: string }) =>
      spaApi<SpaOrder>(`/orders/${orderId}/payments`, writeInit(body)),
    onSuccess: () => invalidate(orderId),
  })
}

export function useRefund(orderId: string) {
  const invalidate = useInvalidateOrders()
  return useMutation({
    mutationFn: (body: { method: SpaPayMethod; amount: number; reason: string }) =>
      spaApi<SpaOrder>(`/orders/${orderId}/refund`, writeInit(body)),
    onSuccess: () => invalidate(orderId),
  })
}

export function useReversePayment(orderId: string) {
  const invalidate = useInvalidateOrders()
  return useMutation({
    mutationFn: (body: { paymentId: string; reason: string }) =>
      spaApi<SpaOrder>(`/orders/${orderId}/payments/${body.paymentId}`, writeInit({ reason: body.reason }, 'DELETE')),
    onSuccess: () => invalidate(orderId),
  })
}

export function useCancelOrder(orderId: string) {
  const invalidate = useInvalidateOrders()
  return useMutation({
    mutationFn: (body: { reason: string }) => spaApi<SpaOrder>(`/orders/${orderId}/cancel`, writeInit(body)),
    onSuccess: () => invalidate(orderId),
  })
}

export function useSaveCommissions(orderId: string) {
  const invalidate = useInvalidateOrders()
  return useMutation({
    mutationFn: (items: { id: string; amount?: number; staff_id?: string; note?: string }[]) =>
      spaApi<{ items: SpaCommission[] }>(`/orders/${orderId}/commissions`, writeInit({ items }, 'PATCH')),
    onSuccess: () => invalidate(orderId),
  })
}
