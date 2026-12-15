import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  Connection, ConnectionCall, ConnectionCreateInput, ConnectionSaveResult, ConnectionTool, ConnectionUpdateInput,
  ConnectionsOverview, ConnectorTemplate, ProbeResult,
} from '@aios/shared'
import { api } from '@/lib/api'

const J = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

export const connApi = {
  catalog: () => api<{ connectors: ConnectorTemplate[] }>('/connections/catalog'),
  list: () => api<ConnectionsOverview>('/connections'),
  tools: (id: string) => api<{ tools: ConnectionTool[] }>(`/connections/${id}/tools`),
  calls: (id: string) => api<{ calls: ConnectionCall[] }>(`/connections/${id}/calls`),
  probe: (url: string, key?: string) => api<ProbeResult>('/connections/probe', J({ url, ...(key ? { key } : {}) })),
  create: (input: ConnectionCreateInput) => api<ConnectionSaveResult>('/connections', J(input)),
  update: (id: string, input: ConnectionUpdateInput) =>
    api<{ connection: Connection }>(`/connections/${id}`, { method: 'PATCH', body: JSON.stringify(input) }),
  remove: (id: string) => api<unknown>(`/connections/${id}`, { method: 'DELETE' }),
  test: (id: string) => api<{ connection: Connection; message: string }>(`/connections/${id}/test`, { method: 'POST', body: '{}' }),
  testEmail: (id: string, to: string) => api<{ ok: true }>(`/connections/${id}/test-email`, J({ to, requestId: crypto.randomUUID() })),
  signin: (id: string) => api<{ url: string }>(`/connections/${id}/signin`, J({ redirectBase: window.location.origin })),
}

export function useCatalog() {
  return useQuery({ queryKey: ['connections', 'catalog'], queryFn: connApi.catalog, staleTime: 5 * 60_000 })
}

/** fast = đang chờ cửa sổ đăng nhập: hỏi lại mỗi 2 giây. */
export function useConnections(fast = false) {
  return useQuery({ queryKey: ['connections', 'list'], queryFn: connApi.list, refetchInterval: fast ? 2000 : 30_000 })
}

export function useConnectionTools(id: string | null) {
  return useQuery({ queryKey: ['connections', 'tools', id], queryFn: () => connApi.tools(id!), enabled: !!id })
}

export function useConnectionCalls(id: string | null) {
  return useQuery({ queryKey: ['connections', 'calls', id], queryFn: () => connApi.calls(id!), enabled: !!id })
}

function useInvalidate() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['connections'] })
}

export function useProbe() {
  return useMutation({ mutationFn: (v: { url: string; key?: string }) => connApi.probe(v.url, v.key) })
}

export function useCreateConnection() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: (input: ConnectionCreateInput) => connApi.create({ ...input, redirectBase: window.location.origin }),
    onSuccess: inv,
  })
}

export function useUpdateConnection() {
  const inv = useInvalidate()
  return useMutation({ mutationFn: (v: { id: string; input: ConnectionUpdateInput }) => connApi.update(v.id, v.input), onSuccess: inv })
}

export function useRemoveConnection() {
  const inv = useInvalidate()
  return useMutation({ mutationFn: (id: string) => connApi.remove(id), onSuccess: inv })
}

export function useTestConnection() {
  const inv = useInvalidate()
  return useMutation({ mutationFn: (id: string) => connApi.test(id), onSuccess: inv })
}

export function useSignin() {
  return useMutation({ mutationFn: (id: string) => connApi.signin(id) })
}
