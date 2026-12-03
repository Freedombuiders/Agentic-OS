import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { brainI18n } from '@/i18n/brain'
import { ApiError } from '@/lib/api'
import { errMsg, useSaveFile } from './brain-api'

export function NewNoteDialog({ folder, open, onOpenChange, onCreated }: {
  folder: string
  open: boolean
  onOpenChange: (o: boolean) => void
  onCreated: (path: string) => void
}) {
  const t = brainI18n.useT()
  const save = useSaveFile()
  const [path, setPath] = useState('')
  const [content, setContent] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = () => {
    let p = path.trim().replace(/^\/+/, '')
    if (!p) return setError(t('newNote.errEmpty'))
    if (p.includes('..') || p.includes('\\')) return setError(t('newNote.errInvalid'))
    if (!/\.md$/i.test(p)) p += '.md'
    setError(null)
    save.mutate({ folder, path: p, content }, {
      onSuccess: () => {
        toast.success(t('newNote.created'))
        setPath('')
        setContent('')
        onOpenChange(false)
        onCreated(p)
      },
      onError: (e) => setError(e instanceof ApiError && e.status === 409 ? t('newNote.errExists') : errMsg(e)),
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('newNote.title')}</DialogTitle>
          <DialogDescription>{t('newNote.desc')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="bn-path">{t('newNote.pathLabel')}</Label>
            <Input id="bn-path" value={path} onChange={(e) => setPath(e.target.value)} placeholder={t('newNote.pathPlaceholder')} className="h-11 md:h-9" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bn-content">{t('newNote.contentLabel')}</Label>
            <Textarea id="bn-content" value={content} onChange={(e) => setContent(e.target.value)} className="min-h-40 font-mono text-sm" />
          </div>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" className="h-11 md:h-9" onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
          <Button className="h-11 md:h-9" disabled={save.isPending} onClick={submit}>{save.isPending ? t('newNote.creating') : t('newNote.create')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
