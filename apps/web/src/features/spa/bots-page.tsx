// Màn Đội bot AI (/spa/bots): 14 bot GenBot trong department "Lenxy Spa".
// Một hành động chính: "Tạo / Cập nhật đội bot" (AIOS tự tạo bot, SOUL, skill, liên kết, gom department).
// Mỗi thẻ vai: tình trạng, lịch chạy (bật/tắt), giao việc, mở chat.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { AlertTriangle, Bot, Check, Clock, MessageSquare, RotateCw, Send, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  SPA_BOT_CHANNELS,
  SPA_BOT_GROUPS,
  type SpaBotChannel,
  type SpaBotRole,
  type SpaBotSettings,
  type SpaBotTeam,
  type SpaBotTeamMember,
} from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { spaBotsI18n } from '@/i18n/spa-bots'
import { chatUrl } from '@/features/ke-toan/ke-toan-api'
import { SpaShell } from './spa-shell'
import { useAskBot, useSaveBotSettings, useSetupTeam, useSpaBotTeam, useToggleRoutine } from './bots/api'
import { BlockSkeleton, card, cardStyle, muted } from './team/ui'

const ok = { color: 'var(--spa-ok)' } as const
const warn = { color: 'var(--spa-warn)' } as const

export function SpaBotsPage() {
  const t = spaBotsI18n.useT()
  const team = useSpaBotTeam()
  const setup = useSetupTeam((r) => (r.ready ? toast.success(t('setup.done')) : toast.warning(t('setup.partial'))))
  const [asking, setAsking] = useState<SpaBotTeamMember | null>(null)
  const data = team.data
  const anyBot = data?.members.some((m) => m.genbotBotId)

  return (
    <SpaShell title={t('title')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-prose text-sm" style={muted}>{t('subtitle')}</p>
        <Button onClick={() => setup.mutate()} disabled={setup.isPending || (data ? !data.genbotUp : true)}>
          {setup.isPending ? <RotateCw className="size-4 animate-spin" /> : <Wand2 className="size-4" />}
          {setup.isPending ? t('setup.running') : anyBot ? t('setup.update') : t('setup')}
        </Button>
      </div>

      {team.isLoading ? (
        <div className="mt-4"><BlockSkeleton lines={6} /></div>
      ) : team.isError ? (
        <div className={`${card} mt-4`} style={{ ...cardStyle, borderColor: 'var(--spa-danger)' }}>
          <p className="font-semibold" style={{ color: 'var(--spa-fg)' }}>{t('error.title')}</p>
          <p className="mt-1 text-sm" style={muted}>{team.error instanceof Error ? team.error.message : ''}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => void team.refetch()}><RotateCw className="size-4" /> {t('error.retry')}</Button>
        </div>
      ) : data ? (
        <>
          <StatusRow team={data} />
          <SettingsCard settings={data.settings} />
          {SPA_BOT_GROUPS.map((g) => (
            <section key={g} className="mt-6">
              <h2 className="text-sm font-semibold uppercase tracking-wide" style={muted}>{t(`group.${g}`)}</h2>
              <div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {data.members.filter((m) => m.group === g).map((m) => <RoleCard key={m.role} m={m} onAsk={() => setAsking(m)} />)}
              </div>
            </section>
          ))}
        </>
      ) : null}

      <AskDialog member={asking} onClose={() => setAsking(null)} />
    </SpaShell>
  )
}

function StatusRow({ team }: { team: SpaBotTeam }) {
  const t = spaBotsI18n.useT()
  const readyCount = team.members.filter((m) => !m.problem).length
  const items: { label: string; value: string; good: boolean }[] = [
    { label: t('status.genbot'), value: team.genbotUp ? t('status.on') : t('status.off'), good: team.genbotUp },
    { label: t('status.department'), value: team.sectionExists ? `${team.section} ✓` : t('status.no'), good: team.sectionExists },
    { label: t('status.context'), value: team.contextSet ? t('status.yes') : t('status.no'), good: team.contextSet },
    { label: t('status.bots'), value: `${readyCount}/${team.members.length}`, good: readyCount === team.members.length },
  ]
  return (
    <div className="mt-4 space-y-2">
      <div className="grid gap-2 sm:grid-cols-4">
        {items.map((i) => (
          <div key={i.label} className={card} style={cardStyle}>
            <p className="text-xs" style={muted}>{i.label}</p>
            <p className="mt-1 flex items-center gap-1.5 font-semibold" style={i.good ? ok : warn}>
              {i.good ? <Check className="size-4" /> : <AlertTriangle className="size-4" />} {i.value}
            </p>
          </div>
        ))}
      </div>
      {team.error ? <p className="text-sm" style={warn}>{team.error}</p> : null}
    </div>
  )
}

