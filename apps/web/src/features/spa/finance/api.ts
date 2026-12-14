// Lenxy SMP — gọi /api/spa/* cho thu chi và báo cáo. Ghi xong thì làm mới cả nhánh ['spa'].
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type {
  SpaCardReport,
  SpaCashEntry,
  SpaCashEntryInput,
  SpaCashList,
  SpaCommissionReport,
  SpaCustomerReport,
  SpaDebtReport,
  SpaMarketingReport,
  SpaProductReport,
  SpaRevenueReport,
  SpaServiceReport,
} from '@aios/shared'
import { handleAuthResponse } from '@/lib/auth'

const B = '/api/spa'

export class SpaApiError extends Error {
  // Khai báo tường minh thay cho parameter property: dự án bật `erasableSyntaxOnly`,
  // cú pháp `constructor(public status: number)` không biên dịch được.
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/**
 * Module spa trả lỗi dạng `{ error: { code, message } }` nên không dùng chung được
 * `@/lib/api` (nó đọc `error` như chuỗi). Giữ nguyên thông điệp tiếng Việt của server.
 */
export async function spaApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${B}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } })
  if (!res.ok) {
    await handleAuthResponse(res)
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } | string } | null
    const msg = typeof body?.error === 'string' ? body.error : (body?.error?.message ?? `HTTP ${res.status}`)
    throw new SpaApiError(res.status, msg)
  }
  return (await res.json()) as T
}

export const spaQs = (p: Record<string, string | number | boolean | undefined | null>): string => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null && v !== '' && v !== false) q.set(k, String(v))
  const s = q.toString()
  return s ? `?${s}` : ''
}

export const spaErrMsg = (e: unknown): string => (e instanceof Error ? e.message : 'Lỗi không xác định.')

export interface SpaPeriod {
  from: string
  to: string
}

export interface SpaCashFilters extends SpaPeriod {
  kind?: 'thu' | 'chi'
  method?: string
  category_id?: string
  q?: string
}

export const useSpaCash = (f: SpaCashFilters) =>
  useQuery({
    queryKey: ['spa', 'cash', f],
    queryFn: () => spaApi<SpaCashList>(`/cash${spaQs({ ...f })}`),
    placeholderData: (prev) => prev,
  })

export function useSpaCreateCash() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: SpaCashEntryInput) => spaApi<SpaCashEntry>('/cash', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['spa'] }),
    onError: (e) => toast.error(spaErrMsg(e)),
  })
}

export const useSpaRevenue = (p: SpaPeriod) =>
  useQuery({ queryKey: ['spa', 'reports', 'revenue', p], queryFn: () => spaApi<SpaRevenueReport>(`/reports/revenue${spaQs({ ...p })}`), placeholderData: (prev) => prev })

export const useSpaDebt = (p: SpaPeriod) =>
  useQuery({ queryKey: ['spa', 'reports', 'debt', p], queryFn: () => spaApi<SpaDebtReport>(`/reports/debt${spaQs({ ...p })}`), placeholderData: (prev) => prev })

export const useSpaServiceReport = (p: SpaPeriod) =>
  useQuery({ queryKey: ['spa', 'reports', 'service', p], queryFn: () => spaApi<SpaServiceReport>(`/reports/service${spaQs({ ...p })}`) })

export const useSpaProductReport = (p: SpaPeriod) =>
  useQuery({ queryKey: ['spa', 'reports', 'product', p], queryFn: () => spaApi<SpaProductReport>(`/reports/product${spaQs({ ...p })}`) })

export const useSpaCommissionReport = (p: SpaPeriod & { staff_id?: string }) =>
  useQuery({ queryKey: ['spa', 'reports', 'commission', p], queryFn: () => spaApi<SpaCommissionReport>(`/reports/commission${spaQs({ ...p })}`) })

export const useSpaCustomerReport = (p: SpaPeriod) =>
  useQuery({ queryKey: ['spa', 'reports', 'customer', p], queryFn: () => spaApi<SpaCustomerReport>(`/reports/customer${spaQs({ ...p })}`) })

export const useSpaMarketingReport = (p: SpaPeriod) =>
  useQuery({
    queryKey: ['spa', 'reports', 'marketing', p],
    queryFn: () => spaApi<SpaMarketingReport>(`/reports/marketing${spaQs({ ...p })}`),
    placeholderData: (prev) => prev,
  })

export const useSpaCardReport = (p: SpaPeriod) =>
  useQuery({ queryKey: ['spa', 'reports', 'cards', p], queryFn: () => spaApi<SpaCardReport>(`/reports/cards${spaQs({ ...p })}`), placeholderData: (prev) => prev })
