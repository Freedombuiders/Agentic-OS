// Tab Team: trạng thái department "bluewind" bên GenBot + 8 thẻ bot + thiết lập đội + giao việc theo vai.
import { useState } from 'react'
import { Bot, CheckCircle2, CircleAlert, Loader2, Send, Settings2, Users } from 'lucide-react'
import { toast } from 'sonner'
import type { BwRole, BwTeamMember } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { bluewindI18n } from '@/i18n/bluewind'
import { Block, PanelHead } from '../studio/flow/ui'
import { errText, useSetupTeam, useTeam } from './bluewind-api'
import { AskDialog, Chip, ErrorLine, useBwLabels } from './bluewind-parts'

function Flag({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm ${ok ? '' : 'text-muted-foreground'}`}>
      {ok ? <CheckCircle2 className="size-4 text-ok-foreground" /> : <CircleAlert className="size-4 text-warn-foreground" />}{label}
    </span>
  )
}

export function TeamTab() {
  const t = bluewindI18n.useT()
  const team = useTeam()
  const setup = useSetupTeam()
  const [askRole, setAskRole] = useState<BwRole | null>(null)
  const st = team.data

  const runSetup = () =>
    setup.mutate(undefined, {
      onSuccess: (r) => (r.ready ? toast.success(t('team.setupDone')) : toast.warning(r.error ?? t('team.setupPartial'))),
      onError: (e) => toast.error(errText(e)),
    })

  return (
    <div className="space-y-4">
      <PanelHead icon={<Users />} title={t('tab.team')} desc={t('team.desc')}
        right={
          <Button onClick={runSetup} disabled={setup.isPending}>
            {setup.isPending ? <Loader2 className="animate-spin" /> : <Settings2 />}{setup.isPending ? t('team.setupRunning') : t('team.setup')}
          </Button>
        } />

      {setup.isPending ? <p className="rounded-[10px] bg-tint px-3 py-2 text-sm text-tint-foreground">{t('team.setupWait')}</p> : null}
      {setup.isError ? <ErrorLine title={t('team.setupFailed')} error={setup.error} /> : null}
      {team.isError ? <ErrorLine title={t('team.loadFailed')} error={team.error} onRetry={() => void team.refetch()} /> : null}
      {team.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 rounded-[14px]" />
          <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-44 rounded-[14px]" />)}</div>
        </div>
      ) : null}

      {st ? (
        <>
          <Block title={t('team.statusTitle')}
            aside={<Chip tone={st.ready ? 'ok' : 'warn'}>{st.ready ? t('team.ready') : t('team.notReady')}</Chip>}>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <Flag ok={st.genbotUp} label={st.genbotUp ? t('team.genbotUp') : t('team.genbotDown')} />
              <Flag ok={st.sectionExists} label={st.sectionExists ? t('team.sectionOk', { name: st.section }) : t('team.sectionMissing', { name: st.section })} />
              <Flag ok={st.contextSet} label={st.contextSet ? t('team.contextOk') : t('team.contextMissing')} />
            </div>
            {st.error ? <p className="text-sm text-destructive">{st.error}</p> : null}
            {!st.genbotUp ? <p className="text-xs text-muted-foreground">{t('team.genbotHint')}</p> : !st.ready ? <p className="text-xs text-muted-foreground">{t('team.setupHint')}</p> : null}
          </Block>

          <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3">
            {st.members.map((m) => <MemberCard key={m.role} m={m} genbotUp={st.genbotUp} onAsk={() => setAskRole(m.role)} />)}
          </div>
        </>
      ) : null}

      <AskDialog role={askRole} onClose={() => setAskRole(null)} />
    </div>
  )
}

function MemberCard({ m, genbotUp, onAsk }: { m: BwTeamMember; genbotUp: boolean; onAsk: () => void }) {
  const t = bluewindI18n.useT()
  const labels = useBwLabels()
  const linked = !!m.botId
  const canAsk = genbotUp && !!m.genbotBotId && linked && !m.problem
  return (
    <article className="flex flex-col gap-2.5 rounded-[14px] border bg-card p-4 shadow-xs">
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-tint text-tint-foreground"><Bot className="size-4.5" /></span>
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold">{labels.role(m.role)}</h3>
          <p className="truncate text-xs text-muted-foreground">{m.botName}</p>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{m.duty}</p>
      <div className="flex flex-wrap gap-1.5">
        <Chip tone={m.genbotBotId ? 'ok' : 'warn'}>{m.genbotBotId ? t('team.botExists') : t('team.botMissing')}</Chip>
        <Chip tone={linked ? 'ok' : 'warn'}>{linked ? t('team.linked') : t('team.notLinked')}</Chip>
        <Chip tone={m.inSection ? 'ok' : 'muted'}>{m.inSection ? t('team.inSection') : t('team.notInSection')}</Chip>
        {m.actsAsOwner !== null ? <Chip tone={m.actsAsOwner ? 'tint' : 'muted'}>{m.actsAsOwner ? t('team.actsAsOwner') : t('team.notActsAsOwner')}</Chip> : null}
      </div>
      {m.problem ? (
        <p className="flex items-start gap-1.5 rounded-[8px] bg-warn px-2.5 py-1.5 text-xs text-warn-foreground"><CircleAlert className="mt-px size-3.5 shrink-0" />{m.problem}</p>
      ) : null}
      {m.lastTask ? (
        <p className="line-clamp-2 text-xs text-muted-foreground">
          {t('team.lastTask', { status: m.lastTask.status, note: m.lastTask.note || '—', when: new Date(m.lastTask.createdAt).toLocaleDateString() })}
        </p>
      ) : <p className="text-xs text-muted-foreground">{t('team.noTask')}</p>}
      <Button size="sm" className="mt-auto w-fit" onClick={onAsk} disabled={!canAsk} title={canAsk ? undefined : t('team.askDisabled')}>
        <Send />{t('team.assign')}
      </Button>
    </article>
  )
}
