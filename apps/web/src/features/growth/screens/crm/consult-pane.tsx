import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { growthApi, useGrowthActions, useGrowthDb, useRecordEditor } from '../../growth-api'
import { Callout, DEMO_LABEL, Empty, SaveIndicator, Section } from '../../ui/common'
import { CONSULT_PARTS, CONSULT_STATUS, consultationMarkdown, emptyParts } from '../../domain/crm'
import { dateTimeVi } from '../../lib/format'
import type { useCrm } from './use-crm'

type Crm = ReturnType<typeof useCrm>

export function ConsultPane({ crm, selected, onOpen }: { crm: Crm; selected: string; onOpen: (id: string) => void }) {
  const db = useGrowthDb()!
  const [lead, setLead] = useState('')
  const list = db.list('consultation').sort((a, b) => String(b.scheduledAt).localeCompare(String(a.scheduledAt)))
  return (
    <div className="space-y-4">
      <Section title="Lịch tư vấn 30 phút">
        <div className="flex flex-wrap gap-2">
          <Select value={lead || '_'} onValueChange={(v) => setLead(v === '_' ? '' : v)}>
            <SelectTrigger size="sm" className="h-8 min-w-48 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_">— lead —</SelectItem>
              {db
                .list('lead')
                .filter((l) => !l.duplicateOf)
                .map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.name} ({l.id})
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          <Button size="sm" disabled={!lead} onClick={() => void crm.schedule(lead).then((r) => onOpen(r.id))}>
            + Đặt lịch
          </Button>
        </div>
        {list.length === 0 ? (
          <div className="mt-3">
            <Empty>Chưa có lịch tư vấn.</Empty>
          </div>
        ) : (
          <ul className="mt-3 space-y-1 text-sm">
            {list.map((c) => (
              <li key={c.id}>
                <button type="button" className={cn('underline', selected === c.id && 'font-semibold')} onClick={() => onOpen(c.id)}>
                  {c.id}
                </button>{' '}
                · {db.get('lead', c.leadId)?.name ?? '—'} · hẹn {dateTimeVi(c.scheduledAt)} · {CONSULT_STATUS[c.status] ?? c.status}
              </li>
            ))}
          </ul>
        )}
      </Section>
      {selected && db.get('consultation', selected) && <ConsultForm key={selected} id={selected} crm={crm} />}
    </div>
  )
}

function ConsultForm({ id, crm }: { id: string; crm: Crm }) {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const ed = useRecordEditor('consultation', id)
  const [part, setPart] = useState('c1')
  const r = ed.record
  if (!r) return null
  const parts = (r.parts?.length ? r.parts : emptyParts()) as { partId: string; notes: string; verified: Record<string, boolean>; probesAsked: string[] }[]
  const def = CONSULT_PARTS.find((p) => p.id === part)!
  const cur = parts.find((p) => p.partId === part) ?? { partId: part, notes: '', verified: {}, probesAsked: [] }
  const setPartData = (p: Partial<typeof cur>) => ed.set({ parts: [...parts.filter((x) => x.partId !== part), { ...cur, ...p }] })
  const lead = db.get('lead', r.leadId)
  return (
    <Section title={`Phiếu tư vấn ${r.id}`} actions={<SaveIndicator state={ed.state} onResolve={ed.resolve} />}>
      {r.isDemo && <Callout tone="warn">{DEMO_LABEL}</Callout>}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label className="text-xs">Giờ hẹn</Label>
          <Input type="datetime-local" value={String(r.scheduledAt ?? '').slice(0, 16)} onChange={(e) => ed.set({ scheduledAt: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Người tư vấn</Label>
          <Input value={r.consultant ?? ''} onChange={(e) => ed.set({ consultant: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Trạng thái</Label>
          <Select value={r.status} onValueChange={(v) => ed.set({ status: v })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(CONSULT_STATUS).map(([v, l]) => (
                <SelectItem key={v} value={v}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {r.status !== 'da-dien-ra' && (
        <Button className="mt-2" size="sm" variant="outline" onClick={() => void ed.flush().then(() => crm.markHeld(r.id))}>
          Đánh dấu đã diễn ra
        </Button>
      )}
      <div className="mt-4 flex flex-wrap gap-1">
        {CONSULT_PARTS.map((p) => (
          <Button key={p.id} size="xs" variant={part === p.id ? 'default' : 'outline'} onClick={() => setPart(p.id)}>
            {p.title.split('·')[0]!.trim()}
          </Button>
        ))}
      </div>
      <h4 className="mt-3 text-sm font-semibold">{def.title}</h4>
      <p className="my-1 rounded-md bg-muted p-2 text-sm italic">“{def.main}”</p>
      <div className="space-y-1.5">
        {def.probes.map((p) => (
          <label key={p} className="flex items-start gap-2 text-sm">
            <Checkbox checked={cur.probesAsked.includes(p)} onCheckedChange={(c) => setPartData({ probesAsked: c === true ? [...cur.probesAsked, p] : cur.probesAsked.filter((x) => x !== p) })} /> {p}
          </label>
        ))}
      </div>
      <div className="mt-3 space-y-1">
        <Label className="text-xs">Ghi chú</Label>
        <Textarea rows={3} value={cur.notes} onChange={(e) => setPartData({ notes: e.target.value })} />
      </div>
      {def.checks && (
        <div className="mt-2 space-y-1.5">
          {def.checks.map((c) => (
            <label key={c} className="flex items-center gap-2 text-sm">
              <Checkbox checked={!!cur.verified[c]} onCheckedChange={(v) => setPartData({ verified: { ...cur.verified, [c]: v === true } })} /> ☑ {c}
            </label>
          ))}
        </div>
      )}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-xs">Chẩn đoán điểm nghẽn vận hành</Label>
          <Textarea rows={4} value={r.diagnosis ?? ''} onChange={(e) => ed.set({ diagnosis: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Bước tiếp theo đã thống nhất</Label>
          <Textarea rows={4} value={r.nextStep ?? ''} onChange={(e) => ed.set({ nextStep: e.target.value })} />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={() =>
            void ed.flush().then(async () => {
              const p = await growthApi.writeOutput(`Reports/Phiếu chẩn đoán ${r.id}${db.demo ? ' (DEMO)' : ''}.md`, (db.demo ? `> [!warning] ${DEMO_LABEL}\n\n` : '') + consultationMarkdown(r, lead))
              toast.success(`Đã xuất phiếu chẩn đoán: ${p}`)
            })
          }
        >
          Xuất phiếu chẩn đoán
        </Button>
        <Button
          onClick={() =>
            void ed.flush().then(async () => {
              await act.create('offer', { leadId: r.leadId, customerId: r.customerId, consultationId: r.id, problem: r.diagnosis, nextStep: r.nextStep }, { summary: 'Tạo đề xuất từ cuộc tư vấn' })
              toast.success('Đã tạo đề xuất nháp — xem tab Đề xuất')
            })
          }
        >
          Tạo đề xuất từ cuộc tư vấn
        </Button>
      </div>
    </Section>
  )
}
