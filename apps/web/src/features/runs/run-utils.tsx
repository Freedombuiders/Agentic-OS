import { useQuery } from '@tanstack/react-query'
import type { AgentTask, AgentTaskKind, AgentTaskStatus } from '@aios/shared'
import { workspaceI18n } from '@/i18n/workspace'
import { api } from '@/lib/api'
import { getLocale, type Locale } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export type RunTask = AgentTask & { message?: string }

export const KIND_LABEL: Record<AgentTaskKind, string> = {
  'dream-clone': 'Clone a Dream 100 video',
  'studio-video': 'Make a video',
  'ugc-video': 'Make a UGC video',
  'ugc-hunt': 'Hunt products',
  'studio-setup': 'Set up Video Studio',
  'kane-produce': 'Produce content',
  'kane-review': 'Review content',
  'kane-publish': 'Publish content',
  'kane-formats': 'Find formats',
  'kane-ideas': 'Find ideas',
  jarvis: 'Jarvis job',
  'ke-toan': 'Accounting job',
  thumbnail: 'Make thumbnails',
  storyboard: 'Make a storyboard video',
  bluewind: 'Bluewind job',
  bmc: 'Build business model',
  'ads-review': 'Review ads',
  'spa-bot': 'Spa bot job',
}

export function kindLabel(kind: AgentTaskKind, locale: Locale = getLocale()): string {
  const key = `runs.kind.${kind}` as const
  const label = workspaceI18n.t(key, undefined, locale)
  // Loại việc do module khác ghi (chưa có bản dịch) thì hiện chính tên loại thay vì khoá thô.
  return label === key ? kind : label
}

export const STATUS_META: Record<AgentTaskStatus, { label: string; dot: string; pill: string }> = {
  queued: { label: 'Queued', dot: 'bg-sky-500', pill: 'bg-muted text-muted-foreground' },
  sent: { label: 'Running', dot: 'bg-emerald-500', pill: 'bg-ok text-ok-foreground' },
  needs_approval: { label: 'Waiting on you', dot: 'bg-amber-500', pill: 'bg-warn text-warn-foreground border-warn-border' },
  done: { label: 'Done', dot: 'bg-muted-foreground/50', pill: 'bg-muted text-muted-foreground' },
  error: { label: 'Failed', dot: 'bg-destructive', pill: 'bg-destructive/10 text-destructive' },
}

export function statusLabel(status: AgentTaskStatus, locale: Locale = getLocale()): string {
  return workspaceI18n.t(`runs.status.${status}`, undefined, locale)
}

export const runTitle = (t: AgentTask, locale: Locale = getLocale()) => {
  const k = kindLabel(t.kind, locale)
  return t.note ? `${k} · ${t.note.split('\n')[0].slice(0, 80)}` : k
}

export const chatUrl = (t: AgentTask) => {
  const q = new URLSearchParams({ bot: t.genbotBotId })
  if (t.thread) q.set('thread', t.thread)
  return `/genbot?${q.toString()}`
}

export function timeAgo(iso: string, locale: Locale = getLocale()): string {
  const s = Math.max(0, (Date.now() - new Date(iso.includes('T') || iso.endsWith('Z') ? iso : iso.replace(' ', 'T') + 'Z').getTime()) / 1000)
  if (s < 60) return workspaceI18n.t('runs.time.justNow', undefined, locale)
  if (s < 3600) return workspaceI18n.t('runs.time.minAgo', { n: Math.floor(s / 60) }, locale)
  if (s < 86400) return workspaceI18n.t('runs.time.hourAgo', { n: Math.floor(s / 3600) }, locale)
  return workspaceI18n.t('runs.time.dayAgo', { n: Math.floor(s / 86400) }, locale)
}

export const useRuns = () =>
  useQuery({ queryKey: ['agent-tasks', 'list'], queryFn: () => api<{ tasks: AgentTask[] }>('/agent-tasks?limit=500'), refetchInterval: 10_000 })

export function StatusDot({ status, className }: { status: AgentTaskStatus; className?: string }) {
  return <span className={cn('inline-block size-2 shrink-0 rounded-full', STATUS_META[status].dot, className)} />
}

export const card = 'rounded-[14px] border bg-card shadow-xs'
