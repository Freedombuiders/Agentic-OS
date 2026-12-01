import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { growthApi, useGrowthActions, useGrowthDb, useRecordEditor } from '../../growth-api'
import { Callout, DEMO_LABEL, Empty, SaveIndicator, Section } from '../../ui/common'
import { FieldForm, RefSelect } from '../../ui/field-form'
import { OFFER_FIELDS } from '../../domain/crm-fields'
import { OFFER_STATUS, offerMarkdown } from '../../domain/crm'
import { cn } from '@/lib/utils'
import { money } from '../../lib/format'
import type { useCrm } from './use-crm'

type Crm = ReturnType<typeof useCrm>

export function OfferPane({ crm, selected, onOpen }: { crm: Crm; selected: string; onOpen: (id: string) => void }) {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const offers = db.list('offer')
  return (
    <div className="space-y-4">
      <Callout tone="info">Đề xuất không tự tạo cam kết pháp lý hay cam kết chi phí triển khai. Phí tư vấn do Tony Hoang nhập.</Callout>
      <div className="flex flex-wrap items-center gap-2">
        {offers.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => onOpen(o.id)}
            className={cn('rounded-full border px-3 py-1 text-xs', selected === o.id && 'border-primary bg-primary/10')}
          >
            {o.id} · {db.get('lead', o.leadId)?.name ?? '—'} · {OFFER_STATUS[o.status] ?? o.status}
          </button>
        ))}
        <Button size="sm" variant="outline" onClick={() => void act.create('offer', {}, { summary: 'Tạo đề xuất trống' }).then((r) => (toast.success('Đã tạo đề xuất trống'), onOpen(r.id)))}>
          + Đề xuất trống
        </Button>
      </div>
      {offers.length === 0 && <Empty>Chưa có đề xuất. Tạo từ cuộc tư vấn hoặc bấm “+ Đề xuất trống”.</Empty>}
      {selected && db.get('offer', selected) && <OfferForm key={selected} id={selected} crm={crm} />}
    </div>
  )
}

function OfferForm({ id, crm }: { id: string; crm: Crm }) {
  const db = useGrowthDb()!
  const ed = useRecordEditor('offer', id)
  const r = ed.record
  if (!r) return null
  return (
    <Section
      title={`Đề xuất ${r.id}`}
      actions={
        <>
          {r.status === 'nhap' && (
            <Button size="xs" onClick={() => void ed.flush().then(() => crm.markSent(r.id))}>
              Đánh dấu đã gửi
            </Button>
          )}
          {r.status === 'da-gui' && r.leadId && (
            <Button size="xs" onClick={() => void ed.flush().then(() => crm.startAccept(r.leadId, db.get('offer', r.id)))}>
              Khách chấp nhận → hợp đồng
            </Button>
          )}
          {r.status === 'da-gui' && (
            <Button size="xs" variant="ghost" onClick={() => void ed.flush().then(() => crm.reject(r.id))}>
              Khách từ chối
            </Button>
          )}
          <Button
            size="xs"
            variant="ghost"
            onClick={() =>
              void ed.flush().then(async () => {
                const p = await growthApi.writeOutput(`Reports/Đề xuất ${r.id}${db.demo ? ' (DEMO)' : ''}.md`, offerMarkdown(r, OFFER_FIELDS, db.demo, (v) => money(v, 'Chưa nhập')))
                toast.success(`Đã xuất đề xuất: ${p}`)
              })
            }
          >
            Xuất Markdown
          </Button>
        </>
      }
    >
      {r.isDemo && <Callout tone="warn">{DEMO_LABEL}</Callout>}
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <div className="min-w-48 space-y-1">
          <Label className="text-xs">Lead</Label>
          <RefSelect kind="lead" value={r.leadId ?? ''} onChange={(v) => ed.set({ leadId: v })} />
        </div>
        <div className="min-w-40 space-y-1">
          <Label className="text-xs">Trạng thái</Label>
          <Select value={r.status} onValueChange={(v) => ed.set({ status: v })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(OFFER_STATUS).map(([v, l]) => (
                <SelectItem key={v} value={v}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <SaveIndicator state={ed.state} onResolve={ed.resolve} />
      </div>
      {(r.customerId || r.consultationId) && (
        <p className="mb-2 text-xs text-muted-foreground">
          {r.consultationId && `Từ cuộc tư vấn ${r.consultationId}. `}
          {r.customerId && `Khách ${r.customerId}.`}
        </p>
      )}
      <FieldForm kind="offer" record={r} fields={OFFER_FIELDS} onChange={ed.set} disabled={ed.readOnly} />
    </Section>
  )
}
