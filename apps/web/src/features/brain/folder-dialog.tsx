import { useEffect, useState } from 'react'
import { FolderSearch } from 'lucide-react'
import { toast } from 'sonner'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { BrainFolderView } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { brainApi, brainKeys, errMsg } from './brain-api'
import { DirPicker } from './dir-picker'

/** Thêm hoặc sửa một thư mục kiến thức. `folder` có = sửa. */
export function FolderDialog({ open, onOpenChange, folder }: { open: boolean; onOpenChange: (o: boolean) => void; folder: BrainFolderView | null }) {
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [path, setPath] = useState('')
  const [description, setDescription] = useState('')
  const [browse, setBrowse] = useState(false)
  useEffect(() => {
    if (!open) return
    setName(folder?.name ?? '')
    setPath(folder?.path ?? '')
    setDescription(folder?.description ?? '')
    setBrowse(false)
  }, [open, folder])

  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), path: path.trim(), description: description.trim() || undefined }
      return folder ? brainApi.updateFolder(folder.id, body) : brainApi.createFolder(body)
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: brainKeys.folders })
      toast.success(folder ? 'Đã lưu thư mục' : 'Đã thêm thư mục')
      onOpenChange(false)
    },
    onError: (e) => toast.error(errMsg(e)),
  })
  const valid = name.trim() !== '' && path.trim() !== ''

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{folder ? 'Sửa thư mục' : 'Thêm thư mục kiến thức'}</DialogTitle>
          <DialogDescription>Trỏ tới một thư mục chứa ghi chú .md, có thể là vault Obsidian. Ứng dụng không xoá hay chuyển file của bạn.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="bf-name">Tên</Label>
            <Input id="bf-name" value={name} onChange={(e) => setName(e.target.value)} className="h-11 md:h-9" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bf-path">Đường dẫn</Label>
            <div className="flex gap-2">
              <Input id="bf-path" value={path} onChange={(e) => setPath(e.target.value)} placeholder="~/Documents/Obsidian/kho" className="h-11 min-w-0 flex-1 font-mono md:h-9" />
              <Button type="button" variant="outline" className="h-11 shrink-0 md:h-9" onClick={() => setBrowse((b) => !b)}><FolderSearch /> Duyệt…</Button>
            </div>
            {browse ? <DirPicker start={path.trim() || undefined} onPick={(p) => { setPath(p); setBrowse(false) }} /> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bf-desc">Mô tả (không bắt buộc)</Label>
            <Input id="bf-desc" value={description} onChange={(e) => setDescription(e.target.value)} className="h-11 md:h-9" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" className="h-11 md:h-9" onClick={() => onOpenChange(false)}>Huỷ</Button>
          <Button className="h-11 md:h-9" disabled={!valid || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Đang lưu…' : 'Lưu'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
