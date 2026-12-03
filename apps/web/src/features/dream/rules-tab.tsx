import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { DreamRule, DreamRuleInput } from '@aios/shared'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { errMsg } from './analysis-common'
import { fmtViews, studioApi } from './dream-api'

const ANY = '_any'
const DEFAULT: DreamRuleInput = { name: '', channelId: null, minRatio: 3, minViews: 1000, minEngagement: 0, maxAgeDays: 30, dailyLimit: 5, active: true }

const toInput = (r: DreamRule): DreamRuleInput => ({
  name: r.name, channelId: r.channelId, minRatio: r.minRatio, minViews: r.minViews, minEngagement: r.minEngagement,
  maxAgeDays: r.maxAgeDays, dailyLimit: r.dailyLimit, active: r.active,
})

function NumField({ id, label, value, onChange, step }: { id: string; label: string; value: number; onChange: (n: number) => void; step?: number }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" min={0} step={step} value={Number.isFinite(value) ? value : ''} onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))} />
    </div>
  )
}

function RuleDialog({ rule, open, onOpenChange, channels, onSaved }: {
  rule: DreamRule | 'new' | null; open: boolean; onOpenChange: (o: boolean) => void
  channels: { id: string; name: string }[]; onSaved: () => void
}) {
  const [f, setF] = useState<DreamRuleInput>(DEFAULT)
  const [lastKey, setLastKey] = useState<string>('')
  const key = rule === null ? '' : rule === 'new' ? 'new' : String(rule.id)
  if (open && key !== lastKey) { setLastKey(key); setF(rule && rule !== 'new' ? toInput(rule) : DEFAULT) }
  if (!open && lastKey !== '') setLastKey('')

  const save = useMutation({
    mutationFn: () => (rule && rule !== 'new' ? studioApi.updateRule(rule.id, f) : studioApi.createRule(f)),
    onSuccess: () => { onOpenChange(false); onSaved(); toast.success('Đã lưu quy tắc.') },
    onError: (e) => toast.error(errMsg(e)),
  })
  const valid = f.name.trim() && [f.minRatio, f.minViews, f.minEngagement, f.maxAgeDays, f.dailyLimit].every(Number.isFinite) && f.maxAgeDays >= 1 && f.dailyLimit >= 1
  const set = (p: Partial<DreamRuleInput>) => setF((x) => ({ ...x, ...p }))
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{rule === 'new' ? 'Thêm quy tắc' : 'Sửa quy tắc'}</DialogTitle>
          <DialogDescription>Video khớp mọi điều kiện sẽ được tự phân tích.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="rule-name">Tên quy tắc</Label><Input id="rule-name" value={f.name} onChange={(e) => set({ name: e.target.value })} /></div>
          <div className="space-y-1.5">
            <Label>Kênh</Label>
            <Select value={f.channelId ?? ANY} onValueChange={(v) => set({ channelId: v === ANY ? null : v })}>
              <SelectTrigger aria-label="Kênh áp dụng"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY}>Mọi kênh</SelectItem>
                {channels.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumField id="rule-ratio" label="Hệ số × tối thiểu" value={f.minRatio} step={0.5} onChange={(n) => set({ minRatio: n })} />
            <NumField id="rule-views" label="Lượt xem tối thiểu" value={f.minViews} onChange={(n) => set({ minViews: n })} />
            <NumField id="rule-eng" label="Tương tác tối thiểu (%)" value={f.minEngagement} step={0.5} onChange={(n) => set({ minEngagement: n })} />
            <NumField id="rule-age" label="Đăng trong (ngày)" value={f.maxAgeDays} onChange={(n) => set({ maxAgeDays: n })} />
            <NumField id="rule-limit" label="Giới hạn mỗi ngày" value={f.dailyLimit} onChange={(n) => set({ dailyLimit: n })} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => save.mutate()} disabled={!valid || save.isPending}>Lưu</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function QueueItem({ videoId, step }: { videoId: string; step: string | null }) {
  const v = useQuery({ queryKey: ['dream', 'video', videoId], queryFn: () => studioApi.video(videoId) })
  return (
    <li className="flex items-center gap-2 text-sm">
      <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate">{v.data?.title ?? videoId}</span>
      <span className="shrink-0 text-xs text-muted-foreground">{step ?? 'Đang xếp hàng'}</span>
    </li>
  )
}

