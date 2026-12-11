import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { DopsWeekCell } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { dailyOpsI18n } from '@/i18n/daily-ops'
import { cn } from '@/lib/utils'
import { useDopsWeek } from './daily-ops-api'
import { BlockSkeleton, Panel, addDays, todayVn } from './parts'

function cellIcon(c: DopsWeekCell, today: string): { icon: string; tone: string } {
  if (c.status === 'off') return { icon: '🏖', tone: '' }
  if (c.status === 'done') return { icon: c.lateIn ? '⏰' : '✓', tone: c.lateIn ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400' }
  if (c.status === 'working' || c.status === 'blocked') return { icon: c.lateIn ? '⏰' : '◐', tone: 'text-sky-600 dark:text-sky-400' }
  if (!c.workday || c.date > today) return { icon: '–', tone: 'text-muted-foreground/50' }
  return { icon: '✗', tone: 'text-rose-600 dark:text-rose-400' }
}

export function WeekTab() {
  const t = dailyOpsI18n.useT()
  const [start, setStart] = useState<string | undefined>(undefined)
  const w = useDopsWeek(start)
  const today = todayVn()
  const pct = (n: number | null) => (n === null ? '–' : `${Math.round(n * 100)}%`)
  const wdKey = (d: string) => `wd.${new Date(`${d}T00:00:00Z`).getUTCDay()}` as 'wd.0'
  return (
    <Panel
      title={w.data ? `${w.data.dates[0]!.slice(8)}/${w.data.dates[0]!.slice(5, 7)} – ${w.data.dates[6]!.slice(8)}/${w.data.dates[6]!.slice(5, 7)}` : t('tab.week')}
      hint={t('week.legend')}
      action={
        <div className="flex gap-1">
          <Button size="sm" variant="outline" onClick={() => w.data && setStart(addDays(w.data.start, -7))}><ChevronLeft />{t('week.prev')}</Button>
          <Button size="sm" variant="outline" onClick={() => w.data && setStart(addDays(w.data.start, 7))}>{t('week.next')}<ChevronRight /></Button>
        </div>
      }
    >
      {!w.data ? (
        <BlockSkeleton />
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('week.person')}</TableHead>
                {w.data.dates.map((d) => (
                  <TableHead key={d} className={cn('text-center', d === today && 'text-foreground')}>{t(wdKey(d))} {d.slice(8)}</TableHead>
                ))}
                <TableHead className="text-right">{t('week.onTime')}</TableHead>
                <TableHead className="text-right">{t('week.doneRate')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {w.data.rows.map((r) => (
                <TableRow key={r.staffId}>
                  <TableCell>
                    <div className="text-sm font-medium">{r.name}</div>
                    <div className="text-[11px] text-muted-foreground">{r.team}</div>
                  </TableCell>
                  {r.cells.map((c) => {
                    const ic = cellIcon(c, today)
                    return (
                      <TableCell key={c.date} className="text-center">
                        <div className={cn('text-base leading-none', ic.tone)}>{ic.icon}</div>
                        {c.total ? <div className="text-[10px] text-muted-foreground tabular-nums">{c.done}/{c.total}</div> : null}
                      </TableCell>
                    )
                  })}
                  <TableCell className="text-right tabular-nums">{pct(r.onTimeRate)}</TableCell>
                  <TableCell className="text-right tabular-nums">{pct(r.doneRate)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Panel>
  )
}
