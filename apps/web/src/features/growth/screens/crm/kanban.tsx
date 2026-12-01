import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { useGrowthDb } from '../../growth-api'
import { Callout, Empty } from '../../ui/common'
import { RefSelect } from '../../ui/field-form'
import { LEAD_STAGES, STAGE_DESC, STAGE_LABEL, funnelCounts, funnelRates, leadGrade } from '../../domain/crm'
import { dateVi, norm, pct } from '../../lib/format'
import { leadDate } from '../../domain/crm'
import type { useCrm } from './use-crm'

type Crm = ReturnType<typeof useCrm>

export function Kanban({ crm, selected, onOpen }: { crm: Crm; selected: string; onOpen: (id: string) => void }) {
  const db = useGrowthDb()!
  const [q, setQ] = useState('')
  const [camp, setCamp] = useState('')
  const [over, setOver] = useState('')
  const [adding, setAdding] = useState(false)
  const [dupOnly, setDupOnly] = useState(false)
  const leads = db.list('lead').filter((l) => (!camp || l.campaignId === camp) && (!dupOnly || l.duplicateOf) && (!q || norm(`${l.name} ${l.phone} ${l.email} ${l.area} ${l.id}`).includes(norm(q))))
  const rates = funnelRates(funnelCounts(leads))
  const campaigns = db.list('campaign')
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input className="h-8 max-w-56 text-xs" placeholder="Tìm lead…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select value={camp || '_'} onValueChange={(v) => setCamp(v === '_' ? '' : v)}>
          <SelectTrigger size="sm" className="h-8 w-auto text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="_">Mọi chiến dịch</SelectItem>
            {campaigns.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name || c.id}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" variant={dupOnly ? 'default' : 'outline'} onClick={() => setDupOnly(!dupOnly)}>
          Chỉ lead trùng
        </Button>
        <Button size="sm" className="ml-auto" onClick={() => setAdding(true)}>
          <Plus /> Thêm lead
        </Button>
      </div>
      {leads.length === 0 && <Empty>Chưa có lead. Bấm “+ Thêm lead” hoặc chuyển hồ sơ từ Bước 0.</Empty>}
      <div className="flex gap-3 overflow-x-auto pb-2">
        {LEAD_STAGES.map((st, i) => {
          const col = leads.filter((l) => l.stage === st)
          const r = rates[i]!
          return (
            <div
              key={st}
              className={cn('w-64 shrink-0 rounded-lg border bg-muted/30 p-2', over === st && 'ring-2 ring-primary')}
              onDragOver={(e) => {
                e.preventDefault()
                setOver(st)
              }}
              onDragLeave={() => setOver('')}
              onDrop={(e) => {
                e.preventDefault()
                setOver('')
                const id = e.dataTransfer.getData('text/kw-lead')
                if (id) void crm.moveStage(id, st)
              }}
            >
              <div className="mb-1 flex items-center justify-between text-xs font-semibold" title={STAGE_DESC[st]}>
                <span>{STAGE_LABEL[st]}</span>
                <Badge variant="secondary">{col.length}</Badge>
              </div>
              <p className="mb-2 min-h-8 text-[11px] text-muted-foreground">{STAGE_DESC[st]}</p>
              <p className="mb-2 text-[11px] text-muted-foreground">{r.rate !== null ? `đi tiếp ${r.count}/${r.prev} · ${pct(r.rate, 0)}` : ' '}</p>
              <div className="space-y-2">
                {col.map((l) => {
                  const g = leadGrade(l.score)
                  return (
                    <div
                      key={l.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/kw-lead', l.id)
                        e.dataTransfer.effectAllowed = 'move'
                      }}
                      onClick={() => onOpen(l.id)}
                      className={cn('cursor-grab rounded-md border bg-background p-2 text-xs shadow-xs', selected === l.id && 'ring-2 ring-primary', l.duplicateOf && 'border-destructive/50')}
                    >
                      <div className="font-medium">{l.name || '(chưa đặt tên)'}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {l.phone || l.email || l.area || l.id} · {dateVi(leadDate(l))}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <Badge variant={g.confirmed && (g.grade === 'A' || g.grade === 'B') ? 'default' : 'outline'}>
                          {g.total ?? '?'} · {g.label}
                        </Badge>
                        {l.duplicateOf && <Badge variant="destructive">trùng {l.duplicateOf}</Badge>}
                        {l.customerId && <Badge variant="secondary">khách</Badge>}
                      </div>
                      <div className="mt-1.5" onClick={(e) => e.stopPropagation()}>
                        <Select value={l.stage} onValueChange={(v) => void crm.moveStage(l.id, v)}>
                          <SelectTrigger size="sm" className="h-7 w-full text-[11px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {LEAD_STAGES.map((s) => (
                              <SelectItem key={s} value={s}>
                                {STAGE_LABEL[s]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <AddLead open={adding} onClose={() => setAdding(false)} crm={crm} onCreated={onOpen} defaultCampaign={camp} />
    </div>
  )
}

function AddLead({ open, onClose, crm, onCreated, defaultCampaign }: { open: boolean; onClose: () => void; crm: Crm; onCreated: (id: string) => void; defaultCampaign: string }) {
  const db = useGrowthDb()!
  const [f, setF] = useState({ name: '', phone: '', email: '', area: '', campaignId: '', channelId: '', contentId: '', whoHypothesisId: '' })
  const camp = f.campaignId || defaultCampaign
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p })
  const campaign = camp ? db.get('campaign', camp) : undefined
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Thêm lead</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ['name', 'Tên *'],
              ['phone', 'Số điện thoại'],
              ['email', 'Email'],
              ['area', 'Khu vực'],
            ] as const
          ).map(([k, label]) => (
            <div key={k} className="space-y-1">
              <Label className="text-xs">{label}</Label>
              <Input value={f[k]} onChange={(e) => set({ [k]: e.target.value })} />
            </div>
          ))}
          <div className="space-y-1">
            <Label className="text-xs">Chiến dịch</Label>
            <RefSelect kind="campaign" value={camp} onChange={(v) => set({ campaignId: v })} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Kênh</Label>
            <RefSelect kind="channel" value={f.channelId} onChange={(v) => set({ channelId: v })} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Nội dung</Label>
            <RefSelect kind="content" value={f.contentId} onChange={(v) => set({ contentId: v })} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Giả thuyết WHO</Label>
            <RefSelect kind="who" value={f.whoHypothesisId || campaign?.whoHypothesisId || ''} onChange={(v) => set({ whoHypothesisId: v })} />
          </div>
        </div>
        <Callout tone="info">Lead trùng SĐT / email với lead cũ sẽ được đánh dấu trùng và không tính vào KPI.</Callout>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Huỷ
          </Button>
          <Button
            disabled={!f.name.trim()}
            onClick={() =>
              void crm.addLead({ ...f, campaignId: camp, whoHypothesisId: f.whoHypothesisId || campaign?.whoHypothesisId || '' }).then((r) => {
                setF({ name: '', phone: '', email: '', area: '', campaignId: '', channelId: '', contentId: '', whoHypothesisId: '' })
                onClose()
                onCreated(r.id)
              })
            }
          >
            + Lead
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
