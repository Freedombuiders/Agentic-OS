import { toast } from 'sonner'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { BrainFolderView } from '@aios/shared'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { brainI18n } from '@/i18n/brain'
import { brainApi, errMsg } from './brain-api'

/** Hỏi lại rồi gỡ một brain khỏi cấu hình. Không xoá tệp trên đĩa. `folder` null = đóng. */
export function RemoveFolderDialog({ folder, onClose, onRemoved }: { folder: BrainFolderView | null; onClose: () => void; onRemoved?: (id: string) => void }) {
  const t = brainI18n.useT()
  const qc = useQueryClient()
  const remove = useMutation({
    mutationFn: (id: string) => brainApi.deleteFolder(id).then(() => id),
    onSuccess: (id) => {
      void qc.invalidateQueries({ queryKey: ['brain'] })
      toast.success(t('folders.removed'))
      onRemoved?.(id)
      onClose()
    },
    onError: (e) => { toast.error(errMsg(e)); onClose() },
  })
  return (
    <AlertDialog open={!!folder} onOpenChange={(o) => { if (!o) onClose() }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('folders.removeTitle', { name: folder?.name ?? '' })}</AlertDialogTitle>
          <AlertDialogDescription>{t('folders.removeDesc')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction disabled={remove.isPending} onClick={(e) => { e.preventDefault(); if (folder) remove.mutate(folder.id) }}>{t('folders.removeConfirm')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
