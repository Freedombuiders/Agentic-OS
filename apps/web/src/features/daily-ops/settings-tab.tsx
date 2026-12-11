import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { DOPS_EVENT_KINDS, type DopsCalSettings, type DopsSettings } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { dailyOpsI18n } from '@/i18n/daily-ops'
import { cn } from '@/lib/utils'
import {
  useCalSettings,
  useDopsSettings,
  useDopsStaff,
  useDopsTelegram,
  useGoogleAuth,
  useGoogleDisconnect,
  useGoogleShare,
  useGoogleStatus,
  useGoogleSync,
  useRemoveToken,
  useSaveCalSettings,
  useSaveDopsSettings,
  useSaveGoogleClient,
  useSaveToken,
  useSendNow,
  useTestToken,
} from './daily-ops-api'
import { BlockSkeleton, Panel, hhmm } from './parts'

export function SettingsTab() {
  const s = useDopsSettings()
  const cs = useCalSettings()
  return (
    <div className="flex flex-col gap-3.5">
      <TelegramPanel />
      {s.data ? <SchedulePanel key={JSON.stringify(s.data)} initial={s.data} /> : <BlockSkeleton />}
      <GooglePanel />
      {cs.data ? <CalendarPanel key={JSON.stringify(cs.data)} initial={cs.data} /> : <BlockSkeleton />}
    </div>
  )
}

function GooglePanel() {
  const t = dailyOpsI18n.useT()
  const st = useGoogleStatus()
  const saveClient = useSaveGoogleClient()
  const auth = useGoogleAuth()
  const disconnect = useGoogleDisconnect()
  const sync = useGoogleSync()
  const share = useGoogleShare()
  const [clientId, setClientId] = useState('')
  const [secret, setSecret] = useState('')
  const [sp, setSp] = useSearchParams()
  const result = sp.get('google')
  useEffect(() => {
    if (!result) return
    if (result === 'ok') toast.success(t('google.ok'))
    else toast.error(t('google.fail', { e: result }))
    const next = new URLSearchParams(sp)
    next.delete('google')
    setSp(next, { replace: true })
  }, [result, sp, setSp, t])
  const d = st.data
  const redirect = `${window.location.origin}/api/daily-ops/google/callback`
  return (
    <Panel title={t('google.title')} hint={t('google.hint')}>
      {d ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className={cn('inline-block size-2 rounded-full', d.connected ? 'bg-emerald-500' : 'bg-muted-foreground/40')} />
          <span>{d.connected ? t('google.connected', { e: d.email ?? '' }) : d.configured ? t('google.clientSaved', { c: `${d.clientId?.slice(0, 12)}…` }) : t('google.notConnected')}</span>
          {d.calendarName ? <span className="text-xs text-muted-foreground">· {t('google.calendar', { c: d.calendarName })}</span> : null}
          {d.lastSyncAt ? <span className="text-xs text-muted-foreground">· {t('google.lastSync', { t: hhmm(d.lastSyncAt) })}</span> : null}
          {d.lastError ? <span className="text-xs text-rose-600 dark:text-rose-400">· {d.lastError}</span> : null}
        </div>
      ) : null}
      {!d?.connected ? (
        <ol className="flex flex-col gap-0.5 text-xs text-muted-foreground">
          <li>{t('google.step1')}</li>
          <li>{t('google.step2')}</li>
          <li>{t('google.step3')} <code className="rounded bg-muted px-1 py-0.5 text-[11px] text-foreground select-all">{redirect}</code></li>
          <li>{t('google.step4')}</li>
        </ol>
      ) : null}
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid min-w-64 flex-1 gap-1">
          <Label htmlFor="g-client">{t('google.clientId')}</Label>
          <Input id="g-client" autoComplete="off" placeholder={d?.clientId ?? '123…apps.googleusercontent.com'} value={clientId} onChange={(e) => setClientId(e.target.value)} />
        </div>
        <div className="grid min-w-48 gap-1">
          <Label htmlFor="g-secret">{t('google.secret')}</Label>
          <Input id="g-secret" type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} />
        </div>
        <Button variant="outline" disabled={!clientId.trim() || !secret.trim() || saveClient.isPending} onClick={() => saveClient.mutate({ clientId: clientId.trim(), clientSecret: secret.trim() }, { onSuccess: () => { setClientId(''); setSecret('') } })}>
          {t('google.saveClient')}
        </Button>
      </div>
      {d?.configured ? (
        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          <Button size="sm" disabled={auth.isPending} onClick={() => auth.mutate()}>{d.connected ? t('google.reconnect') : t('google.connect')}</Button>
          {d.connected ? (
            <>
              <Button size="sm" variant="outline" disabled={sync.isPending} onClick={() => sync.mutate()}>{t('google.sync')}</Button>
              <Button size="sm" variant="outline" disabled={share.isPending} onClick={() => share.mutate()}>{t('google.share')}</Button>
              <Button size="sm" variant="destructive" disabled={disconnect.isPending} onClick={() => disconnect.mutate()}>{t('google.disconnect')}</Button>
              <span className="w-full text-xs text-muted-foreground">{t('google.shareHint', { n: d.sharedEmails.length })}</span>
            </>
          ) : null}
        </div>
      ) : null}
    </Panel>
  )
}

