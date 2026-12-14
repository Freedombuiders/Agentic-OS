// Gọi /api/spa/appointments/* + hook TanStack Query cho màn Lịch hẹn.
// Thân lỗi của module spa là { error: { code, message, … } } chứ không phải { error: string },
// nên không dùng được helper api() chung — phải bóc tách riêng ở đây.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  SpaAppointment,
  SpaAppointmentBoard,
  SpaAppointmentCreateResult,
  SpaAppointmentInput,
  SpaAppointmentListResult,
  SpaAppointmentPatch,
  SpaApptClash,
  SpaApptOrderResult,
  SpaApptStatus,
  SpaSlotResult,
} from '@aios/shared'
import { handleAuthResponse } from '@/lib/auth'

/** Dịch vụ thiếu thời lượng, kèm theo lỗi 422 service_duration. */
export interface SpaMissingDurationService {
  id: string
  code: string | null
  name: string
  duration_min: number
}

/** Lỗi API của module spa, giữ nguyên mã và phần thân phụ (clashes, services).
 *  Viết trường tường minh vì tsconfig của web bật erasableSyntaxOnly (không dùng parameter property). */
export class SpaApiError extends Error {
  readonly status: number
  readonly code: string
  readonly clashes?: SpaApptClash[]
  readonly services?: SpaMissingDurationService[]

  constructor(
    status: number,
    code: string,
    message: string,
    clashes?: SpaApptClash[],
    services?: SpaMissingDurationService[],
  ) {
    super(message)
    this.status = status
    this.code = code
    this.clashes = clashes
    this.services = services
  }
}

async function spaFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/spa${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (!res.ok) {
    await handleAuthResponse(res)
    const body = (await res.json().catch(() => null)) as
      | { error?: { code?: string; message?: string; clashes?: SpaApptClash[]; services?: SpaMissingDurationService[] } | string }
      | null
    const e = typeof body?.error === 'string' ? { message: body.error } : (body?.error ?? {})
    throw new SpaApiError(res.status, e.code ?? 'server', e.message ?? `HTTP ${res.status}`, e.clashes, e.services)
  }
  return (await res.json()) as T
}

const qs = (p: Record<string, string | number | boolean | undefined | null>): string => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null && v !== '' && v !== false) q.set(k, String(v))
  const s = q.toString()
  return s ? `?${s}` : ''
}
const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
})

export const spaApptKeys = {
  all: ['spa', 'appointments'] as const,
  board: (date: string) => ['spa', 'appointments', 'board', date] as const,
  list: (q: unknown) => ['spa', 'appointments', 'list', q] as const,
  slots: (q: unknown) => ['spa', 'appointments', 'slots', q] as const,
  catalog: (kind: string) => ['spa', 'catalog', kind] as const,
}

// ---------- đọc ----------

export function useApptBoard(date: string) {
  return useQuery({
    queryKey: spaApptKeys.board(date),
    queryFn: () => spaFetch<SpaAppointmentBoard>(`/appointments/board${qs({ date })}`),
  })
}

export interface ApptListFilters {
  from?: string
  to?: string
  staff_id?: string
  status?: string
  kind?: string
  q?: string
  unassigned?: boolean
  page?: number
  size?: number
}

export function useApptList(filters: ApptListFilters, enabled = true) {
  return useQuery({
    queryKey: spaApptKeys.list(filters),
    queryFn: () => spaFetch<SpaAppointmentListResult>(`/appointments${qs({ ...filters })}`),
    enabled,
  })
}

export function useApptSlots(serviceIds: string[], date: string, enabled: boolean) {
  const key = { service_ids: serviceIds.join(','), date }
  return useQuery({
    queryKey: spaApptKeys.slots(key),
    queryFn: () => spaFetch<SpaSlotResult>(`/appointments/slots${qs(key)}`),
    enabled: enabled && serviceIds.length > 0 && !!date,
    retry: false,
  })
}

// ---------- danh mục dùng cho panel tạo/sửa ----------
// Ba lát cắt dưới do agent khác làm; shape trả về có thể là mảng hoặc { items }.
// Bóc tách mềm để màn lịch không vỡ khi họ đổi vỏ response.

