import { Link } from 'react-router'
import { useLocale } from '@/lib/i18n'
import { botCityI18n } from '@/i18n/bot-city'
import { Avatar } from './bot-city-page'
import { ago, type BotState, type BotStatus } from './model'
import { cn } from '@/lib/utils'

const COLS: { id: BotStatus; dot: string }[] = [
  { id: 'waiting', dot: 'bg-amber-500' },
  { id: 'working', dot: 'bg-violet-500' },
  { id: 'done', dot: 'bg-emerald-500' },
  { id: 'idle', dot: 'bg-muted-foreground/40' },
]

export function BoardView({ states, onSelect }: { states: BotState[]; onSelect: (id: string) => void }) {
  const locale = useLocale()
  const t = botCityI18n.useT()
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] items-start gap-3">
      {COLS.map((c) => {
        const items = states.filter((s) => s.status === c.id)
        return (
          <section key={c.id} className="flex flex-col gap-2.5 rounded-[14px] border bg-inner p-3">
            <div className="flex items-center gap-2 px-0.5 pb-1 text-[13px] font-semibold">
              <span className={cn('size-2 rounded-full', c.dot)} />{t(`status.${c.id}`)}
              <span className="ml-auto text-[12px] font-normal text-muted-foreground">{items.length}</span>
            </div>
            {items.length === 0 && <p className="px-0.5 text-[12.5px] text-muted-foreground">{t('board.empty')}</p>}
            {items.map((s) => (
              <div key={s.bot.id} className="flex flex-col gap-2 rounded-[10px] border bg-card p-3 shadow-xs">
                <button type="button" onClick={() => onSelect(s.bot.id)} className="flex items-center gap-2 text-left">
                  <Avatar bot={s.bot} size={24} />
                  <span className="truncate text-[13px] font-semibold">{s.bot.name}</span>
                </button>
                {s.current ? (
                  <Link to={`/runs/${s.current.id}`} className="rounded-md bg-muted px-2 py-1.5 text-[12px] hover:bg-accent">
                    <span className="block truncate font-medium">{s.current.kind}{s.current.note ? ` · ${s.current.note}` : ''}</span>
                    <span className="text-[11.5px] text-muted-foreground">{ago(s.current.updatedAt, locale)}</span>
                  </Link>
                ) : (
                  <span className="text-[12px] text-muted-foreground">{s.bot.section ?? t('board.lobby')}</span>
                )}
              </div>
            ))}
          </section>
        )
      })}
    </div>
  )
}
