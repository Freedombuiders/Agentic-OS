// Tóm tắt trạng thái toàn hệ thống dùng chung cho menu trái, thanh trên và Hub.
// Chỉ đếm những gì thật sự đã nối: Zalo, các kết nối MCP, tài khoản Composio (theo dịch vụ), Google Flow.
import { useQuery } from '@tanstack/react-query'
import type { AgentTaskStats, ConnectionsOverview } from '@aios/shared'
import { api } from '@/lib/api'
import { shellI18n } from '@/i18n/shell'
import { useHealth } from '@/features/genbot/use-health'
import { useGenbotBots } from '@/features/genbot/bots-api'

export type ServiceState = 'ok' | 'warn' | 'off'

export interface ServiceRow {
  id: string
  name: string
  state: ServiceState
  /** Một dòng ngắn: "4 accounts", "93 tools", "Needs sign-in". */
  detail: string
  /** Màn để xử lý / xem thêm. */
  to: string
}

interface ZaloAccountLite { id: string; label: string; connection: string; needReply: number; unread: number }
interface ComposioAccount { id: string; toolkit: string; status: string; label: string }
interface FlowStatus { installed: boolean; running: boolean }

const TOOLKIT_NAMES: Record<string, string> = {
  facebook: 'Facebook', youtube: 'YouTube', instagram: 'Instagram', gmail: 'Gmail', linkedin: 'LinkedIn',
  metaads: 'Meta Ads', googleads: 'Google Ads', tiktok: 'TikTok', threads: 'Threads', twitter: 'X',
}
const TOOLKIT_UNIT: Record<string, 'channel' | 'inbox' | 'account'> = { youtube: 'channel', gmail: 'inbox', metaads: 'account', googleads: 'account' }

export const useZaloAccountsLite = () =>
  useQuery({ queryKey: ['zalo', 'accounts'], queryFn: () => api<{ accounts: ZaloAccountLite[] }>('/zalo/accounts'), refetchInterval: 30_000 })

export const useAgentTaskStats = () =>
  useQuery({ queryKey: ['agent-tasks', 'stats'], queryFn: () => api<{ stats: AgentTaskStats }>('/agent-tasks/stats'), refetchInterval: 15_000 })

export function useSystemSummary() {
  const t = shellI18n.useT()
  const health = useHealth()
  const bots = useGenbotBots()
  const zalo = useZaloAccountsLite()
  const tasks = useAgentTaskStats()
  const conns = useQuery({ queryKey: ['connections', 'list'], queryFn: () => api<ConnectionsOverview>('/connections'), refetchInterval: 30_000 })
  const composio = useQuery({
    queryKey: ['composio', 'accounts'], queryFn: () => api<{ accounts: ComposioAccount[] }>('/composio/accounts').then((r) => r.accounts), refetchInterval: 60_000, retry: false,
  })
  const flow = useQuery({ queryKey: ['flow', 'status'], queryFn: () => api<FlowStatus>('/flow/status'), refetchInterval: 30_000, retry: false })

  const countUnit = (n: number, unit: 'account' | 'channel' | 'inbox' | 'tool') => {
    if (unit === 'account') return t(n === 1 ? 'sys.accountOne' : 'sys.accountMany', { n })
    if (unit === 'channel') return t(n === 1 ? 'sys.channelOne' : 'sys.channelMany', { n })
    if (unit === 'inbox') return t(n === 1 ? 'sys.inboxOne' : 'sys.inboxMany', { n })
    return t(n === 1 ? 'sys.toolOne' : 'sys.toolMany', { n })
  }

  const services: ServiceRow[] = []

  const zAcc = zalo.data?.accounts ?? []
  if (zAcc.length) {
    const live = zAcc.filter((a) => a.connection === 'connected').length
    services.push({
      id: 'zalo', name: 'Zalo', to: '/care',
      state: live === zAcc.length ? 'ok' : live > 0 ? 'warn' : 'off',
      detail: live === zAcc.length ? countUnit(live, 'account') : t('sys.liveOf', { live, total: zAcc.length }),
    })
  }

  for (const c of conns.data?.connections ?? []) {
    if (!c.enabled) continue
    const ok = c.status === 'ok'
    services.push({
      id: `conn:${c.id}`, name: c.name, to: '/connections',
      state: ok ? 'ok' : c.status === 'needs_signin' ? 'off' : 'warn',
      detail: ok ? (c.toolCount ? countUnit(c.toolCount, 'tool') : t('sys.connected')) : c.status === 'needs_signin' ? t('sys.needsSignIn') : t('sys.checkIt'),
    })
  }

  const byToolkit = new Map<string, { active: number; expired: number }>()
  for (const a of composio.data ?? []) {
    const e = byToolkit.get(a.toolkit) ?? { active: 0, expired: 0 }
    if (a.status === 'ACTIVE') e.active++
    else e.expired++
    byToolkit.set(a.toolkit, e)
  }
  for (const [tk, e] of [...byToolkit.entries()].sort((a, b) => b[1].active - a[1].active)) {
    services.push({
      id: `composio:${tk}`, name: TOOLKIT_NAMES[tk] ?? tk, to: '/settings?tab=integrations',
      state: e.active > 0 ? 'ok' : 'off',
      detail: e.active > 0 ? countUnit(e.active, TOOLKIT_UNIT[tk] ?? 'account') : t('sys.expired'),
    })
  }

  if (flow.data?.installed) {
    services.push({
      id: 'flow', name: 'Google Flow', to: '/studio?tab=flow',
      state: flow.data.running ? 'ok' : 'off', detail: flow.data.running ? t('sys.running') : t('sys.stopped'),
    })
  }

  const connected = services.filter((s) => s.state !== 'off').length
  const genbotOk = !!health.data?.genbot.reachable
  const zaloNeedReply = zAcc.reduce((n, a) => n + (a.needReply || 0), 0)

  return {
    loading: health.isLoading || conns.isLoading,
    services,
    connected,
    total: services.length,
    genbot: { ok: genbotOk, checking: health.isLoading, serverDown: health.isError, bots: bots.data?.length ?? 0, botList: bots.data ?? [] },
    zalo: { accounts: zAcc, needReply: zaloNeedReply },
    tasks: tasks.data?.stats ?? { running: 0, needsApproval: 0, failed: 0, doneToday: 0, total: 0, queued: 0, reviewTotal: 0 } as AgentTaskStats,
    needsAttention: services.filter((s) => s.state !== 'ok'),
  }
}
