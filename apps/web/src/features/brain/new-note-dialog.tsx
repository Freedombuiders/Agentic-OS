import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ApiError } from '@/lib/api'
import { errMsg, useSaveFile } from './brain-api'

export function NewNoteDialog({ folder, open, onOpenChange, onCreated }: {
  folder: string
  open: boolean
  onOpenChange: (o: boolean) => void
  onCreated: (path: string) => void
}) {
  const save = useSaveFile()
  const [path, setPath] = useState('')
  const [content, setContent] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = () => {
    let p = path.trim().replace(/^\/+/, '')
    if (!p) return setError('Nhập đường dẫn ghi chú, ví dụ ghi-chu/y-tuong.md')
    if (p.includes('..') || p.includes('\\')) return setError('Đường dẫn không hợp lệ')
    if (!/\.md$/i.test(p)) p += '.md'
    setError(null)
    save.mutate({ folder, path: p, content }, {
      onSuccess: () => {
        toast.success('Đã tạo ghi chú')
        setPath('')
        setContent('')
        onOpenChange(false)
        onCreated(p)
      },
      onError: (e) => setError(e instanceof ApiError && e.status === 409 ? 'Đã có ghi chú ở đường dẫn này. Chọn tên khác.' : errMsg(e)),
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Ghi chú mới</DialogTitle>
          <DialogDescription>Đường dẫn tính từ gốc thư mục. Có thể gõ thêm thư mục con, ví dụ ghi-chu/y-tuong.md.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="bn-path">Đường dẫn</Label>
            <Input id="bn-path" value={path} onChange={(e) => setPath(e.target.value)} placeholder="ghi-chu/y-tuong.md" className="h-11 md:h-9" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bn-content">Nội dung (markdown)</Label>
            <Textarea id="bn-content" value={content} onChange={(e) => setContent(e.target.value)} className="min-h-40 font-mono text-sm" />
          </div>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" className="h-11 md:h-9" onClick={() => onOpenChange(false)}>Huỷ</Button>
          <Button className="h-11 md:h-9" disabled={save.isPending} onClick={submit}>{save.isPending ? 'Đang tạo…' : 'Tạo ghi chú'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