const rows = <T,>(r: unknown): T[] => {
  if (Array.isArray(r)) return r as T[]
  const items = (r as { items?: unknown } | null)?.items
  return Array.isArray(items) ? (items as T[]) : []
}

/**
 * Lấy đủ mọi trang của một danh mục. Server chặn size tối đa 200 (gửi 500 là bị 400),
 * nên đi từng trang 200 tới khi đủ `total`; trần 25 trang để không lặp mãi nếu server trả sai.
 */
async function allPages<T>(path: string): Promise<T[]> {
  const out: T[] = []
  for (let page = 1; page <= 25; page++) {
    const r = await spaFetch<unknown>(`${path}?size=200&page=${page}`)
    const batch = rows<T>(r)
    out.push(...batch)
    const total = (r as { total?: unknown } | null)?.total
    if (Array.isArray(r) || batch.length < 200 || typeof total !== 'number' || out.length >= total) break
  }
  return out
}

export interface ApptServiceOption {
  id: string
  code?: string | null
  name: string
  duration_min: number
  price?: number
}
export interface ApptStaffOption {
  id: string
  code?: string | null
  full_name: string
}
export interface ApptCustomerOption {
  id: string
  code?: string | null
  full_name: string
  phone?: string | null
}

export function useApptServices() {
  return useQuery({
    queryKey: spaApptKeys.catalog('services'),
    queryFn: () => allPages<ApptServiceOption>('/services'),
    retry: false,
  })
}

export function useApptStaff() {
  return useQuery({
    queryKey: spaApptKeys.catalog('staff'),
    queryFn: async () => rows<ApptStaffOption>(await spaFetch<unknown>('/staff?size=200')),
    retry: false,
  })
}

export function useApptCustomers(q: string) {
  return useQuery({
    queryKey: spaApptKeys.catalog(`customers:${q}`),
    queryFn: async () => rows<ApptCustomerOption>(await spaFetch<unknown>(`/customers${qs({ q, size: 20 })}`)),
    retry: false,
  })
}

// ---------- ghi ----------

/** Làm mới cả nhánh ['spa','appointments'] sau mỗi lần ghi. */
function useInvalidate() {
  const qc = useQueryClient()
  return () => void qc.invalidateQueries({ queryKey: spaApptKeys.all })
}

export function useCreateAppt() {
  const done = useInvalidate()
  return useMutation({
    mutationFn: (input: SpaAppointmentInput) =>
      spaFetch<SpaAppointmentCreateResult>('/appointments', json('POST', input)),
    onSuccess: done,
  })
}

export function useUpdateAppt() {
  const done = useInvalidate()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: SpaAppointmentPatch }) =>
      spaFetch<SpaAppointment>(`/appointments/${id}`, json('PATCH', patch)),
    onSuccess: done,
  })
}

export function useApptStatus() {
  const done = useInvalidate()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: SpaApptStatus }) =>
      spaFetch<SpaAppointment>(`/appointments/${id}/status`, json('POST', { status })),
    onSuccess: done,
  })
}

export function useAssignAppt() {
  const done = useInvalidate()
  return useMutation({
    mutationFn: ({ id, staffIds }: { id: string; staffIds: string[] }) =>
      spaFetch<SpaAppointment>(`/appointments/${id}/assign`, json('POST', { staff_ids: staffIds })),
    onSuccess: done,
  })
}

export function useRemindAppt() {
  const done = useInvalidate()
  return useMutation({
    mutationFn: ({ id, sent, remindSms }: { id: string; sent?: boolean; remindSms?: boolean }) =>
      spaFetch<SpaAppointment>(`/appointments/${id}/remind`, json('POST', { sent, remind_sms: remindSms })),
    onSuccess: done,
  })
}

export function useCreateOrderFromAppt() {
  const done = useInvalidate()
  return useMutation({
    mutationFn: (id: string) => spaFetch<SpaApptOrderResult>(`/appointments/${id}/create-order`, json('POST')),
    onSuccess: done,
  })
}
