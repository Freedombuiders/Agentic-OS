// Tab Pipeline: Kanban theo giai đoạn (kéo thả) + chế độ danh sách.
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { CalendarClock, LayoutGrid, List, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import type { CrmDeal, CrmStage } from '@aios/shared'
import { useLocale } from '@/lib/i18n'
import { crmI18n } from '@/i18n/crm'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { crmApi, useCrmMutation, useCrmSettings, useDeals } from '../../crm-api'
import { dateVi, money, norm, today } from '../../lib/format'
import { Empty, Stat, useConfirm } from '../../ui/common'
import { DealSheet } from './deal-sheet'
import { NewDealDialog, StageSelect, WonDialog, type WonResult } from './deal-dialogs'
import { stageLabel } from '../../lib/labels'

type Status = 'open' | 'won' | 'lost' | 'all'

export function PipelineScreen() {
  const t = crmI18n.useT()
  const locale = useLocale()
  const { settings } = useCrmSettings()
  const [params, setParams] = useSearchParams()
  const [status, setStatus] = useState<Status>('all')
  const [q, setQ] = useState('')
  const [owner, setOwner] = useState('all')
  const [view, setView] = useState<'kanban' | 'list'>('kanban')
  const [creating, setCreating] = useState<string | null>(null)
  const [won, setWon] = useState<CrmDeal | null>(null)
  const [override, setOverride] = useState<Record<number, string>>({})
  const [dragId, setDragId] = useState<number | null>(null)
  const [overCol, setOverCol] = useState<string | null>(null)
  const { ask, dialog } = useConfirm()

  const dealsQ = useDeals({ status: 'all' })
  const update = useCrmMutation(crmApi.updateDeal)
  const stages = settings.stages
  const stageOf = (d: CrmDeal) => override[d.id] ?? d.stage
  const all = useMemo(() => (dealsQ.data?.items ?? []).map((d) => ({ ...d, stage: override[d.id] ?? d.stage })), [dealsQ.data, override])
  const kindOf = (id: string) => stages.find((s) => s.id === id)?.kind ?? 'open'

  const owners = useMemo(() => [...new Set([...settings.owners, ...all.map((d) => d.owner)].filter(Boolean))], [settings.owners, all])
  const filtered = useMemo(() => {
    const nq = norm(q)
    return all.filter((d) => {
      if (status !== 'all' && kindOf(d.stage) !== status) return false
      if (owner !== 'all' && d.owner !== owner) return false
      if (nq && !norm(`${d.title} ${d.contactName ?? ''} ${d.companyName ?? ''} ${d.product}`).includes(nq)) return false
      return true
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, status, owner, q, stages])

  const stats = useMemo(() => {
    let open = 0, weighted = 0, wonCount = 0
    const month = today().slice(0, 7)
    for (const d of all) {
      const st = stages.find((s) => s.id === d.stage)
      if (!st) continue
      if (st.kind === 'open') { open += d.valueVnd ?? 0; weighted += (d.valueVnd ?? 0) * (st.probability / 100) }
      if (st.kind === 'won' && (d.closedAt ?? d.updatedAt).slice(0, 7) === month) wonCount++
    }
    return { open, weighted, wonCount }
  }, [all, stages])

  const openId = Number(params.get('id')) || null
  const openDeal = all.find((d) => d.id === openId) ?? null
  const setOpen = (id: number | null) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (id) n.set('id', String(id)); else n.delete('id')
      return n
    })

  /** Ghi đổi giai đoạn; lỗi → thẻ về chỗ cũ. */
  const commit = (d: CrmDeal, stage: string, extra: Record<string, unknown> = {}, after?: () => void) => {
    setOverride((o) => ({ ...o, [d.id]: stage }))
    update.mutate([d.id, { stage, ...extra }], {
      onSuccess: after,
      onSettled: () => setOverride((o) => { const n = { ...o }; delete n[d.id]; return n }),
    })
  }

  const move = async (d: CrmDeal, stage: string) => {
    if (stage === stageOf(d)) return
    const kind = kindOf(stage)
    if (kind === 'lost') {
      const reason = await ask<string>({
        title: t('pipeline.lostTitle', { title: d.title }),
        description: t('pipeline.lostDesc'),
        input: { label: t('pipeline.lostReasonRequired'), required: true },
        confirmText: t('pipeline.markAsLost'),
      })
      if (!reason) return
      commit(d, stage, { lostReason: reason })
    } else if (kind === 'won') setWon(d)
    else commit(d, stage)
  }

  const winStage = stages.find((s) => s.kind === 'won')?.id
  const confirmWon = (r: WonResult) => {
    const d = won
    if (!d || !winStage) return
    setWon(null)
    commit(d, winStage, { closedAt: r.closedAt, valueVnd: r.valueVnd }, async () => {
      if (!r.createContract) return
      try {
        await crmApi.createContract({
          title: d.title, contactId: d.contactId, companyId: d.companyId, dealId: d.id, status: 'da-ky',
          signedAt: r.closedAt, valueVnd: r.valueVnd, seller: settings.userName,
          payments: r.valueVnd ? [{ label: t('contracts.singlePayment'), dueDate: r.closedAt, amountVnd: r.valueVnd }] : [],
        })
        toast.success(t('contracts.created'))
      } catch (e) {
        toast.error(e instanceof Error ? e.message : t('contracts.createError'))
      }
    })
  }

  const loading = dealsQ.isLoading

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="shrink-0 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <Stat label={t('pipeline.stat.open')} value={money(stats.open, '0 ₫', locale)} />
          <Stat label={t('pipeline.stat.forecast')} value={money(stats.weighted, '0 ₫', locale)} />
          <Stat label={t('pipeline.stat.wonMonth')} value={stats.wonCount} tone="good" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-40 flex-1 sm:max-w-xs">
            <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input className="pl-8" placeholder={t('pipeline.searchPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Select value={status} onValueChange={(v) => setStatus(v as Status)}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('common.all')}</SelectItem>
              <SelectItem value="open">{t('pipeline.status.open')}</SelectItem>
              <SelectItem value="won">{t('pipeline.status.won')}</SelectItem>
              <SelectItem value="lost">{t('pipeline.status.lost')}</SelectItem>
            </SelectContent>
          </Select>
          <Select value={owner} onValueChange={setOwner}>
            <SelectTrigger className="w-40"><SelectValue placeholder={t('field.owner')} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('contacts.allOwners')}</SelectItem>
              {owners.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="ml-auto flex gap-1.5">
            <Button variant={view === 'kanban' ? 'secondary' : 'outline'} size="icon" onClick={() => setView('kanban')} aria-label={t('pipeline.viewKanban')}><LayoutGrid className="size-4" /></Button>
            <Button variant={view === 'list' ? 'secondary' : 'outline'} size="icon" onClick={() => setView('list')} aria-label={t('pipeline.viewList')}><List className="size-4" /></Button>
            <Button onClick={() => setCreating('')}><Plus className="size-4" /> {t('field.deal')}</Button>
          </div>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      ) : dealsQ.isError ? (
        <Empty>{t('pipeline.loadError')}</Empty>
      ) : view === 'kanban' ? (
        <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto pb-4">
          {stages.map((s) => (
            <Column
              key={s.id}
              stage={s}
              deals={filtered.filter((d) => d.stage === s.id)}
              stages={stages}
              highlight={overCol === s.id}
              onOver={(on) => setOverCol(on ? s.id : null)}
              onDrop={() => {
                setOverCol(null)
                const d = all.find((x) => x.id === dragId)
                setDragId(null)
                if (d) void move(d, s.id)
              }}
              onDragStart={setDragId}
              onOpen={(d) => setOpen(d.id)}
              onMove={move}
              onAdd={() => setCreating(s.id)}
              dragging={dragId}
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Empty>{t('pipeline.empty')}</Empty>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('field.deal')}</TableHead><TableHead>{t('pipeline.col.contactCompany')}</TableHead><TableHead>{t('field.stage')}</TableHead>
                  <TableHead className="text-right">{t('field.value')}</TableHead><TableHead>{t('field.expectedClose')}</TableHead><TableHead>{t('field.ownerShort')}</TableHead><TableHead>{t('contacts.col.nextTask')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((d) => (
                  <TableRow key={d.id} className="cursor-pointer" onClick={() => setOpen(d.id)}>
                    <TableCell className="font-medium">{d.title}</TableCell>
                    <TableCell>{[d.contactName, d.companyName].filter(Boolean).join(' · ')}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}><StageSelect value={d.stage} stages={stages} onChange={(v) => void move(d, v)} className="h-8 w-36" /></TableCell>
                    <TableCell className="text-right tabular-nums">{money(d.valueVnd, '—', locale)}</TableCell>
                    <TableCell className={cn(isLate(d, stages) && 'font-medium text-destructive')}>{dateVi(d.expectedClose, locale)}</TableCell>
                    <TableCell>{d.owner}</TableCell>
                    <TableCell className={cn(d.nextTaskDue && d.nextTaskDue.slice(0, 10) < today() && 'text-destructive')}>{dateVi(d.nextTaskDue, locale)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      <NewDealDialog key={creating ?? 'none'} open={creating !== null} onOpenChange={(o) => !o && setCreating(null)} defaultStage={creating || undefined} onCreated={(d) => setOpen(d.id)} />
      <WonDialog deal={won} onCancel={() => setWon(null)} onConfirm={confirmWon} />
      <DealSheet deal={openDeal} onClose={() => setOpen(null)} onStageChange={(d, s) => void move(d, s)} />
      {dialog}
    </div>
  )
}

function isLate(d: CrmDeal, stages: CrmStage[]) {
  return !!d.expectedClose && d.expectedClose.slice(0, 10) < today() && stages.find((s) => s.id === d.stage)?.kind === 'open'
}

interface ColProps {
  stage: CrmStage
  deals: CrmDeal[]
  stages: CrmStage[]
  highlight: boolean
  dragging: number | null
  onOver: (on: boolean) => void
  onDrop: () => void
  onDragStart: (id: number | null) => void
  onOpen: (d: CrmDeal) => void
  onMove: (d: CrmDeal, stage: string) => void
  onAdd: () => void
}

function Column({ stage, deals, stages, highlight, dragging, onOver, onDrop, onDragStart, onOpen, onMove, onAdd }: ColProps) {
  const t = crmI18n.useT()
  const locale = useLocale()
  const total = deals.reduce((s, d) => s + (d.valueVnd ?? 0), 0)
  const label = stageLabel(stage.label, locale)
  return (
    <div
      className={cn('flex max-h-full w-72 shrink-0 flex-col overflow-hidden rounded-lg border bg-muted/30', highlight && 'border-primary bg-primary/5')}
      onDragOver={(e) => { e.preventDefault(); onOver(true) }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) onOver(false) }}
      onDrop={(e) => { e.preventDefault(); onDrop() }}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2">
        <div className="min-w-0">
          <p className={cn('truncate text-sm font-medium', stage.kind === 'won' && 'text-emerald-600 dark:text-emerald-400', stage.kind === 'lost' && 'text-muted-foreground')}>
            {label} <span className="text-xs font-normal text-muted-foreground">({deals.length})</span>
          </p>
          <p className="text-[11px] tabular-nums text-muted-foreground">{money(total, '0 ₫', locale)}</p>
        </div>
        <Button size="icon" variant="ghost" className="size-7" onClick={onAdd} aria-label={t('pipeline.addToStageAria', { stage: label })}><Plus className="size-4" /></Button>
      </div>
      <div className="flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain p-2 md:min-h-0">
        {deals.map((d) => (
          <Card key={d.id} deal={d} stages={stages} late={isLate(d, stages)} fade={dragging === d.id} onDragStart={onDragStart} onOpen={onOpen} onMove={onMove} />
        ))}
        {deals.length === 0 && <p className="py-4 text-center text-xs text-muted-foreground">{t('pipeline.col.empty')}</p>}
      </div>
    </div>
  )
}

function Card({ deal: d, stages, late, fade, onDragStart, onOpen, onMove }: { deal: CrmDeal; stages: CrmStage[]; late: boolean; fade: boolean; onDragStart: (id: number | null) => void; onOpen: (d: CrmDeal) => void; onMove: (d: CrmDeal, s: string) => void }) {
  const t = crmI18n.useT()
  const locale = useLocale()
  const who = [d.contactName, d.companyName].filter(Boolean).join(' · ')
  const taskLate = !!d.nextTaskDue && d.nextTaskDue.slice(0, 10) < today()
  return (
    <div
      draggable
      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(d.id)); onDragStart(d.id) }}
      onDragEnd={() => onDragStart(null)}
      onClick={() => onOpen(d)}
      className={cn('cursor-pointer space-y-1.5 rounded-md border bg-card p-2.5 text-sm shadow-xs hover:border-primary/50', fade && 'opacity-40')}
    >
      <p className="font-medium leading-snug">{d.title}</p>
      {who && <p className="truncate text-xs text-muted-foreground">{who}</p>}
      <p className="font-semibold tabular-nums">{money(d.valueVnd, '—', locale)}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
        {d.expectedClose && <span className={cn('inline-flex items-center gap-1', late && 'font-medium text-destructive')}><CalendarClock className="size-3" />{dateVi(d.expectedClose, locale)}</span>}
        {d.owner && <span>{d.owner}</span>}
        {d.nextTaskDue && <span className={cn(taskLate && 'font-medium text-destructive')}>{t('pipeline.taskDue', { date: dateVi(d.nextTaskDue, locale) })}</span>}
      </div>
      <div onClick={(e) => e.stopPropagation()}>
        <StageSelect value={d.stage} stages={stages} onChange={(s) => onMove(d, s)} className="h-7 w-full text-xs" />
      </div>
    </div>
  )
}
