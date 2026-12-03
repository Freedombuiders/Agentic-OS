import { useState } from 'react'
import { Check, Copy, Download, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import type { StudioJob } from '@aios/shared'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { studioI18n } from '@/i18n/studio'

export function VideoDialog({ job, onClose }: { job: StudioJob | null; onClose: () => void }) {
  const t = studioI18n.useT()
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    if (!job?.outputPath) return
    try { await navigator.clipboard.writeText(job.outputPath); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { toast.error(t('jobDialog.copyError')) }
  }
  return (
    <Dialog open={!!job} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle className="truncate">{job?.title}</DialogTitle><DialogDescription>{job?.templateName}</DialogDescription></DialogHeader>
        {job?.videoUrl ? <video key={job.videoUrl} src={job.videoUrl} controls className="max-h-[60vh] w-full rounded-md bg-black" /> : <p className="text-sm text-muted-foreground">{t('jobDialog.noVideo')}</p>}
        {job?.outputPath ? (
          <div className="flex items-center gap-2 rounded-md border p-2">
            <code className="min-w-0 flex-1 truncate text-xs" title={job.outputPath}>{job.outputPath}</code>
            <Button size="icon" variant="ghost" onClick={copy} aria-label={t('jobDialog.copyPath')}>{copied ? <Check /> : <Copy />}</Button>
          </div>
        ) : null}
        <DialogFooter>
          {job?.videoUrl ? <Button asChild><a href={job.videoUrl} download={`${job.title}.mp4`}><Download /> {t('jobDialog.downloadMp4')}</a></Button> : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function ReviseDialog({ job, busy, onSend, onClose }: { job: StudioJob | null; busy: boolean; onSend: (msg: string) => void; onClose: () => void }) {
  const t = studioI18n.useT()
  const [msg, setMsg] = useState('')
  return (
    <Dialog open={!!job} onOpenChange={(o) => { if (!o) { onClose(); setMsg('') } }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t('jobDialog.reviseTitle')}</DialogTitle><DialogDescription>{t('jobDialog.reviseDesc', { title: job?.title ?? '' })}</DialogDescription></DialogHeader>
        <Textarea rows={5} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={t('jobDialog.revisePlaceholder')} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('common.close')}</Button>
          <Button disabled={!msg.trim() || busy} onClick={() => { onSend(msg.trim()); setMsg('') }}>{busy ? <Loader2 className="animate-spin" /> : null} {t('jobDialog.sendToBot')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function DeleteDialog({ job, onConfirm, onClose }: { job: StudioJob | null; onConfirm: () => void; onClose: () => void }) {
  const t = studioI18n.useT()
  return (
    <AlertDialog open={!!job} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{t('jobDialog.deleteTitle')}</AlertDialogTitle><AlertDialogDescription>{t('jobDialog.deleteDesc', { title: job?.title ?? '' })}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>{t('jobDialog.keep')}</AlertDialogCancel><AlertDialogAction onClick={onConfirm}>{t('common.delete')}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
