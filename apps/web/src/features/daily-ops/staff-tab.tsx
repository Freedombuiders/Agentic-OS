import { useState } from 'react'
import { Copy, KeyRound, Pencil, Plus, Trash2, Unlink } from 'lucide-react'
import { toast } from 'sonner'
import type { DopsKpiDef, DopsMetricDef, DopsStaff } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { dailyOpsI18n } from '@/i18n/daily-ops'
import { useCreateStaff, useDopsStaff, useDopsTelegram, useNewCode, usePatchStaff, useUnlink } from './daily-ops-api'
import { BlockSkeleton, Panel } from './parts'

export function StaffTab() {
  const t = dailyOpsI18n.useT()
  const staff = useDopsStaff()
  const tg = useDopsTelegram()
  const patch = usePatchStaff()
  const code = useNewCode()
  const unlink = useUnlink()
  const [edit, setEdit] = useState<DopsStaff | null>(null)
  const [adding, setAdding] = useState(false)
  const bot = tg.data?.botUsername
  const invite = (c: string) => (bot ? `https://t.me/${bot}?start=${c}` : c)
  const copy = async (s: string) => {
    await navigator.clipboard.writeText(s).catch(() => {})
    toast.success(t('staff.copied'))
  }
  return (
    <Panel title={t('tab.staff')} hint={t('staff.howTo')} action={<Button size="sm" onClick={() => setAdding(true)}><Plus />{t('staff.add')}</Button>}>
      {!staff.data ? (
        <BlockSkeleton />
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('staff.name')}</TableHead>
                <TableHead>{t('staff.team')}</TableHead>
                <TableHead>{t('staff.telegram')}</TableHead>
                <TableHead className="text-center">{t('staff.manager')}</TableHead>
                <TableHead className="text-center">{t('staff.active')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {staff.data.map((s) => (
                <TableRow key={s.id} className={s.active ? '' : 'opacity-50'}>
                  <TableCell>
                    <div className="text-sm font-medium">{s.name}</div>
                    <div className="max-w-64 truncate text-[11px] text-muted-foreground">{s.title}</div>
                  </TableCell>
                  <TableCell className="text-sm">{s.team}</TableCell>
                  <TableCell>
                    {s.telegram.linked ? (
                      <div className="flex items-center gap-1.5 text-sm">
                        <span className="text-emerald-600 dark:text-emerald-400">{t('staff.linked')}</span>
                        <span className="text-xs text-muted-foreground">{s.telegram.username ? `@${s.telegram.username}` : s.telegram.name}</span>
                        <Button size="icon-xs" variant="ghost" title={t('staff.unlink')} onClick={() => unlink.mutate(s.id)}><Unlink /></Button>
                      </div>
                    ) : s.linkCode ? (
                      <div className="flex items-center gap-1.5">
                        <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{s.linkCode}</code>
                        <Button size="xs" variant="outline" onClick={() => copy(invite(s.linkCode!))}><Copy />{t('staff.copyLink')}</Button>
                        <Button size="icon-xs" variant="ghost" title={t('staff.newCode')} onClick={() => code.mutate(s.id)}><KeyRound /></Button>
                      </div>
                    ) : (
                      <Button size="xs" variant="outline" onClick={() => code.mutate(s.id)}>{t('staff.newCode')}</Button>
                    )}
                  </TableCell>
                  <TableCell className="text-center"><Switch checked={s.isManager} onCheckedChange={(v) => patch.mutate({ id: s.id, patch: { isManager: v } })} aria-label={t('staff.manager')} /></TableCell>
                  <TableCell className="text-center"><Switch checked={s.active} onCheckedChange={(v) => patch.mutate({ id: s.id, patch: { active: v } })} aria-label={t('staff.active')} /></TableCell>
                  <TableCell className="text-right"><Button size="sm" variant="outline" onClick={() => setEdit(s)}><Pencil />{t('staff.edit')}</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {edit ? <EditDialog key={edit.id} staff={edit} onClose={() => setEdit(null)} /> : null}
      {adding ? <AddDialog onClose={() => setAdding(false)} /> : null}
    </Panel>
  )
}

const kpiToText = (k: DopsKpiDef[]) => k.map((x) => `${x.label} | ${x.target} | ${x.weight}${x.critical ? ' | x' : ''}`).join('\n')
function textToKpi(s: string): DopsKpiDef[] {
  return s
    .split('\n')
    .map((l) => l.split('|').map((p) => p.trim()))
    .filter((p) => p[0])
    .map((p) => ({ label: p[0]!, target: p[1] ?? '', weight: Math.max(0, Math.min(100, Number(p[2]) || 0)), critical: /^(x|có|yes|1|trọng yếu)$/i.test(p[3] ?? '') }))
}

function EditDialog({ staff, onClose }: { staff: DopsStaff; onClose: () => void }) {
  const t = dailyOpsI18n.useT()
  const patch = usePatchStaff()
  const [name, setName] = useState(staff.name)
  const [title, setTitle] = useState(staff.title)
  const [team, setTeam] = useState(staff.team)
  const [email, setEmail] = useState(staff.config.email ?? '')
  const [tasks, setTasks] = useState(staff.config.tasks.join('\n'))
  const [metrics, setMetrics] = useState<DopsMetricDef[]>(staff.config.metrics)
  const [kpis, setKpis] = useState(kpiToText(staff.config.kpis))
  const kpiSum = textToKpi(kpis).reduce((a, k) => a + k.weight, 0)
  const setM = (i: number, p: Partial<DopsMetricDef>) => setMetrics((ms) => ms.map((m, j) => (j === i ? { ...m, ...p } : m)))
  const save = () =>
    patch.mutate(
      { id: staff.id, patch: { name, title, team, config: { email: email.trim().toLowerCase(), tasks: tasks.split('\n').map((x) => x.trim()).filter(Boolean), metrics, kpis: textToKpi(kpis) } } },
      { onSuccess: onClose },
    )
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader><DialogTitle>{staff.name}</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="grid gap-1"><Label>{t('staff.name')}</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="grid gap-1"><Label>{t('staff.title')}</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="grid gap-1"><Label>{t('staff.team')}</Label><Input value={team} onChange={(e) => setTeam(e.target.value)} /></div>
        </div>
        <div className="grid gap-1 sm:w-1/2"><Label htmlFor="st-email">{t('staff.email')}</Label><Input id="st-email" type="email" placeholder="ten@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="grid gap-1"><Label>{t('staff.tasks')}</Label><Textarea rows={5} value={tasks} onChange={(e) => setTasks(e.target.value)} /></div>
        <div className="grid gap-1.5">
          <Label>{t('staff.metrics')}</Label>
          <p className="text-xs text-muted-foreground">{t('staff.metricsHint')}</p>
          {metrics.map((m, i) => (
            <div key={i} className="grid grid-cols-2 items-center gap-1.5 rounded-lg border p-2 sm:grid-cols-[1fr_3fr_1fr_1.2fr_1.2fr_1fr_auto_auto]">
              <Input aria-label={t('staff.metric.key')} placeholder={t('staff.metric.key')} value={m.key} onChange={(e) => setM(i, { key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })} />
              <Input aria-label={t('staff.metric.label')} placeholder={t('staff.metric.label')} value={m.label} onChange={(e) => setM(i, { label: e.target.value })} />
              <Input aria-label={t('staff.metric.unit')} placeholder={t('staff.metric.unit')} value={m.unit} onChange={(e) => setM(i, { unit: e.target.value })} />
              <Select value={m.cadence} onValueChange={(v) => setM(i, { cadence: v as DopsMetricDef['cadence'] })}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="daily">{t('staff.metric.daily')}</SelectItem><SelectItem value="periodic">{t('staff.metric.periodic')}</SelectItem></SelectContent>
              </Select>
              <Select value={m.agg} onValueChange={(v) => setM(i, { agg: v as DopsMetricDef['agg'] })}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="sum">{t('staff.metric.sum')}</SelectItem><SelectItem value="latest">{t('staff.metric.latest')}</SelectItem></SelectContent>
              </Select>
              <Input aria-label={t('staff.metric.target')} placeholder={t('staff.metric.target')} inputMode="decimal" value={m.target ?? ''} onChange={(e) => setM(i, { target: e.target.value.trim() === '' ? null : Number(e.target.value.replace(',', '.')) || 0 })} />
              <label className="flex items-center gap-1 text-[11px] text-muted-foreground"><Switch checked={m.lowerIsBetter} onCheckedChange={(v) => setM(i, { lowerIsBetter: v })} />{t('staff.metric.lower')}</label>
              <Button size="icon-sm" variant="ghost" onClick={() => setMetrics((ms) => ms.filter((_, j) => j !== i))} aria-label="remove"><Trash2 /></Button>
            </div>
          ))}
          <Button size="sm" variant="outline" className="w-fit" onClick={() => setMetrics((ms) => [...ms, { key: `so_${ms.length + 1}`, label: '', unit: '', cadence: 'periodic', agg: 'latest', target: null, lowerIsBetter: false }])}>
            <Plus />{t('staff.metric.add')}
          </Button>
        </div>
        <div className="grid gap-1">
          <Label>{t('staff.kpis')}</Label>
          <p className="text-xs text-muted-foreground">{t('staff.kpisHint')} · <span className={kpiSum === 100 ? 'text-emerald-600' : 'text-amber-600'}>{t('staff.kpiSum', { n: kpiSum })}</span></p>
          <Textarea rows={7} className="font-mono text-xs" value={kpis} onChange={(e) => setKpis(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('staff.cancel')}</Button>
          <Button disabled={patch.isPending} onClick={save}>{t('staff.save')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function AddDialog({ onClose }: { onClose: () => void }) {
  const t = dailyOpsI18n.useT()
  const create = useCreateStaff()
  const [id, setId] = useState('')
  const [name, setName] = useState('')
  const [title, setTitle] = useState('')
  const [team, setTeam] = useState('')
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t('staff.add')}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1"><Label>{t('staff.name')}</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="grid gap-1"><Label>{t('staff.id')}</Label><Input value={id} onChange={(e) => setId(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} /></div>
          <div className="grid gap-1"><Label>{t('staff.title')}</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="grid gap-1"><Label>{t('staff.team')}</Label><Input value={team} onChange={(e) => setTeam(e.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('staff.cancel')}</Button>
          <Button disabled={create.isPending || !id || !name} onClick={() => create.mutate({ id, name, title, team, isManager: false, config: { email: '', tasks: [], metrics: [], kpis: [] } }, { onSuccess: onClose })}>{t('staff.save')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
