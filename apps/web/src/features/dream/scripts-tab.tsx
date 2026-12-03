import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Mic, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { DreamScript } from '@aios/shared'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { fmtTime, studioApi } from './dream-api'
import { useDreamNav } from './dream-nav'
import { PersonaDialog } from './persona-dialog'
import { ScriptEditor } from './scripts-editor'
import { STEP_LABEL } from './scripts-labels'
import { NewScriptDialog } from './scripts-new-dialog'

export function ScriptsTab() {
  const { scriptId } = useDreamNav()
  return scriptId === null ? <ScriptList /> : <ScriptEditor id={scriptId} />
}

function ScriptList() {
  const qc = useQueryClient()
  const nav = useDreamNav()
  const [newOpen, setNewOpen] = useState(false)
  const [personaOpen, setPersonaOpen] = useState(false)
  const [del, setDel] = useState<DreamScript | null>(null)
  const q = useQuery({ queryKey: ['dream', 'scripts'], queryFn: studioApi.scripts })
  const remove = useMutation({
    mutationFn: (id: number) => studioApi.deleteScript(id),
    onSuccess: () => { toast.success('Đã xoá kịch bản'); void qc.invalidateQueries({ queryKey: ['dream', 'scripts'] }) },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Không xoá được'),
  })

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">Kịch bản</h2>
        <Button variant="outline" onClick={() => setPersonaOpen(true)}><Mic className="size-4" aria-hidden />Giọng của tôi</Button>
        <Button onClick={() => setNewOpen(true)}><Plus className="size-4" aria-hidden />Kịch bản mới</Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
        {q.isLoading && <p className="text-muted-foreground text-sm">Đang tải…</p>}
        {q.isError && <p className="text-destructive text-sm">Không tải được danh sách kịch bản.</p>}
        {q.data?.length === 0 && (
          <div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">Chưa có kịch bản nào. Bấm &quot;Kịch bản mới&quot; để bắt đầu từ một ý tưởng.</div>
        )}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {q.data?.map((s) => (
            <div key={s.id} className="hover:bg-muted/40 relative flex gap-3 rounded-lg border p-3">
              {s.idea?.thumbnail && <img src={s.idea.thumbnail} alt="" className="h-20 w-14 shrink-0 rounded object-cover" />}
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => nav.openScript(s.id)}>
                <span className="line-clamp-2 font-medium">{s.title || 'Chưa đặt tên'}</span>
                <span className="mt-1 flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{STEP_LABEL[s.step]}</Badge>
                  <span className="text-muted-foreground text-xs">Sửa lúc {fmtTime(s.updatedAt)}</span>
                </span>
                {s.idea && <span className="text-muted-foreground mt-1 line-clamp-1 block text-xs">Ý tưởng: {s.idea.title}</span>}
              </button>
              <Button variant="ghost" size="icon" className="shrink-0" aria-label={`Xoá kịch bản ${s.title}`} onClick={() => setDel(s)}><Trash2 className="size-4" aria-hidden /></Button>
            </div>
          ))}
        </div>
      </div>
      <NewScriptDialog open={newOpen} onOpenChange={setNewOpen} />
      <PersonaDialog open={personaOpen} onOpenChange={setPersonaOpen} />
      <AlertDialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xoá kịch bản?</AlertDialogTitle>
            <AlertDialogDescription>&quot;{del?.title}&quot; sẽ bị xoá và không khôi phục được.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Huỷ</AlertDialogCancel>
            <AlertDialogAction onClick={() => del && remove.mutate(del.id)}>Xoá</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