function SettingsCard({ settings }: { settings: SpaBotSettings }) {
  const t = spaBotsI18n.useT()
  const [s, setS] = useState(settings)
  useEffect(() => setS(settings), [settings])
  const save = useSaveBotSettings(() => toast.success(t('settings.saved')))
  const dirty = s.clinicName !== settings.clinicName || s.channel !== settings.channel || s.handoff !== settings.handoff
  return (
    <div className={`${card} mt-4`} style={cardStyle}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold" style={{ color: 'var(--spa-fg)' }}>{t('settings.title')}</p>
          <p className="mt-0.5 max-w-prose text-xs" style={muted}>{t('settings.hint')}</p>
        </div>
        <Button size="sm" disabled={!dirty || save.isPending} onClick={() => save.mutate({ clinicName: s.clinicName, channel: s.channel, handoff: s.handoff })}>{t('settings.save')}</Button>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="sb-clinic">{t('settings.clinic')}</Label>
          <Input id="sb-clinic" value={s.clinicName} onChange={(e) => setS({ ...s, clinicName: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="sb-channel">{t('settings.channel')}</Label>
          <Select value={s.channel} onValueChange={(v) => setS({ ...s, channel: v as SpaBotChannel })}>
            <SelectTrigger id="sb-channel" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{SPA_BOT_CHANNELS.map((c) => <SelectItem key={c} value={c}>{t(`channel.${c}`)}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="sb-handoff">{t('settings.handoff')}</Label>
          <Input id="sb-handoff" value={s.handoff} placeholder={t('settings.handoffPh')} onChange={(e) => setS({ ...s, handoff: e.target.value })} />
        </div>
      </div>
    </div>
  )
}

function scheduleText(t: ReturnType<typeof spaBotsI18n.useT>, m: SpaBotTeamMember): string {
  if (!m.schedule) return t('card.onDemand')
  const w = m.schedule.weekdays
  const days = w.length === 7 ? t('card.everyDay') : w.map((d) => (d === 0 ? 'CN' : `T${d + 1}`)).join(', ')
  return t('card.schedule', { time: m.schedule.time, days })
}

function RoleCard({ m, onAsk }: { m: SpaBotTeamMember; onAsk: () => void }) {
  const t = spaBotsI18n.useT()
  const toggle = useToggleRoutine((on) => toast.success(on ? t('routine.on') : t('routine.off')))
  return (
    <div className={`${card} flex flex-col gap-2`} style={cardStyle}>
      <div className="flex items-center gap-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--spa-border-sub)' }}><Bot className="size-4" /></span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold" style={{ color: 'var(--spa-fg)' }}>{t(`role.${m.role}`)}</p>
          <p className="truncate font-mono text-xs" style={muted}>{m.botName}</p>
        </div>
      </div>
      <p className="text-xs" style={muted}>{t(`sum.${m.role}`)}</p>
      <p className="flex items-start gap-1.5 text-xs font-medium" style={m.problem ? warn : ok}>
        {m.problem ? <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> : <Check className="mt-0.5 size-3.5 shrink-0" />}
        {m.problem ?? t('card.ready')}
      </p>
      <div className="flex items-center justify-between gap-2 pr-3 text-xs" style={muted}>
        <span className="flex items-center gap-1"><Clock className="size-3.5" /> {scheduleText(t, m)}</span>
        {m.schedule ? (
          <Switch
            aria-label={m.routineId ? t('card.routineOn') : t('card.routineOff')}
            checked={!!m.routineId}
            disabled={toggle.isPending || (!m.routineId && !m.genbotBotId)}
            onCheckedChange={(on) => toggle.mutate({ role: m.role as SpaBotRole, on })}
          />
        ) : null}
      </div>
      {m.lastTask ? <p className="line-clamp-2 text-xs" style={muted}>{t('card.lastTask', { note: m.lastTask.note || m.lastTask.status, status: m.lastTask.status })}</p> : null}
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        <Button size="sm" disabled={!m.botId} onClick={onAsk}><Send className="size-3.5" /> {t('card.ask')}</Button>
        {m.genbotBotId ? (
          <Button size="sm" variant="outline" asChild>
            <Link to={chatUrl(m.genbotBotId, m.lastTask?.thread ?? null)}><MessageSquare className="size-3.5" /> {t('card.chat')}</Link>
          </Button>
        ) : null}
      </div>
    </div>
  )
}

function AskDialog({ member, onClose }: { member: SpaBotTeamMember | null; onClose: () => void }) {
  const t = spaBotsI18n.useT()
  const [note, setNote] = useState('')
  useEffect(() => setNote(''), [member])
  const ask = useAskBot(() => {
    toast.success(t('ask.sent'))
    onClose()
  })
  return (
    <Dialog open={!!member} onOpenChange={(o) => (o ? null : onClose())}>
      <DialogContent>
        {member ? (
          <>
            <DialogHeader>
              <DialogTitle>{t('ask.title', { bot: t(`role.${member.role}`) })}</DialogTitle>
              <DialogDescription>{t('ask.hint')} {t(`sum.${member.role}`)}</DialogDescription>
            </DialogHeader>
            <Textarea rows={5} value={note} placeholder={t('ask.placeholder')} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>{t('ask.cancel')}</Button>
              <Button disabled={ask.isPending} onClick={() => ask.mutate({ role: member.role, note: note.trim() })}><Send className="size-4" /> {t('ask.send')}</Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
