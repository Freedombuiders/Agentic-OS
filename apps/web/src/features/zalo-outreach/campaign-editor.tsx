import { useState } from 'react'
import { Loader2, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import type { ZgCampaign, ZgCampaignKind, ZgMedia } from '@aios/shared'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { zaloOutreachI18n } from '@/i18n/zalo-outreach'
import type { CampaignPrefill } from './members-tab'
import { useCreateCampaign, usePatchCampaign } from './outreach-api'
import { errText, Field, ImagePicker } from './shared-ui'

export function SafetyNote() {
  const t = zaloOutreachI18n.useT()
  return (
    <Alert>
      <ShieldAlert className="size-4" />
      <AlertDescription>{t('camp.safetyNote')}</AlertDescription>
    </Alert>
  )
}

const num = (v: string, d: number) => (v === '' ? d : Number(v))

export function CampaignEditor({ accountId, initial, prefill, onClose }: {
  accountId: string; initial: ZgCampaign | null; prefill: CampaignPrefill | null; onClose: () => void
}) {
  const t = zaloOutreachI18n.useT()
  const create = useCreateCampaign()
  const patch = usePatchCampaign()
  const [kind, setKind] = useState<ZgCampaignKind>(initial?.kind ?? prefill?.kind ?? 'message')
  const [name, setName] = useState(initial?.name ?? '')
  const [text, setText] = useState(initial?.text ?? '')
  const [media, setMedia] = useState<ZgMedia[]>(initial?.media ?? [])
  const [ws, setWs] = useState(initial?.windowStart ?? '08:00')
  const [we, setWe] = useState(initial?.windowEnd ?? '21:00')
  const [cap, setCap] = useState(initial?.dailyCap ?? 30)
  const [minD, setMinD] = useState(initial?.minDelaySec ?? 60)
  const [maxD, setMaxD] = useState(initial?.maxDelaySec ?? 180)
  const [skip, setSkip] = useState(initial?.skipFriends ?? true)
  const [phones, setPhones] = useState('')
  const busy = create.isPending || patch.isPending
  const isFriend = kind === 'friend_request'
  const preCount = (prefill?.uids.length ?? 0)
  const preGroups = prefill?.fromScanGroupIds.length ?? 0

  function submit(activate: boolean) {
    const done = { onSuccess: () => { toast.success(initial ? t('common.saved') : activate ? t('camp.editor.createdActivated') : t('camp.editor.createdDraft')); onClose() }, onError: (e: Error) => toast.error(errText(e)) }
    const common = { name, text, mediaIds: isFriend ? [] : media.map((m) => m.id), windowStart: ws, windowEnd: we, dailyCap: cap, minDelaySec: minD, maxDelaySec: maxD, skipFriends: skip }
    if (initial) { patch.mutate({ id: initial.id, body: common }, done); return }
    create.mutate({
      ...common, kind, accountId, activate,
      recipients: {
        uids: prefill?.uids ?? [],
        phones: phones.split('\n').map((l) => l.trim()).filter(Boolean),
        fromScanGroupIds: prefill?.fromScanGroupIds ?? [],
        onlyNonFriends: prefill?.onlyNonFriends ?? false,
      },
    }, done)
  }

  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{initial ? t('camp.editor.editTitle') : t('camp.editor.newTitle')}</SheetTitle>
          <SheetDescription>{t('camp.editor.desc')}</SheetDescription>
        </SheetHeader>
        <ScrollArea className="min-h-0 flex-1">
          <div className="space-y-4 px-4 pb-4">
            <SafetyNote />
            {!initial ? (
              <Field label={t('camp.colType')}>
                <ToggleGroup type="single" variant="outline" value={kind} onValueChange={(v) => { if (v) setKind(v as ZgCampaignKind) }}>
                  <ToggleGroupItem value="message" className="px-3 text-xs">{t('camp.kind.message')}</ToggleGroupItem>
                  <ToggleGroupItem value="friend_request" className="px-3 text-xs">{t('camp.kind.friendRequest')}</ToggleGroupItem>
                </ToggleGroup>
              </Field>
            ) : null}
            <Field label={t('bc.colName')}><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('camp.editor.namePlaceholder')} /></Field>
            <Field label={isFriend ? t('camp.editor.friendNoteLabel') : t('bc.editor.message')} hint={<>{t('camp.editor.placeholderHintBefore')} <code>{'{ten}'}</code> {t('camp.editor.placeholderHintAfter')} {t('bc.editor.chars', { count: text.length, max: isFriend ? 150 : 2000 })}</>}>
              <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={isFriend ? 150 : 2000} placeholder={isFriend ? t('camp.editor.friendPlaceholder') : t('camp.editor.messagePlaceholder')} />
            </Field>
            {!isFriend ? <Field label={t('bc.editor.images')}><ImagePicker value={media} onChange={setMedia} /></Field> : null}

            <Field label={t('camp.editor.windowLabel')}>
              <div className="flex items-center gap-2">
                <Input type="time" value={ws} onChange={(e) => setWs(e.target.value)} className="h-9 w-28" />
                <span className="text-sm text-muted-foreground">{t('common.to')}</span>
                <Input type="time" value={we} onChange={(e) => setWe(e.target.value)} className="h-9 w-28" />
              </div>
            </Field>
            <Field label={t('camp.editor.dailyCap')} hint={t('camp.editor.dailyCapHint')}>
              <Input type="number" min={1} max={500} value={cap} onChange={(e) => setCap(num(e.target.value, 30))} className="h-9 w-28" />
            </Field>
            <Field label={t('camp.editor.pauseLabel')} hint={t('camp.editor.pauseHint')}>
              <div className="flex items-center gap-2">
                <Input type="number" min={15} value={minD} onChange={(e) => setMinD(num(e.target.value, 60))} className="h-9 w-24" />
                <span className="text-sm text-muted-foreground">{t('common.to')}</span>
                <Input type="number" min={15} value={maxD} onChange={(e) => setMaxD(num(e.target.value, 180))} className="h-9 w-24" />
              </div>
            </Field>
            <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <span className="text-sm font-medium">{t('camp.editor.skipFriends')}</span>
              <Switch checked={skip} onCheckedChange={setSkip} />
            </label>

            {!initial ? (
              <Field label={t('camp.editor.recipients')} hint={t('camp.editor.recipientsHint')}>
                {preCount || preGroups ? (
                  <p className="rounded-lg bg-muted p-2 text-xs">
                    {preCount ? t('camp.editor.prefillPeople', { count: preCount }) : t('camp.editor.prefillGroups', { count: preGroups, onlyNonFriends: prefill?.onlyNonFriends ? t('camp.editor.onlyNonFriends') : '' })}
                  </p>
                ) : null}
                <Textarea value={phones} onChange={(e) => setPhones(e.target.value)} rows={4} placeholder={'0901234567, Lan\n0912345678'} />
              </Field>
            ) : null}
          </div>
        </ScrollArea>
        <SheetFooter className="flex-row justify-end gap-2 border-t">
          {initial ? (
            <Button disabled={busy} onClick={() => submit(false)}>{busy ? <Loader2 className="animate-spin" /> : null}{t('common.save')}</Button>
          ) : (
            <>
              <Button variant="outline" disabled={busy} onClick={() => submit(false)}>{t('bc.editor.saveDraft')}</Button>
              <Button disabled={busy} onClick={() => submit(true)}>{busy ? <Loader2 className="animate-spin" /> : null}{t('bc.editor.saveActivate')}</Button>
            </>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