const fmtOffsets = (xs: number[]) =>
  xs.map((m) => (m % 1440 === 0 && m > 0 ? `${m / 1440}n` : m % 60 === 0 && m > 0 ? `${m / 60}g` : `${m}p`)).join(', ')
function parseOffsets(s: string): number[] | string {
  const out: number[] = []
  for (const raw of s.split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean)) {
    const m = /^(\d+)\s*(n|d|ngày|ngay|g|h|giờ|gio|p|m|phút|phut)$/.exec(raw)
    if (!m) return raw
    const n = Number(m[1])
    const u = m[2]!
    out.push(/^(n|d|ngày|ngay)$/.test(u) ? n * 1440 : /^(g|h|giờ|gio)$/.test(u) ? n * 60 : n)
  }
  return [...new Set(out)].sort((a, b) => b - a).slice(0, 8)
}

function CalendarPanel({ initial }: { initial: DopsCalSettings }) {
  const t = dailyOpsI18n.useT()
  const save = useSaveCalSettings()
  const staff = useDopsStaff()
  const tg = useDopsTelegram()
  const [s, setS] = useState<DopsCalSettings>(initial)
  const [texts, setTexts] = useState<Record<string, string>>(() => Object.fromEntries(DOPS_EVENT_KINDS.map((k) => [k, fmtOffsets(initial.reminders[k] ?? [])])))
  const submit = () => {
    const reminders: DopsCalSettings['reminders'] = {}
    for (const k of DOPS_EVENT_KINDS) {
      const r = parseOffsets(texts[k] ?? '')
      if (typeof r === 'string') {
        toast.error(t('calset.bad', { v: r }))
        return
      }
      reminders[k] = r
    }
    save.mutate({ ...s, reminders })
  }
  const toggle = <K extends 'groupKinds' | 'schedulers'>(k: K, v: DopsCalSettings[K][number]) =>
    setS((p) => ({ ...p, [k]: (p[k] as string[]).includes(v) ? (p[k] as string[]).filter((x) => x !== v) : [...(p[k] as string[]), v] }))
  const cmd = `/nhomlich@${tg.data?.botUsername ?? 'ten_bot'}`
  return (
    <Panel title={t('calset.title')} hint={t('calset.hint')} action={<Button size="sm" disabled={save.isPending} onClick={submit}>{t('settings.save')}</Button>}>
      <div className="grid gap-2 sm:grid-cols-2">
        {DOPS_EVENT_KINDS.map((k) => (
          <div key={k} className="grid grid-cols-[10rem_1fr] items-center gap-2">
            <Label htmlFor={`rem-${k}`} className="text-xs">{t(`kind.${k}`)}</Label>
            <Input id={`rem-${k}`} className="h-8" value={texts[k] ?? ''} onChange={(e) => setTexts((p) => ({ ...p, [k]: e.target.value }))} />
          </div>
        ))}
      </div>
      <div className="grid w-48 gap-1">
        <Label htmlFor="cal-dayat">{t('calset.dayAt')}</Label>
        <Input id="cal-dayat" type="time" value={s.dayRemindAt} onChange={(e) => e.target.value && setS({ ...s, dayRemindAt: e.target.value })} />
      </div>
      <div className="grid gap-1.5">
        <Label>{t('calset.group')}</Label>
        <p className="text-xs text-muted-foreground">
          {s.groupChatId ? t('calset.groupSet', { g: s.groupTitle ?? s.groupChatId }) : t('calset.groupNone', { c: cmd })}
          {s.groupChatId ? <Button size="xs" variant="ghost" className="ml-2" onClick={() => setS({ ...s, groupChatId: null, groupTitle: null })}>{t('calset.groupClear')}</Button> : null}
        </p>
        <div className="flex flex-wrap gap-1">
          {DOPS_EVENT_KINDS.map((k) => (
            <button key={k} type="button" aria-pressed={s.groupKinds.includes(k)} onClick={() => toggle('groupKinds', k)} className={cn('h-7 rounded-md border px-2 text-xs font-medium', s.groupKinds.includes(k) ? 'border-primary bg-primary text-primary-foreground' : 'bg-background text-muted-foreground')}>
              {t(`kind.${k}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label>{t('calset.schedulers')}</Label>
        <div className="flex flex-wrap gap-1">
          {(staff.data ?? []).filter((x) => x.active && !x.isManager).map((x) => (
            <button key={x.id} type="button" aria-pressed={s.schedulers.includes(x.id)} onClick={() => toggle('schedulers', x.id)} className={cn('h-7 rounded-md border px-2 text-xs font-medium', s.schedulers.includes(x.id) ? 'border-primary bg-primary text-primary-foreground' : 'bg-background text-muted-foreground')}>
              {x.name}
            </button>
          ))}
        </div>
      </div>
    </Panel>
  )
}

function TelegramPanel() {
  const t = dailyOpsI18n.useT()
  const st = useDopsTelegram()
  const save = useSaveToken()
  const remove = useRemoveToken()
  const test = useTestToken()
  const send = useSendNow()
  const [token, setToken] = useState('')
  const d = st.data
  return (
    <Panel title={t('settings.telegram')} hint={t('settings.telegramHint')}>
      <ol className="flex flex-col gap-0.5 text-xs text-muted-foreground">
        <li>{t('settings.step1')}</li>
        <li>{t('settings.step2')}</li>
        <li>{t('settings.step3')}</li>
      </ol>
      {d ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className={cn('inline-block size-2 rounded-full', d.polling ? 'bg-emerald-500' : 'bg-muted-foreground/40')} />
          <span>{d.hasToken ? (d.botUsername ? t('settings.connected', { u: d.botUsername }) : t('settings.tokenEnding', { d: d.tokenLast4 ?? '' })) : t('settings.noToken')}</span>
          {d.hasToken ? <span className="text-xs text-muted-foreground">· {d.polling ? t('settings.polling') : t('settings.notPolling')}</span> : null}
          {d.lastUpdateAt ? <span className="text-xs text-muted-foreground">· {t('settings.lastUpdate', { t: hhmm(d.lastUpdateAt) })}</span> : null}
          {d.lastError ? <span className="text-xs text-rose-600 dark:text-rose-400">· {d.lastError}</span> : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid min-w-72 flex-1 gap-1">
          <Label htmlFor="dops-token">{t('settings.token')}</Label>
          <Input id="dops-token" type="password" autoComplete="off" placeholder="123456789:AA…" value={token} onChange={(e) => setToken(e.target.value)} />
        </div>
        <Button disabled={!token.trim() || save.isPending} onClick={() => save.mutate(token.trim(), { onSuccess: () => setToken('') })}>{t('settings.saveToken')}</Button>
        {d?.hasToken ? (
          <>
            <Button variant="outline" disabled={test.isPending} onClick={() => test.mutate()}>{t('settings.test')}</Button>
            <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>{t('settings.remove')}</Button>
          </>
        ) : null}
      </div>
      {d?.hasToken ? (
        <div className="flex flex-wrap items-center gap-2 border-t pt-3 text-sm">
          <span className="text-muted-foreground">{t('settings.sendNow')}:</span>
          <Button size="sm" variant="outline" disabled={send.isPending} onClick={() => send.mutate('morning')}>{t('settings.sendMorning')}</Button>
          <Button size="sm" variant="outline" disabled={send.isPending} onClick={() => send.mutate('evening')}>{t('settings.sendEvening')}</Button>
        </div>
      ) : null}
    </Panel>
  )
}

const TIME_FIELDS = ['checkinBy', 'remindIn', 'morningReport', 'checkoutBy', 'remindOut', 'summaryAt'] as const

function SchedulePanel({ initial }: { initial: DopsSettings }) {
  const t = dailyOpsI18n.useT()
  const save = useSaveDopsSettings()
  const [s, setS] = useState<DopsSettings>(initial)
  const toggleDay = (k: 'workdays' | 'periodicDays', d: number) =>
    setS((p) => ({ ...p, [k]: p[k].includes(d) ? p[k].filter((x) => x !== d) : [...p[k], d].sort() }))
  const days = [1, 2, 3, 4, 5, 6, 0]
  return (
    <Panel title={t('settings.schedule')} hint={t('settings.scheduleHint')} action={<Button size="sm" disabled={save.isPending} onClick={() => save.mutate(s)}>{t('settings.save')}</Button>}>
      <label className="flex items-center gap-2 text-sm"><Switch checked={s.enabled} onCheckedChange={(v) => setS({ ...s, enabled: v })} />{t('settings.enabled')}</label>
      <div className="grid gap-3 sm:grid-cols-3">
        {TIME_FIELDS.map((k) => (
          <div key={k} className="grid gap-1">
            <Label htmlFor={`dops-${k}`}>{t(`settings.${k}`)}</Label>
            <Input id={`dops-${k}`} type="time" value={s[k]} onChange={(e) => e.target.value && setS({ ...s, [k]: e.target.value })} />
          </div>
        ))}
      </div>
      {(['workdays', 'periodicDays'] as const).map((k) => (
        <div key={k} className="grid gap-1.5">
          <Label>{t(`settings.${k}`)}</Label>
          <div className="flex flex-wrap gap-1">
            {days.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={s[k].includes(d)}
                onClick={() => toggleDay(k, d)}
                className={cn('h-7 min-w-10 rounded-md border px-2 text-xs font-medium', s[k].includes(d) ? 'border-primary bg-primary text-primary-foreground' : 'bg-background text-muted-foreground')}
              >
                {t(`wd.${d}` as 'wd.0')}
              </button>
            ))}
          </div>
        </div>
      ))}
    </Panel>
  )
}
