// Gọi /api/spa/staff, /api/spa/roles, /api/spa/permissions + hook react-query cho màn Đội ngũ và Nhóm quyền.
// Lát cắt spa trả lỗi dạng { error: { code, message, field } } nên không dùng chung api() của AIOS được.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  SpaPermissionTree,
  SpaRole,
  SpaRolePermissionsResult,
  SpaStaff,
  SpaStaffCommissionResult,
  SpaStaffDetail,
  SpaStaffInput,
} from '@aios/shared'

export class SpaApiError extends Error {
  // Viết tường minh, không dùng parameter property: apps/web bật erasableSyntaxOnly.
  readonly status: number
  readonly code: string
  readonly field?: string
  constructor(status: number, message: string, code = 'error', field?: string) {
    super(message)
    this.status = status
    this.code = code
    this.field = field
  }
}

async function spaApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/spa${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  const body = (await res.json().catch(() => null)) as unknown
  if (!res.ok) {
    const e = (body as { error?: { code?: string; message?: string; field?: string } } | null)?.error
    throw new SpaApiError(res.status, e?.message ?? `HTTP ${res.status}`, e?.code ?? 'error', e?.field)
  }
  return body as T
}

const qs = (p: Record<string, string | number | boolean | undefined>) => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== '' && v !== false) q.set(k, String(v))
  const s = q.toString()
  return s ? `?${s}` : ''
}

export interface StaffListResponse {
  items: SpaStaff[]
  total: number
  page: number
  size: number
  role_coverage: { id: string; name: string; kind: string; staff_count: number }[]
}

export interface StaffFilters {
  q?: string
  role_id?: string
  status?: 'active' | 'blocked'
  page?: number
  size?: number
}

export const useStaffList = (f: StaffFilters) =>
  useQuery({
    queryKey: ['spa', 'staff', f],
    queryFn: () => spaApi<StaffListResponse>(`/staff${qs({ ...f, size: f.size ?? 50 })}`),
  })

export const useStaff = (id: string | null) =>
  useQuery({
    queryKey: ['spa', 'staff', 'one', id],
    queryFn: () => spaApi<SpaStaffDetail>(`/staff/${id}`),
    enabled: !!id,
  })

export const useStaffCommissions = (id: string | null, from?: string, to?: string) =>
  useQuery({
    queryKey: ['spa', 'staff', 'commissions', id, from, to],
    queryFn: () => spaApi<SpaStaffCommissionResult>(`/staff/${id}/commissions${qs({ from, to })}`),
    enabled: !!id,
  })

export function useCreateStaff() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: SpaStaffInput) => spaApi<SpaStaffDetail>('/staff', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['spa', 'staff'] }),
  })
}

/** Huỷ liên kết Google của nhân viên (đăng xuất mọi phiên Google của người đó). */
export function useUnlinkGoogle() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => spaApi<{ ok: true }>(`/staff/${encodeURIComponent(id)}/google`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['spa', 'staff'] }),
  })
}

export function useUpdateStaff() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<SpaStaffInput> }) =>
      spaApi<SpaStaffDetail>(`/staff/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['spa', 'staff'] }),
  })
}

export const useRoles = () =>
  useQuery({ queryKey: ['spa', 'roles'], queryFn: () => spaApi<{ items: SpaRole[] }>('/roles') })

export const usePermissionTree = () =>
  useQuery({ queryKey: ['spa', 'permissions'], queryFn: () => spaApi<SpaPermissionTree>('/permissions') })

export function useSetRolePermissions() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ roleId, keys }: { roleId: string; keys: string[] }) =>
      spaApi<SpaRolePermissionsResult>(`/roles/${roleId}/permissions`, { method: 'PUT', body: JSON.stringify({ keys }) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['spa', 'permissions'] })
      void qc.invalidateQueries({ queryKey: ['spa', 'roles'] })
    },
  })
}
