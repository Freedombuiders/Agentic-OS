import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { MemoryAddInput, MemoryOverview, MemorySaveResult, MemoryUpdateInput } from '@aios/shared'
import { api } from '@/lib/api'

const body = (method: string, b?: unknown): RequestInit => ({ method, body: b === undefined ? undefined : JSON.stringify(b) })

export const memoryApi = {
  overview: () => api<MemoryOverview>('/memory'),
  add: (b: MemoryAddInput) => api<MemorySaveResult>('/memory', body('POST', b)),
  update: (b: MemoryUpdateInput) => api<MemorySaveResult>('/memory', body('PATCH', b)),
  forget: (path: string) => api<MemorySaveResult>('/memory/forget', body('POST', { path })),
  undo: (id: number) => api<MemorySaveResult>(`/memory/events/${id}/undo`, body('POST', {})),
  settings: (learning: boolean) => api<MemoryOverview>('/memory/settings', body('PUT', { learning })),
}

export const memoryKey = ['memory'] as const

export const useMemory = () => useQuery({ queryKey: memoryKey, queryFn: memoryApi.overview })

function useMemoryMutation<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: memoryKey }) })
}

export const useAddMemory = () => useMemoryMutation(memoryApi.add)
export const useUpdateMemory = () => useMemoryMutation(memoryApi.update)
export const useForgetMemory = () => useMemoryMutation(memoryApi.forget)
export const useUndoMemory = () => useMemoryMutation(memoryApi.undo)
export const useMemorySettings = () => useMemoryMutation(memoryApi.settings)
