// Lenxy SMP — gọi /api/spa/stock/*.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { SpaStockDoc, SpaStockDocInput, SpaStockList, SpaStockMove } from '@aios/shared'
import { spaApi, spaErrMsg, spaQs } from '../finance/api'

export interface SpaStockFilters {
  warehouse_id?: string
  negative_only?: boolean
  q?: string
}

export const useSpaStock = (f: SpaStockFilters) =>
  useQuery({
    queryKey: ['spa', 'stock', f],
    queryFn: () => spaApi<SpaStockList>(`/stock${spaQs({ ...f })}`),
    placeholderData: (prev) => prev,
  })

export const useSpaStockDocs = (warehouseId?: string) =>
  useQuery({ queryKey: ['spa', 'stock', 'docs', warehouseId ?? 'all'], queryFn: () => spaApi<SpaStockDoc[]>(`/stock/docs${spaQs({ warehouse_id: warehouseId, limit: 20 })}`) })

export const useSpaStockMoves = (productId?: string) =>
  useQuery({
    queryKey: ['spa', 'stock', 'moves', productId ?? 'all'],
    queryFn: () => spaApi<{ items: SpaStockMove[]; total: number }>(`/stock/moves${spaQs({ product_id: productId, limit: 50 })}`),
    enabled: !!productId,
  })

/** Mọi mutation kho đều làm mới cả nhánh ['spa'] vì tồn kho còn hiện ở trang tổng quan. */
function useSpaStockMutation<V, R>(fn: (v: V) => Promise<R>, okMessage?: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      if (okMessage) toast.success(okMessage)
      void qc.invalidateQueries({ queryKey: ['spa'] })
    },
    onError: (e) => toast.error(spaErrMsg(e)),
  })
}

export const useSpaCreateStockDoc = (okMessage?: string) =>
  useSpaStockMutation((input: SpaStockDocInput) => spaApi<SpaStockDoc>('/stock/docs', { method: 'POST', body: JSON.stringify(input) }), okMessage)

export const useSpaPostStockDoc = (okMessage?: string) =>
  useSpaStockMutation((id: string) => spaApi<SpaStockDoc>(`/stock/docs/${id}/post`, { method: 'POST' }), okMessage)

export const useSpaVoidStockDoc = () =>
  useSpaStockMutation((v: { id: string; reason?: string }) => spaApi<SpaStockDoc>(`/stock/docs/${v.id}/void`, { method: 'POST', body: JSON.stringify({ reason: v.reason ?? null }) }))
