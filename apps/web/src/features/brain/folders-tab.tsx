import { useState } from 'react'
import { Gem, GitBranch, Pencil, Plus, RefreshCw, Trash2, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { BrainFolderView } from '@aios/shared'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { AccessTable } from './access-table'
import { brainApi, errMsg, useAccess } from './brain-api'
import { FolderDialog } from './folder-dialog'

export function FoldersTab({ folders }: { folders: BrainFolderView[] }) {
  const qc = useQueryClient()
  const [editing, setEditing] = useState<BrainFolderView | null>(null)
  const [dialog, setDialog] = useState(false)
  const [removing, setRemoving] = useState<BrainFolderView | null>(null)
  const access = useAccess()
  const botNames = new Map((access.data ?? []).map((a) => [a.botId, a.botName]))
  const names = (ids: string[]) => (ids.length ? ids.map((id) => botNames.get(id) ?? id).join(', ') : 'không bot nào')
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['brain'] })
  }
  const remove = useMutation({
    mutationFn: (id: string) => brainApi.deleteFolder(id),
    onSuccess: () => { refresh(); toast.success('Đã gỡ thư mục khỏi Kho kiến thức'); setRemoving(null) },
    onError: (e) => { toast.error(errMsg(e)); setRemoving(null) },
  })
  const reindex = useMutation({
    mutationFn: () => brainApi.reindex(undefined, true),
    onSuccess: (r) => { refresh(); toast.success(`Đã đánh chỉ mục lại: ${r.indexed} ghi chú, bỏ ${r.removed}`) },
    onError: (e) => toast.error(errMsg(e)),
  })

  return (
    <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain pb-6">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Thư mục kiến thức</h2>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="h-11 md:h-9" disabled={reindex.isPending || !folders.length} onClick={() => reindex.mutate()}><RefreshCw className={reindex.isPending ? 'animate-spin' : ''} /> Đánh chỉ mục lại</Button>
            <Button className="h-11 md:h-9" onClick={() => { setEditing(null); setDialog(true) }}><Plus /> Thêm thư mục</Button>
          </div>
        </div>
        {!folders.length ? (
          <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">Chưa có thư mục nào. Bấm Thêm thư mục để trỏ tới thư mục ghi chú hoặc vault Obsidian.</div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {folders.map((f) => (
              <Card key={f.id} className="gap-0 py-0">
                <CardContent className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-semibold">{f.name}</h3>
                      <p className="break-all font-mono text-xs text-muted-foreground">{f.path}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button size="icon" variant="ghost" className="size-11 md:size-9" aria-label={`Sửa ${f.name}`} onClick={() => { setEditing(f); setDialog(true) }}><Pencil /></Button>
                      <Button size="icon" variant="ghost" className="size-11 md:size-9" aria-label={`Gỡ ${f.name}`} onClick={() => setRemoving(f)}><Trash2 /></Button>
                    </div>
                  </div>
                  {f.description ? <p className="text-sm text-muted-foreground">{f.description}</p> : null}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!f.exists ? <Badge variant="destructive"><TriangleAlert /> Không thấy trên máy</Badge> : null}
                    {f.isVault ? <Badge variant="secondary"><Gem /> Vault Obsidian</Badge> : null}
                    {f.isGitRepo ? <Badge variant="secondary"><GitBranch /> Git</Badge> : null}
                    <Badge variant="outline">{f.docs} ghi chú</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Bot đọc: {names(f.readers)} · Bot ghi: {names(f.writers)}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Quyền của bot</h2>
        <AccessTable folders={folders} />
      </section>

      <FolderDialog open={dialog} onOpenChange={setDialog} folder={editing} />
      <AlertDialog open={!!removing} onOpenChange={(o) => { if (!o) setRemoving(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Gỡ thư mục &quot;{removing?.name}&quot;?</AlertDialogTitle>
            <AlertDialogDescription>
              Chỉ gỡ khỏi Kho kiến thức và xoá chỉ mục. Các file trên ổ đĩa không bị xoá, bạn có thể thêm lại thư mục này bất cứ lúc nào.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Huỷ</AlertDialogCancel>
            <AlertDialogAction disabled={remove.isPending} onClick={(e) => { e.preventDefault(); if (removing) remove.mutate(removing.id) }}>Gỡ thư mục</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

