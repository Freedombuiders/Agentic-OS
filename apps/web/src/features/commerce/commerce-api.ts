// [BW] Gọi /api/commerce + hook react-query cho màn Bán hàng.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type {
  ComChannel,
  ComChannelId,
  ComChannelSave,
  ComCsvResult,
  ComInventoryRow,
  ComOrder,
  ComOrderList,
  ComOrderPatch,
  ComSku,
  ComStockAdjust,
  ComSummary,
  ComSyncLog,
} from '@aios/shared'
import { ApiError, api } from '@/lib/api'

const json = (method: string, body?: unknown): RequestInit => ({ method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })

export interface OrderFilter { channel?: string; status?: string; q?: string; limit?: number; offset?: number; contactId?: number }

export const commerceApi = {
  summary: () => api<ComSummary>('/commerce/summary'),
  orders: (f: OrderFilter) => {
    const q = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]))
    return api<ComOrderList>(`/commerce/orders?${q}`)
  },
  order: (id: number) => api<ComOrder>(`/commerce/orders/${id}`),
  patchOrder: (id: number, p: ComOrderPatch) => api<ComOrder>(`/commerce/orders/${id}`, json('PATCH', p)),
  inventory: () => api<{ rows: ComInventoryRow[] }>('/commerce/inventory'),
  adjust: (a: ComStockAdjust) => api<ComSku>('/commerce/inventory/adjust', json('POST', a)),
  patchSku: (sku: string, p: { reorderPoint?: number; priceVnd?: number; active?: boolean }) => api<ComSku>(`/commerce/skus/${encodeURIComponent(sku)}`, json('PATCH', p)),
  channels: () => api<{ items: ComChannel[]; log: ComSyncLog[] }>('/commerce/channels'),
  saveChannel: (id: ComChannelId, b: ComChannelSave) => api<ComChannel>(`/commerce/channels/${id}`, json('PUT', b)),
  disconnect: (id: ComChannelId) => api<ComChannel>(`/commerce/channels/${id}`, json('DELETE')),
  test: (id: ComChannelId) => api<{ ok: boolean; shopName?: string; error?: string }>(`/commerce/channels/${id}/test`, json('POST')),
  sync: (id: ComChannelId) => api<ComSyncLog>(`/commerce/channels/${id}/sync`, json('POST')),
  importCsv: (channelId: ComChannelId, csv: string) => api<ComCsvResult>('/commerce/import/csv', json('POST', { channelId, csv })),
  seedDemo: () => api<{ orders: number }>('/commerce/demo', json('POST')),
  clearDemo: () => api<{ orders: number; contacts: number }>('/commerce/demo', json('DELETE')),
}

export const comKeys = {
  all: ['commerce'] as const,
  summary: ['commerce', 'summary'] as const,
  orders: (f: OrderFilter) => ['commerce', 'orders', f] as const,
  order: (id: number) => ['commerce', 'order', id] as const,
  inventory: ['commerce', 'inventory'] as const,
  channels: ['commerce', 'channels'] as const,
}

export const errText = (e: unknown) => (e instanceof ApiError || e instanceof Error ? e.message : 'Lỗi')

export const useComSummary = () => useQuery({ queryKey: comKeys.summary, queryFn: commerceApi.summary, refetchInterval: 60_000 })
export const useOrders = (f: OrderFilter) => useQuery({ queryKey: comKeys.orders(f), queryFn: () => commerceApi.orders(f), placeholderData: (prev) => prev })
export const useOrder = (id: number | null) => useQuery({ queryKey: comKeys.order(id ?? 0), queryFn: () => commerceApi.order(id!), enabled: !!id })
export const useInventory = () => useQuery({ queryKey: comKeys.inventory, queryFn: commerceApi.inventory })
export const useChannels = () => useQuery({ queryKey: comKeys.channels, queryFn: commerceApi.channels, refetchInterval: 30_000 })

/** Mutation làm mới toàn bộ dữ liệu bán hàng khi xong; lỗi hiện toast. */
export function useComMutation<A, R>(fn: (a: A) => Promise<R>, onDone?: (r: R) => void) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: comKeys.all })
      onDone?.(r)
    },
    onError: (e) => toast.error(errText(e)),
  })
}
