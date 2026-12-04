import { Link } from 'react-router'
import { Bot, MessageSquare, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { keToanI18n } from '@/i18n/ke-toan'
import { useKtLabels } from './labels'
import { chatUrl, useAsk, useKtTeam } from './ke-toan-api'
import { BlockSkeleton, Chip, Panel } from './parts'

export function TeamCards() {
  const t = keToanI18n.useT()
  const labels = useKtLabels()
  const team = useKtTeam()
  const ask = useAsk()
  return (
    <Panel title={t('team.title')} hint={t('team.hint')}>
      {team.isLoading ? (
        <BlockSkeleton />
      ) : team.isError ? (
        <p className="text-sm text-destructive">{t('team.loadError')}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {(team.data ?? []).map((m) => (
            <Card key={m.role} className="gap-2 p-3">
              <div className="flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary"><Bot className="size-4" /></span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{labels.role[m.role]}</p>
                  <p className="truncate text-xs text-muted-foreground">{m.botName || t('team.noBotAssigned')}</p>
                </div>
              </div>
              {m.problem ? (
                <Chip className="w-fit bg-amber-500/12 text-amber-700 dark:text-amber-300">{m.problem}</Chip>
              ) : (
                <Chip className="w-fit bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">{t('team.ready')}</Chip>
              )}
              {m.lastTask ? (
                <p className="line-clamp-2 text-xs text-muted-foreground">
                  {t('team.lastTask', { note: m.lastTask.note || m.lastTask.status, status: m.lastTask.status })}
                </p>
              ) : null}
              <div className="mt-auto flex flex-wrap gap-2 pt-1">
                <Button size="sm" disabled={!!m.problem || ask.isPending} onClick={() => ask.mutate({ role: m.role, note: '' })}>
                  <Send className="size-3.5" /> {t('team.assignTask')}
                </Button>
                {m.lastTask?.thread && m.genbotBotId ? (
                  <Button size="sm" variant="outline" asChild>
                    <Link to={chatUrl(m.genbotBotId, m.lastTask.thread)}><MessageSquare className="size-3.5" /> {t('team.openChat')}</Link>
                  </Button>
                ) : null}
              </div>
              {m.problem ? <Link to="/accounting/settings" className="text-xs text-primary underline-offset-2 hover:underline">{t('team.assignInSettings')}</Link> : null}
            </Card>
          ))}
        </div>
      )}
    </Panel>
  )
}
