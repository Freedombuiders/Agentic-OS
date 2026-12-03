import { useState } from 'react'
import { ArrowRight, Lightbulb, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import type { DreamVideoFull } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { kaneI18n } from '@/i18n/kane'
import { kaneApi, useFormats, useKaneMutation } from './kane-api'

const NO_FORMAT = '_none'

/** Hai nút "→ Format" và "→ Ý tưởng" trên thẻ video Dream 100. */
export function KaneVideoActions({ v }: { v: DreamVideoFull }) {
  const t = kaneI18n.useT()
  const [open, setOpen] = useState(false)
  const [formatId, setFormatId] = useState('')
  const [ideaOpen, setIdeaOpen] = useState(false)
  const [ideaFormat, setIdeaFormat] = useState(NO_FORMAT)
  const formats = useFormats()
  const toGsb = useKaneMutation(() => kaneApi.gsbFromVideo({ videoId: v.id, formatId }), { ok: () => { toast.success(t('videoAct.gsbToast')); setOpen(false) } })
  const toIdea = useKaneMutation(() => kaneApi.createIdea({ title: v.title, videoId: v.id, formatId: ideaFormat === NO_FORMAT ? null : ideaFormat }), { ok: () => { toast.success(t('videoAct.ideaToast')); setIdeaOpen(false) } })
  return (
    <div className="flex gap-1.5 pt-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <Button size="xs" variant="outline" onClick={() => setOpen(true)}><ArrowRight /> {t('videoAct.formatBtn')}</Button>
      <Button size="xs" variant="outline" onClick={() => setIdeaOpen(true)}><Lightbulb /> {t('videoAct.ideaBtn')}</Button>
      <Dialog open={ideaOpen} onOpenChange={setIdeaOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('videoAct.ideaDialogTitle')}</DialogTitle>
            <DialogDescription>{t('videoAct.ideaDialogDesc')}</DialogDescription>
          </DialogHeader>
          <p className="line-clamp-2 text-sm font-medium">{v.title}</p>
          <div className="space-y-1.5">
            <Label htmlFor={`idea-f-${v.id}`}>{t('videoAct.formatLabel')}</Label>
            <Select value={ideaFormat} onValueChange={setIdeaFormat}>
              <SelectTrigger id={`idea-f-${v.id}`} className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value={NO_FORMAT}>{t('ideas.dlg.noFormat')}</SelectItem>{(formats.data ?? []).map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIdeaOpen(false)}>{t('common.cancel')}</Button>
            <Button disabled={toIdea.isPending} onClick={() => toIdea.mutate(undefined)}>{toIdea.isPending ? <Loader2 className="animate-spin" /> : null} {t('videoAct.ideaCreate')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('videoAct.dialogTitle')}</DialogTitle>
            <DialogDescription>{t('videoAct.dialogDesc')}</DialogDescription>
          </DialogHeader>
          <p className="line-clamp-2 text-sm font-medium">{v.title}</p>
          <div className="space-y-1.5">
            <Label htmlFor={`gsb-f-${v.id}`}>{t('videoAct.formatLabel')}</Label>
            <Select value={formatId} onValueChange={setFormatId}>
              <SelectTrigger id={`gsb-f-${v.id}`} className="w-full"><SelectValue placeholder={t('videoAct.chooseFormat')} /></SelectTrigger>
              <SelectContent>{(formats.data ?? []).map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
            </Select>
            {formats.data?.length === 0 ? <p className="text-xs text-muted-foreground">{t('videoAct.noFormats')}</p> : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
            <Button disabled={!formatId || toGsb.isPending} onClick={() => toGsb.mutate(undefined)}>{toGsb.isPending ? <Loader2 className="animate-spin" /> : null} {t('videoAct.addToGsb')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
