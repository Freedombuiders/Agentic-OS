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
import { analysisStepKey, dreamI18n } from '@/i18n/dream'
import { useLocale } from '@/lib/i18n'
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
  const t = dreamI18n.useT()
  const locale = useLocale()
  const [f, setF] = useState<DreamRuleInput>(DEFAULT)
  const [lastKey, setLastKey] = useState<string>('')
  const key = rule === null ? '' : rule === 'new' ? 'new' : String(rule.id)
  if (open && key !== lastKey) { setLastKey(key); setF(rule && rule !== 'new' ? toInput(rule) : DEFAULT) }
  if (!open && lastKey !== '') setLastKey('')

  const save = useMutation({
    mutationFn: () => (rule && rule !== 'new' ? studioApi.updateRule(rule.id, f) : studioApi.createRule(f)),
    onSuccess: () => { onOpenChange(false); onSaved(); toast.success(t('rules.savedToast')) },
    onError: (e) => toast.error(errMsg(e, locale)),
  })
  const valid = f.name.trim() && [f.minRatio, f.minViews, f.minEngagement, f.maxAgeDays, f.dailyLimit].every(Number.isFinite) && f.maxAgeDays >= 1 && f.dailyLimit >= 1
  const set = (p: Partial<DreamRuleInput>) => setF((x) => ({ ...x, ...p }))
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{rule === 'new' ? t('rules.addTitle') : t('rules.editTitle')}</DialogTitle>
          <DialogDescription>{t('rules.dialogDesc')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="rule-name">{t('rules.nameLabel')}</Label><Input id="rule-name" value={f.name} onChange={(e) => set({ name: e.target.value })} /></div>
          <div className="space-y-1.5">
            <Label>{t('rules.channelLabel')}</Label>
            <Select value={f.channelId ?? ANY} onValueChange={(v) => set({ channelId: v === ANY ? null : v })}>
              <SelectTrigger aria-label={t('rules.channelAria')}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY}>{t('rules.allChannels')}</SelectItem>
                {channels.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumField id="rule-ratio" label={t('rules.minRatio')} value={f.minRatio} step={0.5} onChange={(n) => set({ minRatio: n })} />
            <NumField id="rule-views" label={t('rules.minViews')} value={f.minViews} onChange={(n) => set({ minViews: n })} />
            <NumField id="rule-eng" label={t('rules.minEng')} value={f.minEngagement} step={0.5} onChange={(n) => set({ minEngagement: n })} />
            <NumField id="rule-age" label={t('rules.maxAge')} value={f.maxAgeDays} onChange={(n) => set({ maxAgeDays: n })} />
            <NumField id="rule-limit" label={t('rules.dailyLimit')} value={f.dailyLimit} onChange={(n) => set({ dailyLimit: n })} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => save.mutate()} disabled={!valid || save.isPending}>{t('common.save')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function QueueItem({ videoId, step }: { videoId: string; step: string | null }) {
  const t = dreamI18n.useT()
  const v = useQuery({ queryKey: ['dream', 'video', videoId], queryFn: () => studioApi.video(videoId) })
  return (
    <li className="flex items-center gap-2 text-sm">
      <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate">{v.data?.title ?? videoId}</span>
      <span className="shrink-0 text-xs text-muted-foreground">{step ? (analysisStepKey(step) ? t(analysisStepKey(step)!) : step) : t('rules.queued')}</span>
    </li>
  )
}

export function RulesTab() {
  const t = dreamI18n.useT()
  const locale = useLocale()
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
  const chName = (id: string | null) => (id ? channels.data?.find((c) => c.id === id)?.name ?? id : t('rules.allChannels'))

  const refresh = () => void qc.invalidateQueries({ queryKey: ['dream', 'rules'] })
  const toggle = useMutation({
    mutationFn: (r: DreamRule) => studioApi.updateRule(r.id, { ...toInput(r), active: !r.active }),
    onSuccess: refresh,
    onError: (e) => toast.error(errMsg(e, locale)),
  })
  const remove = useMutation({
    mutationFn: (id: number) => studioApi.deleteRule(id),
    onSuccess: () => { refresh(); toast.success(t('rules.deletedToast')) },
    onError: (e) => toast.error(errMsg(e, locale)),
  })
  const run = useMutation({
    mutationFn: studioApi.runRules,
    onSuccess: (r) => {
      toast.success(t('rules.runToast', { count: r.queued }))
      void qc.invalidateQueries({ queryKey: ['dream', 'analysisQueue'] })
      void qc.invalidateQueries({ queryKey: ['dream', 'rules'] })
      void qc.invalidateQueries({ queryKey: ['dream', 'videos'] })
    },
    onError: (e) => toast.error(errMsg(e, locale)),
  })

  const q = queue.data ?? []
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        <p className="flex-1 text-sm text-muted-foreground">{t('rules.intro')}</p>
        <Button variant="outline" onClick={() => run.mutate()} disabled={run.isPending}>
          {run.isPending ? <Loader2 className="animate-spin" /> : <Play />} {t('rules.runNow')}
        </Button>
        <Button onClick={() => setEditing('new')}><Plus /> {t('rules.addTitle')}</Button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-6">
        {q.length > 0 && (
          <Card className="rounded-[14px] py-3 shadow-xs">
            <CardContent className="space-y-2 px-4">
              <h3 className="text-sm font-medium">{t('rules.analyzingCount', { count: q.length })}</h3>
              <ul className="space-y-1.5">{q.map((a) => <QueueItem key={a.videoId} videoId={a.videoId} step={a.step} />)}</ul>
            </CardContent>
          </Card>
        )}

        {rules.isLoading ? (
          <Skeleton className="h-24" />
        ) : (rules.data ?? []).length === 0 ? (
          <div className="rounded-[14px] border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">{t('rules.empty')}</div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {(rules.data ?? []).map((r) => (
              <Card key={r.id} className="rounded-[14px] py-4 shadow-xs">
                <CardContent className="space-y-3 px-4">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{r.name}</p>
                      <p className="text-xs text-muted-foreground">{chName(r.channelId)}</p>
                    </div>
                    <Button size="icon" variant="ghost" className="size-8" aria-label={t('rules.editAria')} onClick={() => setEditing(r)}><Pencil /></Button>
                    <Button size="icon" variant="ghost" className="size-8" aria-label={t('rules.deleteAria')} onClick={() => setDel(r)}><Trash2 /></Button>
                    <Switch checked={r.active} onCheckedChange={() => toggle.mutate(r)} aria-label={r.active ? t('rules.turnOffAria') : t('rules.turnOnAria')} />
                  </div>
                  <p className="text-sm">
                    {t('rules.summary', { ratio: r.minRatio, views: fmtViews(r.minViews, locale), eng: r.minEngagement, days: r.maxAgeDays })}
                  </p>
                  <p className="text-xs text-muted-foreground">{t('rules.usedToday', { used: r.usedToday, limit: r.dailyLimit })}</p>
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
            <AlertDialogTitle>{t('rules.deleteTitle', { name: del?.name ?? '' })}</AlertDialogTitle>
            <AlertDialogDescription>{t('rules.deleteDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.keep')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => del && remove.mutate(del.id)}>{t('common.delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
