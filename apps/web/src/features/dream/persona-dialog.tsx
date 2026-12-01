import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { DEFAULT_PERSONA, type DreamPersona } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { studioApi } from './dream-api'

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Có lỗi xảy ra')

export function PersonaDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const q = useQuery({ queryKey: ['dream', 'persona'], queryFn: studioApi.persona, enabled: open })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {q.data ? <PersonaForm key={String(open)} initial={q.data} onOpenChange={onOpenChange} /> : <p className="text-muted-foreground text-sm">Đang tải…</p>}
      </DialogContent>
    </Dialog>
  )
}

function PersonaForm({ initial, onOpenChange }: { initial: DreamPersona; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient()
  const [form, setForm] = useState<DreamPersona>(initial ?? DEFAULT_PERSONA)

  const save = useMutation({
    mutationFn: () => studioApi.savePersona({ ...form, targetSeconds: Math.min(1800, Math.max(10, Math.round(form.targetSeconds) || 60)) }),
    onSuccess: (p) => {
      qc.setQueryData(['dream', 'persona'], p)
      toast.success('Đã lưu giọng của bạn')
      onOpenChange(false)
    },
    onError: (e) => toast.error(errMsg(e)),
  })

  return (
    <>
        <DialogHeader>
          <DialogTitle>Giọng của tôi</DialogTitle>
          <DialogDescription>GenBot dùng mô tả này mỗi khi viết hook và kịch bản cho bạn.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="persona-voice">Mô tả giọng của bạn</Label>
            <Textarea
              id="persona-voice"
              rows={8}
              value={form.voice}
              onChange={(e) => setForm({ ...form, voice: e.target.value })}
              placeholder={'Ví dụ:\n- Xưng "mình", gọi người xem là "bạn"\n- Ngách: nội thất cho căn hộ nhỏ\n- Khán giả: người trẻ mới mua nhà\n- Câu cửa miệng: "Nghe có vẻ vô lý, nhưng..."\n- Không nói: hứa hẹn làm giàu nhanh, chê đối thủ'}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="persona-sec">Độ dài mục tiêu (giây)</Label>
              <Input id="persona-sec" type="number" min={10} max={1800} value={form.targetSeconds} onChange={(e) => setForm({ ...form, targetSeconds: Number(e.target.value) })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="persona-lang">Ngôn ngữ</Label>
              <Input id="persona-lang" value={form.language} maxLength={40} onChange={(e) => setForm({ ...form, language: e.target.value })} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Đóng</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending ? 'Đang lưu…' : 'Lưu'}</Button>
        </DialogFooter>
    </>
  )
}
