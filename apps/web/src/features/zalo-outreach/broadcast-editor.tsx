import { useState } from 'react'
import { Loader2, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import type { ZgGroupBroadcast, ZgGroupBroadcastInput, ZgMedia, ZgScheduleKind } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { zaloOutreachI18n } from '@/i18n/zalo-outreach'
import { GroupPicker } from './group-picker'
import { useGroups, useSaveGroupBroadcast } from './outreach-api'
import { isoToLocalInput } from './schedule'
import { DOW_KEYS, errText, Field, ImagePicker } from './shared-ui'

const KINDS: { id: ZgScheduleKind; key: 'schedule.now' | 'schedule.once' | 'schedule.daily' | 'schedule.weekly' }[] = [
  { id: 'now', key: 'schedule.now' }, { id: 'once', key: 'schedule.once' }, { id: 'daily', key: 'schedule.daily' }, { id: 'weekly', key: 'schedule.weekly' },
]

export function BroadcastEditor({ accountId, initial, prefillGroupIds, onClose }: {
  accountId: string; initial: ZgGroupBroadcast | null; prefillGroupIds: string[]; onClose: () => void
}) {
  const t = zaloOutreachI18n.useT()
  const groups = useGroups(accountId)
  const save = useSaveGroupBroadcast()
  const [name, setName] = useState(initial?.name ?? '')
  const [text, setText] = useState(initial?.text ?? '')
  const [media, setMedia] = useState<ZgMedia[]>(initial?.media ?? [])
  const [mentionAll, setMentionAll] = useState(initial?.mentionAll ?? false)
  const [groupIds, setGroupIds] = useState<string[]>(initial?.groups.map((g) => g.id) ?? prefillGroupIds)
  const [kind, setKind] = useState<ZgScheduleKind>(initial?.scheduleKind ?? 'now')
  const [runAt, setRunAt] = useState(isoToLocalInput(initial?.runAt ?? null))
  const [times, setTimes] = useState<string[]>(initial?.timesOfDay ?? [])
  const [newTime, setNewTime] = useState('09:00')
  const [days, setDays] = useState<string[]>((initial?.daysOfWeek ?? []).map(String))
  const [endDate, setEndDate] = useState(initial?.endDate ?? '')
  const [minD, setMinD] = useState(initial?.minDelaySec ?? 20)
  const [maxD, setMaxD] = useState(initial?.maxDelaySec ?? 45)

  const addTime = () => { if (newTime && !times.includes(newTime)) setTimes([...times, newTime].sort()) }

  function submit(activate: boolean) {
    const body: ZgGroupBroadcastInput = {
      name, accountId, text, mediaIds: media.map((m) => m.id), mentionAll, groupIds, scheduleKind: kind,
      runAt: kind === 'once' && runAt ? new Date(runAt).toISOString() : null,
      timesOfDay: kind === 'daily' || kind === 'weekly' ? times : [],
      daysOfWeek: kind === 'weekly' ? days.map(Number) : [],
      endDate: (kind === 'daily' || kind === 'weekly') && endDate ? endDate : null,
      minDelaySec: minD, maxDelaySec: maxD, activate,
    }
    save.mutate({ id: initial?.id, body }, {
      onSuccess: () => { toast.success(activate ? t('bc.editor.savedActivated') : t('bc.editor.draftSaved')); onClose() },
      onError: (e) => toast.error(errText(e)),
    })
  }

  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{initial ? t('bc.editor.editTitle') : t('bc.editor.newTitle')}</SheetTitle>
          <SheetDescription>{t('bc.editor.desc')}</SheetDescription>
        </SheetHeader>
        <ScrollArea className="min-h-0 flex-1">
          <div className="space-y-4 px-4 pb-4">
            <Field label={t('bc.colName')}><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('bc.editor.namePlaceholder')} /></Field>
            <Field label={t('bc.editor.message')} hint={t('bc.editor.chars', { count: text.length, max: 4000 })}>
              <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={4000} placeholder={t('bc.editor.messagePlaceholder')} />
            </Field>
            <Field label={t('bc.editor.images')}><ImagePicker value={media} onChange={setMedia} /></Field>
            <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">{t('bc.editor.mentionAll')}</p>
                <p className="text-xs text-muted-foreground">{t('bc.editor.mentionAllHint')}</p>
              </div>
              <Switch checked={mentionAll} onCheckedChange={setMentionAll} />
            </label>
            <Field label={t('bc.editor.targetGroups')}>
              <GroupPicker groups={groups.data?.groups ?? []} value={groupIds} onChange={setGroupIds} />
            </Field>

            <Field label={t('bc.colSchedule')}>
              <ToggleGroup type="single" variant="outline" value={kind} onValueChange={(v) => { if (v) setKind(v as ZgScheduleKind) }} className="flex-wrap">
                {KINDS.map((k) => <ToggleGroupItem key={k.id} value={k.id} className="px-3 text-xs">{t(k.key)}</ToggleGroupItem>)}
              </ToggleGroup>
            </Field>
            {kind === 'once' ? (
              <Field label={t('bc.editor.sendAt')}><Input type="datetime-local" value={runAt} onChange={(e) => setRunAt(e.target.value)} className="w-56" /></Field>
            ) : null}
            {kind === 'daily' || kind === 'weekly' ? (
              <>
                <Field label={t('bc.editor.sendTimes')}>
                  <div className="flex flex-wrap items-center gap-2">
                    {times.map((tm) => (
                      <span key={tm} className="inline-flex items-center gap-1 rounded-full border bg-muted px-2.5 py-1 text-xs tabular-nums">
                        {tm}
                        <button type="button" aria-label={t('bc.editor.removeTimeAria', { time: tm })} onClick={() => setTimes(times.filter((x) => x !== tm))}><X className="size-3" /></button>
                      </span>
                    ))}
                    <Input type="time" value={newTime} onChange={(e) => setNewTime(e.target.value)} className="h-8 w-28" />
                    <Button type="button" size="sm" variant="outline" className="h-8" onClick={addTime}><Plus />{t('bc.editor.addTime')}</Button>
                  </div>
                </Field>
                {kind === 'weekly' ? (
                  <Field label={t('bc.editor.daysOfWeek')}>
                    <ToggleGroup type="multiple" variant="outline" value={days} onValueChange={setDays} className="flex-wrap">
                      {[1, 2, 3, 4, 5, 6, 0].map((d) => <ToggleGroupItem key={d} value={String(d)} className="w-10 text-xs">{t(DOW_KEYS[d])}</ToggleGroupItem>)}
                    </ToggleGroup>
                  </Field>
                ) : null}
                <Field label={t('bc.editor.endDate')}><Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-44" /></Field>
              </>
            ) : null}

            <Field label={t('bc.editor.pauseLabel')} hint={t('bc.editor.pauseHint')}>
              <div className="flex items-center gap-2">
                <Input type="number" min={5} value={minD} onChange={(e) => setMinD(Number(e.target.value))} className="h-9 w-24" />
                <span className="text-sm text-muted-foreground">{t('common.to')}</span>
                <Input type="number" min={5} value={maxD} onChange={(e) => setMaxD(Number(e.target.value))} className="h-9 w-24" />
              </div>
            </Field>
          </div>
        </ScrollArea>
        <SheetFooter className="flex-row justify-end gap-2 border-t">
          <Button variant="outline" disabled={save.isPending} onClick={() => submit(false)}>{t('bc.editor.saveDraft')}</Button>
          <Button disabled={save.isPending} onClick={() => submit(true)}>{save.isPending ? <Loader2 className="animate-spin" /> : null}{t('bc.editor.saveActivate')}</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
