// Tạo / sửa một lịch chạy GenBot. Gửi đúng định dạng lịch GenBot lưu (daily | interval | once | cron).
import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { routinesI18n } from '@/i18n/routines'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import type { Routine, RoutineBot } from './types'

type Kind = 'daily' | 'interval' | 'once' | 'cron' | 'keep'
const pad = (n: number) => String(n).padStart(2, '0')
const localDT = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone
const select = 'h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm'

export function RoutineDialog({ open, onOpenChange, routine, bots }: { open: boolean; onOpenChange: (v: boolean) => void; routine: Routine | null; bots: RoutineBot[] }) {
  const t = routinesI18n.useT()
  const qc = useQueryClient()
  const dows = t('rt.dow').split(',')
  const [name, setName] = useState('')
  const [botId, setBotId] = useState('')
  const [prompt, setPrompt] = useState('')
  const [kind, setKind] = useState<Kind>('daily')
  const [time, setTime] = useState('08:00')
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5])
  const [every, setEvery] = useState(60)
  const [winFrom, setWinFrom] = useState('')
  const [winTo, setWinTo] = useState('')
  const [at, setAt] = useState(localDT(Date.now() + 3600e3))
  const [cron, setCron] = useState('0 9 * * 1-5')
  const [tz, setTz] = useState(TZ)
  const [duration, setDuration] = useState(30)
  const [enabled, setEnabled] = useState(true)

  useEffect(() => {
    if (!open) return
    const s = routine?.schedule
    setName(routine?.name ?? '')
    setBotId(routine?.botId ?? '')
    setPrompt(routine?.prompt ?? '')
    setDuration(routine?.durationMinutes ?? 30)
    setEnabled(routine?.enabled ?? true)
    setKind(!s ? 'daily' : s.type === 'daily' || s.type === 'interval' || s.type === 'once' || s.type === 'cron' ? s.type : 'keep')
    if (s?.type === 'daily') { setTime(s.time); setDays(s.weekdays) }
    if (s?.type === 'interval') { setEvery(s.everyMinutes); setWinFrom(s.window?.start ?? ''); setWinTo(s.window?.end ?? '') }
    if (s?.type === 'once') setAt(localDT(s.at))
    if (s?.type === 'cron') { setCron(s.expression); setTz(s.timeZone) }
  }, [open, routine])

  const schedule = (): Record<string, unknown> | undefined => {
    if (kind === 'keep') return undefined
    if (kind === 'daily') return { type: 'daily', time, weekdays: [...days].sort() }
    if (kind === 'interval') return { type: 'interval', everyMinutes: every, ...(winFrom && winTo ? { window: { start: winFrom, end: winTo } } : routine ? { window: null } : {}) }
    if (kind === 'once') return { type: 'once', at: new Date(at).getTime() }
    return { type: 'cron', expression: cron.trim(), timeZone: tz.trim() || TZ }
  }

  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), botId, prompt: prompt.trim(), durationMinutes: duration, enabled, ...(schedule() ? { schedule: schedule() } : {}) }
      return routine
        ? api(`/genbot/routines/${routine.id}`, { method: 'PATCH', body: JSON.stringify(body) })
        : api('/genbot/routines', { method: 'POST', body: JSON.stringify(body) })
    },
    onSuccess: () => {
      toast.success(t('rt.saved'))
      void qc.invalidateQueries({ queryKey: ['genbot-routines'] })
      onOpenChange(false)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const invalid = !name.trim() || !botId || !prompt.trim() || (kind === 'daily' && days.length === 0)
  const kinds: Kind[] = routine && kind === 'keep' ? ['keep', 'daily', 'interval', 'once', 'cron'] : ['daily', 'interval', 'once', 'cron']

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[560px]">
        <DialogHeader><DialogTitle>{routine ? t('rt.f.titleEdit') : t('rt.f.titleNew')}</DialogTitle></DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (!invalid) save.mutate() }}>
          <div className="grid gap-1.5"><Label>{t('rt.f.name')}</Label><Input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder={t('rt.f.namePh')} /></div>
          <div className="grid gap-1.5">
            <Label>{t('rt.f.bot')}</Label>
            <select className={select} value={botId} onChange={(e) => setBotId(e.target.value)}>
              <option value="">{t('rt.f.pickBot')}</option>
              {bots.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div className="grid gap-1.5"><Label>{t('rt.f.prompt')}</Label><Textarea rows={5} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={t('rt.f.promptPh')} /></div>

          <div className="grid gap-2">
            <Label>{t('rt.f.when')}</Label>
            <div className="flex flex-wrap gap-0.5 rounded-[10px] border bg-muted p-[3px]">
              {kinds.map((k) => (
                <button key={k} type="button" onClick={() => setKind(k)} className={cn('h-8 flex-1 rounded-[8px] px-3 text-[13px] font-medium text-muted-foreground', kind === k && 'bg-card text-foreground shadow-xs')}>{t(`rt.f.type.${k}`)}</button>
              ))}
            </div>
            {kind === 'daily' && (
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <button key={d} type="button" onClick={() => setDays((xs) => (xs.includes(d) ? xs.filter((x) => x !== d) : [...xs, d]))}
                      className={cn('h-8 w-10 rounded-md border text-xs font-medium', days.includes(d) ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground')}>{dows[d]}</button>
                  ))}
                </div>
                <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-28" />
                {days.length === 0 && <span className="text-xs text-destructive">{t('rt.f.needDays')}</span>}
              </div>
            )}
            {kind === 'interval' && (
              <div className="flex flex-wrap items-end gap-3">
                <div className="grid gap-1"><span className="text-xs text-muted-foreground">{t('rt.f.every')}</span><Input type="number" min={5} max={1440} value={every} onChange={(e) => setEvery(Number(e.target.value))} className="w-28" /></div>
                <div className="grid gap-1"><span className="text-xs text-muted-foreground">{t('rt.f.windowFrom')}</span><Input type="time" value={winFrom} onChange={(e) => setWinFrom(e.target.value)} className="w-28" /></div>
                <div className="grid gap-1"><span className="text-xs text-muted-foreground">{t('rt.f.windowTo')}</span><Input type="time" value={winTo} onChange={(e) => setWinTo(e.target.value)} className="w-28" /></div>
              </div>
            )}
            {kind === 'once' && <div className="grid gap-1"><span className="text-xs text-muted-foreground">{t('rt.f.at')}</span><Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} className="w-60" /></div>}
            {kind === 'cron' && (
              <div className="flex flex-wrap gap-3">
                <div className="grid gap-1"><span className="text-xs text-muted-foreground">{t('rt.f.cronExpr')}</span><Input value={cron} onChange={(e) => setCron(e.target.value)} className="w-44 font-mono" /></div>
                <div className="grid gap-1"><span className="text-xs text-muted-foreground">{t('rt.f.tz')}</span><Input value={tz} onChange={(e) => setTz(e.target.value)} className="w-52" /></div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <div className="grid gap-1"><span className="text-xs text-muted-foreground">{t('rt.f.duration')}</span><Input type="number" min={5} max={240} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="w-28" /></div>
            <label className="mt-4 flex items-center gap-2 text-sm"><Switch checked={enabled} onCheckedChange={setEnabled} />{t('rt.f.enabled')}</label>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t('rt.f.cancel')}</Button>
            <Button type="submit" disabled={invalid || save.isPending}>{routine ? t('rt.f.save') : t('rt.f.create')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
