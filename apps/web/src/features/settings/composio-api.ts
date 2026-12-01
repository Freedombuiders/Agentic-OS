import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ComposioAccount, ComposioConnection, ComposioConnectResult, ComposioConnectStatus } from '@aios/shared'
import { api } from '@/lib/api'

export function useComposioConnection() {
  return useQuery({ queryKey: ['composio', 'connection'], queryFn: () => api<{ connection: ComposioConnection }>('/composio/connection').then((r) => r.connection) })
}
export function useComposioAccounts(enabled: boolean) {
  return useQuery({
    queryKey: ['composio', 'accounts'], enabled, retry: false,
    queryFn: () => api<{ accounts: ComposioAccount[] }>('/composio/accounts').then((r) => r.accounts),
  })
}
export function useSaveComposioKey() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (apiKey: string) => api<{ connection: ComposioConnection }>('/composio/connection', { method: 'PUT', body: JSON.stringify({ apiKey }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['composio'] }),
  })
}
export function useDeleteComposioKey() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api<{ connection: ComposioConnection }>('/composio/connection', { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['composio'] }),
  })
}

export function useStartComposioConnect() {
  return useMutation({
    mutationFn: (toolkit: string) => api<ComposioConnectResult>('/composio/connect', { method: 'POST', body: JSON.stringify({ toolkit }) }),
  })
}
export function fetchComposioConnectStatus(id: string) {
  return api<ComposioConnectStatus>(`/composio/connect/${encodeURIComponent(id)}`)
}
export function useDisconnectComposioAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api<{ ok: true }>(`/composio/accounts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['composio', 'accounts'] }),
  })
}
