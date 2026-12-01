import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { fmtViews, studioApi } from './dream-api'

/** Chọn nhiều mẫu hook trong kho để sinh hook mới. */
export function HookPickerDialog({ open, onOpenChange, busy, onConfirm }: {
  open: boolean
  onOpenChange: (o: boolean) => void
  busy: boolean
  onConfirm: (ids: number[]) => void
}) {
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<number[]>([])
  const hooks = useQuery({ queryKey: ['dream', 'hooks', q], queryFn: () => studioApi.hooks(q), enabled: open })
  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 12 ? p : [...p, id]))
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Chọn mẫu hook</DialogTitle>
          <DialogDescription>Chọn tối đa 12 mẫu trong kho. GenBot sẽ viết hook mới theo công thức của các mẫu này.</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="text-muted-foreground absolute top-2.5 left-2.5 size-4" aria-hidden />
          <Input className="pl-8" placeholder="Tìm mẫu hook…" aria-label="Tìm mẫu hook" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="grid max-h-[50vh] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
          {hooks.isLoading && <p className="text-muted-foreground text-sm">Đang tải…</p>}
          {hooks.data?.length === 0 && <p className="text-muted-foreground text-sm">Kho hook chưa có mẫu nào.</p>}
          {hooks.data?.map((h) => {
            const on = picked.includes(h.id)
            return (
              <button key={h.id} type="button" onClick={() => toggle(h.id)} aria-pressed={on}
                className={cn('flex gap-2 rounded-lg border p-2 text-left text-sm transition', on ? 'border-primary ring-primary/40 ring-2' : 'hover:bg-muted/50')}>
                {h.thumbnail && <img src={h.thumbnail} alt="" className="h-16 w-10 shrink-0 rounded object-cover" />}
                <span className="min-w-0 flex-1">
                  <span className="text-muted-foreground block text-xs">{h.category}{h.sourceHandle ? ` · ${h.sourceHandle}` : ''}{h.sourceViews !== null ? ` · ${fmtViews(h.sourceViews)} lượt xem` : ''}</span>
                  <span className="line-clamp-3">{h.example || h.formula}</span>
                </span>
                {on && <Check className="text-primary size-4 shrink-0" aria-hidden />}
              </button>
            )
          })}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Đóng</Button>
          <Button disabled={busy || picked.length === 0} onClick={() => onConfirm(picked)}>
            {busy ? 'Đang sinh hook…' : `Sinh hook (${picked.length})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
