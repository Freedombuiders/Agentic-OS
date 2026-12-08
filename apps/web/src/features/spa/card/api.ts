// Gọi /api/spa/* cho lát cắt thẻ liệu trình + hook TanStack Query.
// Ghi xong luôn làm mới cả nhánh ['spa','card'] vì trừ buổi đụng tới cả đơn hàng lẫn báo cáo.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type {
  SpaCardDetail,
  SpaCardExtendInput,
  SpaCardList,
  SpaCardListQuery,
  SpaCardUnusedValue,
  SpaCardUsage,
  SpaCardUseInput,
  SpaCardUseResult,
  SpaCard,
} from '@aios/shared'
import { ApiError, api } from '@/lib/api'
import { spaCardI18n } from '@/i18n/spa-card'

const qs = (p: Record<string, string | number | undefined | null>): string => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  const s = q.toString()
  return s ? `?${s}` : ''
}
const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

export const spaCardKeys = {
  all: ['spa', 'card'] as const,
  list: (q: SpaCardListQuery) => ['spa', 'card', 'list', q] as const,
  detail: (id: string) => ['spa', 'card', 'detail', id] as const,
  unused: ['spa', 'card', 'unused-value'] as const,
  staff: ['spa', 'card', 'staff'] as const,
}

export function useSpaCards(q: SpaCardListQuery) {
  return useQuery({
    queryKey: spaCardKeys.list(q),
    queryFn: () =>
      api<SpaCardList>(
        `/spa/cards${qs({
          q: q.q,
          customer_id: q.customer_id,
          status: q.status,
          remaining: q.remaining,
          sort: q.sort,
          page: q.page,
          size: q.size,
        })}`,
      ),
  })
}

export function useSpaCard(id: string | undefined) {
  return useQuery({
    queryKey: spaCardKeys.detail(id ?? ''),
    queryFn: () => api<SpaCardDetail>(`/spa/cards/${id}`),
    enabled: !!id,
  })
}

export function useSpaUnusedValue() {
  return useQuery({ queryKey: spaCardKeys.unused, queryFn: () => api<SpaCardUnusedValue>('/spa/cards/unused-value') })
}

export interface SpaStaffOption {
  id: string
  full_name: string
}

/**
 * Danh sách KTV để chọn khi trừ buổi. Endpoint thuộc lát cắt đội ngũ; nếu chưa có hoặc
 * tài khoản không đủ quyền thì trả mảng rỗng và form sẽ cho nhập tay mã nhân viên.
 */
export function useSpaStaff() {
  return useQuery({
    queryKey: spaCardKeys.staff,
    retry: false,
    queryFn: async (): Promise<SpaStaffOption[]> => {
      try {
        const res = await api<{ items?: SpaStaffOption[] } | SpaStaffOption[]>('/spa/staff')
        const items = Array.isArray(res) ? res : (res.items ?? [])
        return items.filter((s) => !!s?.id)
      } catch {
        return []
      }
    },
  })
}

/** Báo lỗi theo đúng thông điệp server trả về — 409 là lý do nghiệp vụ, không phải lỗi hệ thống. */
function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message
  if (e instanceof Error && e.message) return e.message
  return spaCardI18n.t('error.generic')
}

function useSpaCardMutation<TVars, TData>(fn: (v: TVars) => Promise<TData>, success: (d: TData) => string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (d) => {
      void qc.invalidateQueries({ queryKey: spaCardKeys.all })
      toast.success(success(d))
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
}

export function useUseSession(cardId: string) {
  return useSpaCardMutation<SpaCardUseInput, SpaCardUseResult>(
    (body) => api<SpaCardUseResult>(`/spa/cards/${cardId}/use`, post(body)),
    (d) => spaCardI18n.t('use.done', { code: d.order_code }),
  )
}

export function useVoidSession(cardId: string) {
  return useSpaCardMutation<{ usageId: string; reason: string }, SpaCardUsage>(
    ({ usageId, reason }) => api<SpaCardUsage>(`/spa/cards/${cardId}/usages/${usageId}/void`, post({ reason })),
    () => spaCardI18n.t('void.done'),
  )
}

export function useExtendCard(cardId: string) {
  return useSpaCardMutation<SpaCardExtendInput, SpaCard>(
    (body) => api<SpaCard>(`/spa/cards/${cardId}/extend`, post(body)),
    () => spaCardI18n.t('extend.done'),
  )
}

export function useRevokeCard(cardId: string) {
  return useSpaCardMutation<{ reason: string }, SpaCard>(
    (body) => api<SpaCard>(`/spa/cards/${cardId}/revoke`, post(body)),
    () => spaCardI18n.t('revoke.done'),
  )
}
