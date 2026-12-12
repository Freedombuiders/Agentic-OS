import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Mic, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { DreamScript } from '@aios/shared'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { dreamI18n } from '@/i18n/dream'
import { useLocale } from '@/lib/i18n'
import { fmtTime, studioApi, thumbSrc } from './dream-api'
import { useDreamNav } from './dream-nav'
import { PersonaDialog } from './persona-dialog'
import { ScriptEditor } from './scripts-editor'
import { useStepLabels } from './scripts-labels'
import { NewScriptDialog } from './scripts-new-dialog'

export function ScriptsTab() {
  const { scriptId } = useDreamNav()
  return scriptId === null ? <ScriptList /> : <ScriptEditor id={scriptId} />
}

function ScriptList() {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const stepLabels = useStepLabels()
  const qc = useQueryClient()
  const nav = useDreamNav()
  const [newOpen, setNewOpen] = useState(false)
  const [personaOpen, setPersonaOpen] = useState(false)
  const [del, setDel] = useState<DreamScript | null>(null)
  const q = useQuery({ queryKey: ['dream', 'scripts'], queryFn: studioApi.scripts })
  const remove = useMutation({
    mutationFn: (id: number) => studioApi.deleteScript(id),
    onSuccess: () => { toast.success(t('scripts.deletedToast')); void qc.invalidateQueries({ queryKey: ['dream', 'scripts'] }) },
    onError: (e) => toast.error(e instanceof Error ? e.message : t('scripts.deleteError')),
  })

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">{t('scripts.heading')}</h2>
        <Button variant="outline" onClick={() => setPersonaOpen(true)}><Mic className="size-4" aria-hidden />{t('persona.title')}</Button>
        <Button onClick={() => setNewOpen(true)}><Plus className="size-4" aria-hidden />{t('scripts.newBtn')}</Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
        {q.isLoading && <p className="text-muted-foreground text-sm">{t('common.loading')}</p>}
        {q.isError && <p className="text-destructive text-sm">{t('scripts.loadError')}</p>}
        {q.data?.length === 0 && (
          <div className="text-muted-foreground rounded-[14px] border border-dashed bg-card p-8 text-center text-sm">{t('scripts.empty')}</div>
        )}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {q.data?.map((s) => (
            <div key={s.id} className="hover:bg-muted/40 relative flex gap-3 rounded-[14px] border bg-card shadow-xs p-3">
              {s.idea?.thumbnail && <img src={thumbSrc(s.idea.thumbnail)} alt="" className="h-20 w-14 shrink-0 rounded object-cover" />}
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => nav.openScript(s.id)}>
                <span className="line-clamp-2 font-medium">{s.title || t('scripts.untitled')}</span>
                <span className="mt-1 flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{stepLabels[s.step]}</Badge>
                  <span className="text-muted-foreground text-xs">{t('scripts.editedAt', { time: fmtTime(s.updatedAt, locale) })}</span>
                </span>
                {s.idea && <span className="text-muted-foreground mt-1 line-clamp-1 block text-xs">{t('scripts.ideaPrefix', { title: s.idea.title })}</span>}
              </button>
              <Button variant="ghost" size="icon" className="shrink-0" aria-label={t('scripts.deleteAria', { title: s.title })} onClick={() => setDel(s)}><Trash2 className="size-4" aria-hidden /></Button>
            </div>
          ))}
        </div>
      </div>
      <NewScriptDialog open={newOpen} onOpenChange={setNewOpen} />
      <PersonaDialog open={personaOpen} onOpenChange={setPersonaOpen} />
      <AlertDialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('scripts.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('scripts.deleteDesc', { title: del?.title ?? '' })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => del && remove.mutate(del.id)}>{t('common.delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
