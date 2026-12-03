import { useState } from 'react'
import { ArrowRight, Lightbulb, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import type { DreamVideoFull } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { kaneApi, useFormats, useKaneMutation } from './kane-api'

/** Hai nút "→ Format" và "→ Ý tưởng" trên thẻ video Dream 100. */
export function KaneVideoActions({ v }: { v: DreamVideoFull }) {
  const [open, setOpen] = useState(false)
  const [formatId, setFormatId] = useState('')
  const formats = useFormats()
  const toGsb = useKaneMutation(() => kaneApi.gsbFromVideo({ videoId: v.id, formatId }), { ok: () => { toast.success('Đã thêm video vào bảng GSB của format.'); setOpen(false) } })
  const toIdea = useKaneMutation(() => kaneApi.createIdea({ title: v.title, videoId: v.id }), { ok: 'Đã thêm vào Ý tưởng.' })
  return (
    <div className="flex gap-1.5 pt-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <Button size="xs" variant="outline" onClick={() => setOpen(true)}><ArrowRight /> Format</Button>
      <Button size="xs" variant="outline" disabled={toIdea.isPending} onClick={() => toIdea.mutate(undefined)}>
        {toIdea.isPending ? <Loader2 className="animate-spin" /> : <Lightbulb />} Ý tưởng
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Thêm vào format</DialogTitle>
            <DialogDescription>Video này sẽ thành một dòng trong bảng Gold–Silver–Bronze của format. Hạng tự tính từ hệ số.</DialogDescription>
          </DialogHeader>
          <p className="line-clamp-2 text-sm font-medium">{v.title}</p>
          <div className="space-y-1.5">
            <Label htmlFor={`gsb-f-${v.id}`}>Format</Label>
            <Select value={formatId} onValueChange={setFormatId}>
              <SelectTrigger id={`gsb-f-${v.id}`} className="w-full"><SelectValue placeholder="Chọn format" /></SelectTrigger>
              <SelectContent>{(formats.data ?? []).map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
            </Select>
            {formats.data?.length === 0 ? <p className="text-xs text-muted-foreground">Chưa có format nào. Tạo ở tab 2 · Format.</p> : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Huỷ</Button>
            <Button disabled={!formatId || toGsb.isPending} onClick={() => toGsb.mutate(undefined)}>{toGsb.isPending ? <Loader2 className="animate-spin" /> : null} Thêm vào GSB</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
