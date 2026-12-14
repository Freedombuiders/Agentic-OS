// Gọi /api/spa/bots + hook react-query cho màn Đội bot AI.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { AgentTask, SpaBotAsk, SpaBotRole, SpaBotSettings, SpaBotSettingsPatch, SpaBotTeam } from '@aios/shared'
import { SpaApiError } from '../team/api'

async function botApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/spa${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } })
  const body = (await res.json().catch(() => null)) as unknown
  if (!res.ok) {
    const e = (body as { error?: { code?: string; message?: string } } | null)?.error
    throw new SpaApiError(res.status, e?.message ?? `HTTP ${res.status}`, e?.code ?? 'error')
  }
  return body as T
}

const KEY = ['spa', 'bots'] as const
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e))

export const useSpaBotTeam = () => useQuery({ queryKey: KEY, queryFn: () => botApi<SpaBotTeam>('/bots'), refetchInterval: 20000 })

function useBotMutation<V, R>(fn: (v: V) => Promise<R>, onOk?: (r: R) => void) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: KEY })
      onOk?.(r)
    },
    onError: (e) => toast.error(errMsg(e)),
  })
}

export const useSetupTeam = (onOk: (t: SpaBotTeam) => void) =>
  useBotMutation(() => botApi<SpaBotTeam>('/bots/setup', { method: 'POST' }), onOk)

export const useSaveBotSettings = (onOk: (s: SpaBotSettings) => void) =>
  useBotMutation((p: SpaBotSettingsPatch) => botApi<SpaBotSettings>('/bots/settings', { method: 'PATCH', body: JSON.stringify(p) }), onOk)

export const useAskBot = (onOk: () => void) =>
  useBotMutation((a: SpaBotAsk) => botApi<{ task: AgentTask }>('/bots/ask', { method: 'POST', body: JSON.stringify(a) }), onOk)

export const useToggleRoutine = (onOk: (on: boolean) => void) =>
  useBotMutation(
    async ({ role, on }: { role: SpaBotRole; on: boolean }) => {
      await botApi(`/bots/${role}/routine`, { method: on ? 'POST' : 'DELETE' })
      return on
    },
    onOk,
  )
