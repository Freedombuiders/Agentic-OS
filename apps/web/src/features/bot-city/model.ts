import type { AgentTask } from '@aios/shared'
import type { GenbotBot } from '@/features/genbot/bots-api'
import type { Locale } from '@/lib/i18n'
import { botCityI18n } from '@/i18n/bot-city'

export type BotStatus = 'working' | 'waiting' | 'done' | 'idle'

export interface BotState {
  bot: GenbotBot
  department?: string
  roleTitle?: string
  manager?: string
  status: BotStatus
  current: AgentTask | null
  tasks: AgentTask[]
  /** Luồng GenBot của việc đang làm / chờ duyệt (để mở thẳng chat đúng chỗ). */
  thread: string | null
  /** Mô tả ngắn việc đang làm, hiện trên đầu bot và trong khung chat. */
  activity: string | null
}

const isToday = (iso: string) => {
  const d = new Date(iso)
  const n = new Date()
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()
}

/** Trạng thái sống của bot lấy thẳng từ GenBot (server AIOS đọc SSE /api/events của GenBot). */
export interface BotLive {
  id: string
  status: 'working' | 'waiting' | 'idle'
  threadId: string | null
  title: string | null
  mainThreadId: string | null
  since: number | null
  lastActiveAt: number | null
}

/**
 * GenBot đang chạy thì trạng thái thật của GenBot quyết định (kể cả việc giao ngoài AIOS: chat trực tiếp, Zalo…);
 * việc AIOS giao chỉ dùng để biết tên việc. Mất kết nối GenBot thì quay về việc AIOS đã giao.
 */
export function buildBotStates(bots: GenbotBot[], tasks: AgentTask[], live?: Map<string, BotLive>): BotState[] {
  return bots.map((bot) => {
    const mine = tasks
      .filter((t) => t.genbotBotId === bot.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    const waiting = mine.find((t) => t.status === 'needs_approval')
    const working = mine.find((t) => t.status === 'sent')
    const done = mine.find((t) => t.status === 'done' && isToday(t.updatedAt))
    const l = live?.get(bot.id)
    if (l) {
      const byThread = l.threadId ? mine.find((t) => t.thread === l.threadId) : undefined
      // Creating or syncing a bot also updates its thread. Only a completed task confirms work done.
      const status: BotStatus = l.status !== 'idle' ? l.status : done ? 'done' : 'idle'
      const current = byThread ?? (status === 'done' ? done ?? null : null)
      const activity = status === 'working' || status === 'waiting' ? l.title ?? (byThread ? taskLabel(byThread) : null) : current ? taskLabel(current) : null
      return { bot, status, current, tasks: mine, thread: l.threadId ?? l.mainThreadId, activity }
    }
    const status: BotStatus = waiting ? 'waiting' : working ? 'working' : done ? 'done' : 'idle'
    const current = waiting ?? working ?? done ?? null
    return { bot, status, current, tasks: mine, thread: current?.thread ?? null, activity: current ? taskLabel(current) : null }
  })
}

export const ago = (iso: string, locale?: Locale) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return botCityI18n.t('time.justNow', undefined, locale)
  if (s < 3600) return botCityI18n.t('time.minAgo', { n: Math.floor(s / 60) }, locale)
  if (s < 86400) return botCityI18n.t('time.hourAgo', { n: Math.floor(s / 3600) }, locale)
  return botCityI18n.t('time.dayAgo', { n: Math.floor(s / 86400) }, locale)
}

export const taskLabel = (t: AgentTask) => (t.note ? `${t.kind} · ${t.note}` : t.kind).slice(0, 80)
