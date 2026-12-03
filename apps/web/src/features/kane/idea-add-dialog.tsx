import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { KANE_MEDIA, type KaneMedia } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { kaneI18n } from '@/i18n/kane'
import { useKaneLabels } from './labels-en'
import { kaneApi, useFormats, useKaneMutation } from './kane-api'

const NONE = '_none'

/** Chủ tự thêm một ý tưởng (nguồn manual). */
export function IdeaAddDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = kaneI18n.useT()
  const labels = useKaneLabels()
  const formats = useFormats()
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [formatId, setFormatId] = useState(NONE)
  const [media, setMedia] = useState(NONE)
  const save = useKaneMutation(
    () => kaneApi.createIdea({ title: title.trim(), summary, formatId: formatId === NONE ? null : formatId, media: media === NONE ? null : (media as KaneMedia) }),
    { keys: [['kane', 'ideas']], ok: t('ideas.add.toast') },
  )
  const submit = () => save.mutate(undefined, { onSuccess: () => { setTitle(''); setSummary(''); setFormatId(NONE); setMedia(NONE); onOpenChange(false) } })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={(e) => { e.preventDefault(); if (title.trim()) submit() }} className="space-y-3">
          <DialogHeader><DialogTitle>{t('ideas.add.title')}</DialogTitle></DialogHeader>
          <div className="space-y-1.5"><Label htmlFor="ia-title">{t('ideas.dlg.fieldTitle')}</Label><Input id="ia-title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="ia-sum">{t('ideas.dlg.summary')}</Label><Textarea id="ia-sum" rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ia-fmt">{t('ideas.dlg.format')}</Label>
              <Select value={formatId} onValueChange={setFormatId}>
                <SelectTrigger id="ia-fmt" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value={NONE}>{t('ideas.dlg.noFormat')}</SelectItem>{(formats.data ?? []).map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ia-media">{t('ideas.dlg.media')}</Label>
              <Select value={media} onValueChange={setMedia}>
                <SelectTrigger id="ia-media" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value={NONE}>{t('ideas.dlg.notSet')}</SelectItem>{KANE_MEDIA.map((m) => <SelectItem key={m} value={m}>{labels.media[m]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={!title.trim() || save.isPending}>{save.isPending ? <Loader2 className="animate-spin" /> : null} {t('common.save')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
