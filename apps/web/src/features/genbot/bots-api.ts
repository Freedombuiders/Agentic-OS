import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'

/** Bot lấy thẳng từ GenBot (GET /api/genbot/bots), kèm trạng thái liên kết với AIOS. */
export interface GenbotBot {
  id: string
  name: string
  title?: string
  description: string
  avatarUrl: string | null
  color: string | null
  section: string | null
  model?: string
  instanceId?: string
  driverKind?: string
  providerName?: string
  modelLabel?: string
  linked: boolean
  /** id hàng bảng bots của AIOS (dùng để ghép CSKH); null khi chưa liên kết. */
  linkedId: string | null
  botApi: 'on' | 'off' | 'unknown'
}

export const useGenbotBots = (refetchInterval: number | false = false) => useQuery({ refetchInterval, queryKey: ['genbot', 'bots'], queryFn: () => api<GenbotBot[]>('/genbot/bots'), retry: false })

/** Liên kết bot; ném ApiError có message từ server. Lỗi KEY_EXISTS thì server trả 409. */
export const linkGenbotBot = (id: string, replaceKey = false) =>
  api<{ id: string; name: string }>(`/genbot/bots/${encodeURIComponent(id)}/link`, { method: 'POST', body: JSON.stringify({ replaceKey }) })
