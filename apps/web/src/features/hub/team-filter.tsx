import { hubI18n } from '@/i18n/hub'
import { cn } from '@/lib/utils'
import { teamId, teams } from './architecture-data'
import type { useBotTeam } from './use-bot-team'

export function TeamFilter({ team, onChange }: { team: ReturnType<typeof useBotTeam>; onChange: (id: string) => void }) {
  const tr = hubI18n.useT()
  const { allBots, selected, select } = team
  return (
    <div role="group" aria-label={tr('arch.teamFilter')} className="flex flex-wrap items-center gap-1 rounded-[10px] border bg-muted p-[3px] text-[12px]">
      {[{ id: '', label: tr('tpl.region.all') }, ...teams].map(({ id, label }) => {
        const count = id ? allBots?.filter((b) => teamId(b) === id).length : allBots?.length
        const active = (selected?.id ?? '') === id
        if (id && !active && !count) return null
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            className={cn('flex h-6 items-center gap-1.5 rounded-[7px] px-2 font-medium', active ? 'bg-card shadow-xs' : 'text-muted-foreground hover:text-foreground')}
            onClick={() => { select(id); onChange(id) }}
          >
            {label} <span className="tabular-nums text-muted-foreground">{count ?? '—'}</span>
          </button>
        )
      })}
    </div>
  )
}
