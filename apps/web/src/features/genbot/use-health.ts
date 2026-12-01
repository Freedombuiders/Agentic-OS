import { useQuery } from '@tanstack/react-query'
import { api, type HealthResponse } from '@/lib/api'

export function useHealth() {
  return useQuery({ queryKey: ['health'], queryFn: () => api<HealthResponse>('/health'), refetchInterval: 15_000 })
}
