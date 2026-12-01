import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { ExpertAccount, ExpertPerson, ExpertPersonInput } from '@aios/shared'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { errMsg, expertsApi, fmtNum, fmtTime, PLATFORM_LABEL } from './experts-api'

const EMPTY: ExpertPersonInput = { name: '', why: '', github: '', reddit: '', x: '' }
const PLACEHOLDER = { github: 'karpathy hoặc github.com/karpathy', reddit: 'spez hoặc reddit.com/user/spez', x: '@karpathy hoặc x.com/karpathy' } as const

function PersonDialog({ person, onClose }: { person: ExpertPerson | 'new' | null; onClose: () => void }) {
  const qc = useQueryClient()
  const initial: ExpertPersonInput = person && person !== 'new'
    ? { name: person.name, why: person.why ?? '', ...Object.fromEntries(person.accounts.map((a) => [a.platform, a.handle])) }
    : EMPTY
  const [form, setForm] = useState<ExpertPersonInput>(initial)
  const save = useMutation({
    mutationFn: () => (person && person !== 'new' ? expertsApi.updatePerson(person.id, form) : expertsApi.addPerson(form)),
    onSuccess: (people) => {
      qc.setQueryData(['experts', 'people'], people)
      void qc.invalidateQueries({ queryKey: ['experts', 'overview'] })
      toast.success('Đã lưu.')
      onClose()
    },
    onError: (e) => toast.error(errMsg(e)),
  })
  const set = (k: keyof ExpertPersonInput) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))
  return (
    <Dialog open={!!person} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{person === 'new' ? 'Thêm chuyên gia' : 'Sửa chuyên gia'}</DialogTitle>
          <DialogDescription>Nhập một đến ba tài khoản (tên hoặc link hồ sơ). Để trống nền tảng nào thì không theo dõi nền tảng đó.</DialogDescription>
        </DialogHeader>
        <form id="person-form" className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
          <div className="space-y-1"><Label htmlFor="p-name">Tên</Label><Input id="p-name" value={form.name} onChange={set('name')} maxLength={80} required /></div>
          <div className="space-y-1"><Label htmlFor="p-why">Vì sao theo dõi (không bắt buộc)</Label><Input id="p-why" value={form.why ?? ''} onChange={set('why')} maxLength={300} /></div>
          {(['github', 'reddit', 'x'] as const).map((p) => (
            <div key={p} className="space-y-1"><Label htmlFor={`p-${p}`}>{PLATFORM_LABEL[p]}</Label><Input id={`p-${p}`} value={form[p] ?? ''} onChange={set(p)} placeholder={PLACEHOLDER[p]} /></div>
          ))}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Huỷ</Button>
          <Button type="submit" form="person-form" disabled={save.isPending}>Lưu</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function AccountRowView({ a }: { a: ExpertAccount }) {
  const qc = useQueryClient()
  const toggle = useMutation({
    mutationFn: () => expertsApi.setAccountStatus(a.id, a.status === 'active' ? 'paused' : 'active'),
    onSuccess: (r) => qc.setQueryData(['experts', 'people'], r.people),
    onError: (e) => toast.error(errMsg(e)),
  })
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <Badge variant="outline">{PLATFORM_LABEL[a.platform]}</Badge>
      <a href={a.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">{a.handle}<ExternalLink className="size-3" /></a>
      {a.status === 'paused' ? <Badge variant="secondary">Tạm dừng</Badge> : null}
      {a.status === 'error' ? <Badge variant="destructive">Ngừng quét</Badge> : null}
      <span className="text-xs text-muted-foreground">
        {a.posts} bài{a.median !== null ? ` · trung vị ${fmtNum(a.median)}` : ''}{a.source ? ` · nguồn ${a.source}` : ''} · {fmtTime(a.lastScanAt)}
      </span>
      {a.lastError ? <span className="text-xs text-destructive">{a.lastError}</span> : null}
      <Button variant="ghost" size="sm" className="ml-auto h-7" onClick={() => toggle.mutate()} disabled={toggle.isPending}>
        {a.status === 'active' ? <><Pause /> Tạm dừng</> : <><Play /> {a.status === 'error' ? 'Quét lại' : 'Bật lại'}</>}
      </Button>
    </li>
  )
}

export function PeopleTab() {
  const qc = useQueryClient()
  const people = useQuery({ queryKey: ['experts', 'people'], queryFn: expertsApi.people })
  const [editing, setEditing] = useState<ExpertPerson | 'new' | null>(null)
  const [removing, setRemoving] = useState<ExpertPerson | null>(null)
  const remove = useMutation({
    mutationFn: (id: string) => expertsApi.deletePerson(id),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['experts'] }); toast.success('Đã xoá.') },
    onError: (e) => toast.error(errMsg(e)),
  })
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Người bạn theo dõi trên GitHub, Reddit, X. Tài khoản lỗi 3 ngày liền sẽ ngừng quét cho tới khi bạn bấm Quét lại.</p>
        <Button size="sm" onClick={() => setEditing('new')}><Plus /> Thêm chuyên gia</Button>
      </div>
      {people.isLoading ? <Skeleton className="h-32 w-full" /> : people.data?.length ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {people.data.map((p) => (
            <Card key={p.id}>
              <CardContent className="space-y-2 py-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{p.name}</p>
                    {p.why ? <p className="text-xs text-muted-foreground">{p.why}</p> : null}
                  </div>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" className="size-8" aria-label={`Sửa ${p.name}`} onClick={() => setEditing(p)}><Pencil /></Button>
                    <Button variant="ghost" size="icon" className="size-8" aria-label={`Xoá ${p.name}`} onClick={() => setRemoving(p)}><Trash2 /></Button>
                  </div>
                </div>
                <ul className="space-y-1.5">{p.accounts.map((a) => <AccountRowView key={a.id} a={a} />)}</ul>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">Chưa theo dõi ai. Bấm Thêm chuyên gia.</CardContent></Card>
      )}
      {editing ? <PersonDialog key={editing === 'new' ? 'new' : editing.id} person={editing} onClose={() => setEditing(null)} /> : null}
      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xoá {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>Các tài khoản và mọi bài đã quét của người này sẽ bị xoá. Báo cáo cũ giữ nguyên.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Huỷ</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (removing) remove.mutate(removing.id); setRemoving(null) }}>Xoá</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
