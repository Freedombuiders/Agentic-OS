import { Link } from 'react-router'
import { Loader2, MessageSquare } from 'lucide-react'
import { kaneI18n } from '@/i18n/kane'
import { useLocale } from '@/lib/i18n'
import { fmtDateTime, useKaneTask } from './kane-api'
import { Chip } from './kane-ui'

/** Dải trạng thái việc giao bot mới nhất (bot, trạng thái, link luồng GenBot). Không có việc thì không hiện. */
export function TaskStrip({ kind }: { kind: 'kane-formats' | 'kane-ideas' }) {
  const t = kaneI18n.useT()
  const locale = useLocale()
  const q = useKaneTask(kind)
  const task = q.data
  if (!task) return null
  const q2 = new URLSearchParams({ bot: task.genbotBotId })
  if (task.thread) q2.set('thread', task.thread)
  const tone = task.status === 'error' ? 'warn' : task.status === 'done' ? 'ok' : 'info'
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-[14px] border bg-card px-3 py-2 text-sm" role="status">
      {task.status === 'sent' || task.status === 'queued' ? <Loader2 className="size-4 animate-spin text-primary" aria-hidden /> : null}
      <span className="font-medium">{t(kind === 'kane-formats' ? 'task.formatsLabel' : 'task.ideasLabel')}</span>
      <Chip tone={tone}>{t(`task.status.${task.status}`)}</Chip>
      <span className="text-xs text-muted-foreground">{t('task.meta', { bot: task.botName, time: fmtDateTime(task.createdAt, locale) })}</span>
      {task.error ? <span className="text-xs text-destructive">{task.error}</span> : null}
      {task.thread ? (
        <Link to={`/genbot?${q2.toString()}`} className="ml-auto inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline"><MessageSquare className="size-3.5" /> {t('task.openChat')}</Link>
      ) : null}
    </div>
  )
}