export function RulesTab() {
  const qc = useQueryClient()
  const [editing, setEditing] = useState<DreamRule | 'new' | null>(null)
  const [del, setDel] = useState<DreamRule | null>(null)

  const rules = useQuery({ queryKey: ['dream', 'rules'], queryFn: studioApi.rules })
  const channels = useQuery({ queryKey: ['dream', 'channels', 'full'], queryFn: studioApi.channels })
  const queue = useQuery({
    queryKey: ['dream', 'analysisQueue'],
    queryFn: studioApi.analysisQueue,
    refetchInterval: (q) => ((q.state.data?.length ?? 0) > 0 ? 3000 : false),
  })
  const chName = (id: string | null) => (id ? channels.data?.find((c) => c.id === id)?.name ?? id : 'Mọi kênh')

  const refresh = () => void qc.invalidateQueries({ queryKey: ['dream', 'rules'] })
  const toggle = useMutation({
    mutationFn: (r: DreamRule) => studioApi.updateRule(r.id, { ...toInput(r), active: !r.active }),
    onSuccess: refresh,
    onError: (e) => toast.error(errMsg(e)),
  })
  const remove = useMutation({
    mutationFn: (id: number) => studioApi.deleteRule(id),
    onSuccess: () => { refresh(); toast.success('Đã xoá quy tắc.') },
    onError: (e) => toast.error(errMsg(e)),
  })
  const run = useMutation({
    mutationFn: studioApi.runRules,
    onSuccess: (r) => {
      toast.success(`Đã đưa ${r.queued} video vào hàng đợi phân tích`)
      void qc.invalidateQueries({ queryKey: ['dream', 'analysisQueue'] })
      void qc.invalidateQueries({ queryKey: ['dream', 'rules'] })
      void qc.invalidateQueries({ queryKey: ['dream', 'videos'] })
    },
    onError: (e) => toast.error(errMsg(e)),
  })

  const q = queue.data ?? []
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        <p className="flex-1 text-sm text-muted-foreground">Sau mỗi lượt quét, video khớp quy tắc được tự phân tích và đưa vào Ý tưởng.</p>
        <Button variant="outline" onClick={() => run.mutate()} disabled={run.isPending}>
          {run.isPending ? <Loader2 className="animate-spin" /> : <Play />} Chạy quy tắc ngay
        </Button>
        <Button onClick={() => setEditing('new')}><Plus /> Thêm quy tắc</Button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-6">
        {q.length > 0 && (
          <Card className="py-3">
            <CardContent className="space-y-2 px-4">
              <h3 className="text-sm font-medium">Đang phân tích ({q.length})</h3>
              <ul className="space-y-1.5">{q.map((a) => <QueueItem key={a.videoId} videoId={a.videoId} step={a.step} />)}</ul>
            </CardContent>
          </Card>
        )}

        {rules.isLoading ? (
          <Skeleton className="h-24" />
        ) : (rules.data ?? []).length === 0 ? (
          <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">Chưa có quy tắc nào. Bấm "Thêm quy tắc" để video vượt trội tự được phân tích.</div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {(rules.data ?? []).map((r) => (
              <Card key={r.id} className="py-4">
                <CardContent className="space-y-3 px-4">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{r.name}</p>
                      <p className="text-xs text-muted-foreground">{chName(r.channelId)}</p>
                    </div>
                    <Button size="icon" variant="ghost" className="size-8" aria-label="Sửa quy tắc" onClick={() => setEditing(r)}><Pencil /></Button>
                    <Button size="icon" variant="ghost" className="size-8" aria-label="Xoá quy tắc" onClick={() => setDel(r)}><Trash2 /></Button>
                    <Switch checked={r.active} onCheckedChange={() => toggle.mutate(r)} aria-label={r.active ? 'Tắt quy tắc' : 'Bật quy tắc'} />
                  </div>
                  <p className="text-sm">
                    Hệ số từ x{r.minRatio} · từ {fmtViews(r.minViews)} lượt xem · tương tác từ {r.minEngagement}% · đăng trong {r.maxAgeDays} ngày
                  </p>
                  <p className="text-xs text-muted-foreground">Hôm nay đã dùng {r.usedToday}/{r.dailyLimit}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <RuleDialog rule={editing} open={editing !== null} onOpenChange={(o) => { if (!o) setEditing(null) }} channels={(channels.data ?? []).map((c) => ({ id: c.id, name: c.name }))} onSaved={refresh} />
      <AlertDialog open={!!del} onOpenChange={(o) => { if (!o) setDel(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xoá quy tắc "{del?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>Video đã phân tích rồi vẫn được giữ nguyên.</AlertDialogDescription>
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
