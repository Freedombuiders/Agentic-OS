import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { DreamHook } from '@aios/shared'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { errMsg } from './analysis-common'
import { fmtViews, studioApi } from './dream-api'
import { useDreamNav } from './dream-nav'

const ALL = 'all'

function AddHookDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const [category, setCategory] = useState('')
  const [formula, setFormula] = useState('')
  const [example, setExample] = useState('')
  const add = useMutation({
    mutationFn: () => studioApi.saveHook({ category: category.trim(), formula: formula.trim(), example: example.trim() }),
    onSuccess: () => { setCategory(''); setFormula(''); setExample(''); onOpenChange(false); onDone(); toast.success('Đã thêm hook.') },
    onError: (e) => toast.error(errMsg(e)),
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Thêm hook tay</DialogTitle>
          <DialogDescription>Tự ghi một mẫu hook bạn thấy hay.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="hook-cat">Loại hook</Label><Input id="hook-cat" placeholder="Ví dụ: Câu hỏi gây tò mò" value={category} onChange={(e) => setCategory(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="hook-formula">Công thức</Label><Input id="hook-formula" placeholder="Ví dụ: Bạn đang làm [việc] sai cách" value={formula} onChange={(e) => setFormula(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="hook-example">Câu ví dụ</Label><Textarea id="hook-example" rows={3} value={example} onChange={(e) => setExample(e.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button onClick={() => add.mutate()} disabled={!category.trim() || !formula.trim() || add.isPending}>Thêm</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function HookCard({ h, onOpen, onDelete }: { h: DreamHook; onOpen: () => void; onDelete: () => void }) {
  return (
    <Card className={`gap-2 py-3 ${h.videoId ? 'cursor-pointer hover:bg-muted/40' : ''}`} onClick={h.videoId ? onOpen : undefined}>
      <CardContent className="space-y-2 px-3">
        <div className="flex gap-2">
          {h.thumbnail ? <img src={h.thumbnail} alt="" referrerPolicy="no-referrer" className="h-12 w-9 shrink-0 rounded object-cover" /> : <div className="h-12 w-9 shrink-0 rounded bg-muted" />}
          <div className="min-w-0 flex-1 space-y-1">
            <p className="truncate text-xs text-muted-foreground">{h.sourceHandle ? `${h.sourceHandle} · ${fmtViews(h.sourceViews)} lượt xem` : 'Hook tự thêm'}</p>
            <Badge variant="secondary">{h.category}</Badge>
          </div>
          <div className="flex shrink-0 gap-0.5" onClick={(e) => e.stopPropagation()}>
            <Button size="icon" variant="ghost" className="size-7" aria-label="Chép công thức" onClick={() => navigator.clipboard.writeText(h.formula).then(() => toast.success('Đã chép công thức.'), () => toast.error('Không chép được.'))}><Copy /></Button>
            <Button size="icon" variant="ghost" className="size-7" aria-label="Xoá hook" onClick={onDelete}><Trash2 /></Button>
          </div>
        </div>
        <p className="text-sm font-semibold leading-snug">{h.formula}</p>
        {h.example && <p className="text-sm italic text-muted-foreground">"{h.example}"</p>}
      </CardContent>
    </Card>
  )
}

export function HooksTab() {
  const nav = useDreamNav()
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [cat, setCat] = useState(ALL)
  const [addOpen, setAddOpen] = useState(false)
  const [del, setDel] = useState<DreamHook | null>(null)

  const q = useQuery({ queryKey: ['dream', 'hooks', search.trim()], queryFn: () => studioApi.hooks(search) })
  const all = q.data ?? []
  const cats = [...new Set(all.map((h) => h.category))].sort()
  const shown = all.filter((h) => cat === ALL || h.category === cat)
  const groups = new Map<string, DreamHook[]>()
  for (const h of shown) groups.set(h.category, [...(groups.get(h.category) ?? []), h])

  const refresh = () => void qc.invalidateQueries({ queryKey: ['dream', 'hooks'] })
  const remove = useMutation({
    mutationFn: (id: number) => studioApi.deleteHook(id),
    onSuccess: () => { refresh(); toast.success('Đã xoá hook.') },
    onError: (e) => toast.error(errMsg(e)),
  })

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Input aria-label="Tìm hook" placeholder="Tìm hook…" className="w-64" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select value={cat} onValueChange={setCat}>
          <SelectTrigger aria-label="Lọc theo loại hook" className="w-52"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Mọi loại hook</SelectItem>
            {cats.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button className="ml-auto" onClick={() => setAddOpen(true)}><Plus /> Thêm hook tay</Button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-6">
        {q.isLoading ? (
          <div className="grid gap-3 md:grid-cols-3"><Skeleton className="h-32" /><Skeleton className="h-32" /><Skeleton className="h-32" /></div>
        ) : shown.length === 0 ? (
          <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
            {all.length === 0
              ? 'Kho hook đang trống. Mở phân tích một video rồi bấm phím H để lưu hook của video đó vào đây, hoặc bấm "Thêm hook tay".'
              : 'Không có hook nào khớp.'}
          </div>
        ) : (
          [...groups.entries()].map(([name, list]) => (
            <section key={name} className="space-y-2">
              <h3 className="text-sm font-medium">{name} <span className="text-muted-foreground">({list.length})</span></h3>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {list.map((h) => <HookCard key={h.id} h={h} onOpen={() => h.videoId && nav.openAnalysis(h.videoId)} onDelete={() => setDel(h)} />)}
              </div>
            </section>
          ))
        )}
      </div>

      <AddHookDialog open={addOpen} onOpenChange={setAddOpen} onDone={refresh} />
      <AlertDialog open={!!del} onOpenChange={(o) => { if (!o) setDel(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xoá hook này?</AlertDialogTitle>
            <AlertDialogDescription>{del?.formula}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Giữ lại</AlertDialogCancel>
            <AlertDialogAction onClick={() => del && remove.mutate(del.id)}>Xoá</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
