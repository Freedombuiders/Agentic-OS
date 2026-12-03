import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RECORD_PATHS, type AgentTask, type BmcBot, type BmcHandoffBody, type BrainRecord, type BrainTreeNode, type RecordState } from '@aios/shared'
import { api, ApiError } from '@/lib/api'

export const FOLDER = 'chinh'
const e = encodeURIComponent

export const recordKey = (path: string) => ['business', 'record', FOLDER, path] as const
export const segmentsKey = ['business', 'segments'] as const

/** Đọc hồ sơ; 404 nghĩa là chưa có file (trả null để hiện trạng thái trống). */
async function getRecord<T>(path: string): Promise<BrainRecord<T> | null> {
  try {
    return await api<BrainRecord<T>>(`/brain/record?folder=${FOLDER}&path=${e(path)}`)
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

export const useRecord = <T,>(path: string | null) =>
  useQuery({ queryKey: recordKey(path ?? ''), queryFn: () => getRecord<T>(path!), enabled: !!path, retry: false })

export const saveRecord = <T,>(path: string, hash: string, data: T, state?: RecordState) =>
  api<BrainRecord<T>>('/brain/record', { method: 'PUT', body: JSON.stringify({ folderId: FOLDER, path, hash, data, state }) })

export const createRecord = <T,>(path: string, kind: 'bmc' | 'vpc', title: string, data: T) =>
  api<BrainRecord<T>>('/brain/record', { method: 'POST', body: JSON.stringify({ folderId: FOLDER, path, kind, title, data }) })

function flatten(nodes: BrainTreeNode[], out: BrainTreeNode[] = []) {
  for (const n of nodes) {
    if (n.type === 'file') out.push(n)
    if (n.children) flatten(n.children, out)
  }
  return out
}

/** Danh sách file phân khúc VPC: lọc .md trong thư mục vpcDir từ cây Kho. */
export const useSegments = () =>
  useQuery({
    queryKey: segmentsKey,
    queryFn: async () => {
      const r = await api<{ items: BrainTreeNode[] }>(`/brain/tree?folder=${FOLDER}`)
      const prefix = `${RECORD_PATHS.vpcDir}/`
      return flatten(r.items)
        .filter((n) => n.path.startsWith(prefix) && /\.md$/i.test(n.path) && !n.path.slice(prefix.length).includes('/'))
        .map((n) => ({ path: n.path, name: n.name.replace(/\.md$/i, '') }))
        .sort((a, b) => a.name.localeCompare(b.name))
    },
  })

export const useInvalidateSegments = () => {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: segmentsKey })
}

export const noteHref = (path: string) => `/brain?folder=${FOLDER}&note=${e(path)}`

// ── Bot BMC (GenBot "business-model") ──
export const botKey = ['business', 'bmc-bot'] as const
export const tasksKey = ['business', 'bmc-tasks'] as const

export const chatHref = (task: Pick<AgentTask, 'genbotBotId' | 'thread'>) =>
  task.thread ? `/genbot?bot=${e(task.genbotBotId)}&thread=${e(task.thread)}` : `/genbot?bot=${e(task.genbotBotId)}`

export const useBmcBot = () => useQuery({ queryKey: botKey, queryFn: () => api<BmcBot>('/business/bmc-bot'), retry: false })
export const useBmcTasks = () =>
  useQuery({ queryKey: tasksKey, queryFn: async () => (await api<{ items: AgentTask[] }>('/business/bmc/tasks')).items, retry: false, refetchInterval: 15000 })

export function useBotMutations() {
  const qc = useQueryClient()
  const done = (b: BmcBot) => qc.setQueryData(botKey, b)
  return {
    ensure: useMutation({ mutationFn: () => api<BmcBot>('/business/bmc-bot/ensure', { method: 'POST' }), onSuccess: done }),
    choose: useMutation({ mutationFn: (botId: string | null) => api<BmcBot>('/business/bmc-bot', { method: 'PUT', body: JSON.stringify({ botId }) }), onSuccess: done }),
  }
}

/** Giao việc cho bot; sau đó làm mới danh sách việc và (vài giây sau) hồ sơ để thấy bot vừa sửa. */
export function useHandoff() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: BmcHandoffBody) => api<AgentTask>('/business/bmc/handoff', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: tasksKey })
      for (const ms of [5000, 20000]) setTimeout(() => void qc.invalidateQueries({ queryKey: recordKey(RECORD_PATHS.bmc) }), ms)
    },
  })
}
