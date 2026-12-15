import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import type { GenbotBot } from '@/features/genbot/bots-api'
import { teamId, teams } from './architecture-data'

/** The structure and office views share the same team URLs and membership rules. */
export function useBotTeam(allBots: GenbotBot[] | undefined) {
  const [params, setParams] = useSearchParams()
  const selected = teams.find((g) => g.id === params.get('team'))
  const bots = useMemo(() => {
    if (!allBots) return []
    return selected ? allBots.filter((b) => teamId(b) === selected.id) : allBots
  }, [allBots, selected])
  function select(id: string) {
    const next = new URLSearchParams(params)
    if (id) next.set('team', id)
    else next.delete('team')
    setParams(next)
  }
  return { allBots, bots, selected, select }
}
