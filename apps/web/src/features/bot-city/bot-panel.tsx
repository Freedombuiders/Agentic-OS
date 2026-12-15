import { Link } from 'react-router'
import { MessageCircle, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useLocale } from '@/lib/i18n'
import { hubI18n } from '@/i18n/hub'
import { botCityI18n } from '@/i18n/bot-city'
import { Avatar } from './bot-city-page'
import { BRAIN_BADGE, BRAIN_DOT, formatBotBrain } from './brain'
import { ago, type BotState } from './model'

export function BotPanel({ state, onClose, onChat }: { state: BotState; onClose: () => void; onChat: () => void }) {
  const locale = useLocale()
  const t = botCityI18n.useT()
  const tr = hubI18n.useT()
  const { bot } = state
  const brain = formatBotBrain(bot)
  return (
    <section className="rounded-[14px] border bg-card p-4 shadow-xs">
      <div className="flex items-start gap-3">
        <Avatar bot={bot} size={38} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold">{bot.name}</h3>
          <p className="text-[12px] text-muted-foreground">{t(`status.${state.status}`)}{state.department ? ` · ${state.department}` : ''}</p>
          {state.roleTitle && <p className="text-xs">{state.roleTitle}</p>}
          {state.manager && <p className="text-xs text-muted-foreground">{tr('arch.reportsTo', { name: state.manager })}</p>}
          {brain && (
            <span
              title={brain.fullLabel}
              className={cn('mt-1 inline-flex max-w-full items-center gap-1 truncate rounded-full px-2 py-0.5 text-[10.5px]', BRAIN_BADGE[brain.tone])}
            >
              <span className={cn('size-1.5 shrink-0 rounded-full', BRAIN_DOT[brain.tone])} />
              <span className="font-semibold">{brain.engine}</span>
              {brain.model && <span className="truncate opacity-75">· {brain.model}</span>}
            </span>
          )}
        </div>
        <button type="button" aria-label={t('panel.close')} onClick={onClose} className="rounded-md p-1 text-muted-foreground hover:bg-muted"><X className="size-4" /></button>
      </div>
      {bot.description && <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">{bot.description}</p>}
      <h4 className="mb-2 mt-4 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">{t('panel.recentRuns')}</h4>
      {state.tasks.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">{t('panel.noRuns')}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {state.tasks.slice(0, 6).map((task) => (
            <li key={task.id}>
              <Link to={`/runs/${task.id}`} className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-[12.5px] hover:bg-muted">
                <span className="truncate">{task.kind}{task.note ? ` · ${task.note}` : ''}</span>
                <span className="flex-none text-[11.5px] text-muted-foreground">{t(`taskStatus.${task.status}`)} · {ago(task.updatedAt, locale)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Button className="mt-4 w-full" onClick={onChat}><MessageCircle />{t('panel.chatWith', { name: bot.name })}</Button>
    </section>
  )
}
