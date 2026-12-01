// Thao tác CRM dùng chung giữa Kanban / chi tiết lead / tư vấn / đề xuất.
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import type { GrowthRecord } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useGrowthActions, useGrowthDb } from '../../growth-api'
import { FieldInput } from '../../ui/field-form'
import { useConfirm } from '../../ui/common'
import {
  STAGE_DESC,
  STAGE_LABEL,
  acceptOps,
  findDuplicate,
  isBackward,
  newConsultationData,
  newLeadData,
  stageIndex,
  withStage,
  type StageChange,
} from '../../domain/crm'
import { addDays, money, today } from '../../lib/format'

interface AcceptReq {
  lead: GrowthRecord
  offer?: GrowthRecord
  /** Lead vừa chuyển sang giai đoạn này sau khi ghi nhận (chỉ để hiển thị). */
}

export function useCrm() {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const { ask, dialog } = useConfirm()
  const [accept, setAccept] = useState<AcceptReq | null>(null)
  const by = db.settings.userName

  const addLead = async (d: { name: string; phone?: string; email?: string; area?: string } & Record<string, unknown>) => {
    const dup = findDuplicate(d, db.list('lead'))
    const rec = await act.create('lead', newLeadData(d, dup, by), { summary: dup ? `Tạo lead (đánh dấu TRÙNG với ${dup.id} — không tính vào KPI)` : 'Tạo lead' })
    if (dup) toast.warning(`Lead trùng với ${dup.id} — đã đánh dấu, không tính vào KPI.`)
    else toast.success('Đã tạo lead')
    return rec
  }

  /** Chuyển giai đoạn (xác nhận khi lùi; "Ký hợp đồng" mở hộp ghi nhận hợp đồng). Trả về true nếu đã thực hiện. */
  const moveStage = async (leadId: string, to: string, ch?: Partial<StageChange>, offer?: GrowthRecord): Promise<boolean> => {
    const lead = db.get('lead', leadId)
    if (!lead || lead.stage === to) return false
    if (isBackward(lead.stage, to)) {
      const ok = await ask({ title: 'Lùi giai đoạn?', description: `${STAGE_LABEL[lead.stage]} → ${STAGE_LABEL[to]}. Lịch sử cũ được giữ.`, confirmText: 'Lùi giai đoạn' })
      if (!ok) return false
    }
    if (to === 'ky-hop-dong') {
      setAccept({ lead, offer: offer ?? db.list('offer').filter((o) => o.leadId === lead.id && o.status === 'da-gui').at(-1) })
      return false
    }
    await act.save('lead', withStage(lead, to, { date: ch?.date || today(), condition: ch?.condition || STAGE_DESC[to] || '', note: ch?.note ?? '', evidence: ch?.evidence ?? '' }, by), { summary: `Chuyển phễu → ${STAGE_LABEL[to]}` })
    toast.success(`Đã chuyển sang ${STAGE_LABEL[to]}`)
    return true
  }

  const schedule = async (leadId: string, at = `${addDays(today(), 1)}T09:00`) => {
    const lead = db.get('lead', leadId)
    const rec = await act.create('consultation', newConsultationData(lead, leadId, at, by), { summary: 'Đặt lịch tư vấn 30 phút' })
    toast.success('Đã đặt lịch tư vấn (sửa giờ ở tab Lịch tư vấn)')
    return rec
  }

  const markHeld = async (consultationId: string) => {
    const c = db.get('consultation', consultationId)
    if (!c) return
    const now = new Date().toISOString()
    await act.patch('consultation', consultationId, { status: 'da-dien-ra', heldAt: now }, { summary: 'Ghi nhận cuộc tư vấn diễn ra' })
    const lead = c.leadId ? db.get('lead', c.leadId) : undefined
    if (lead && stageIndex(lead.stage) < stageIndex('tu-van'))
      await act.save('lead', withStage(lead, 'tu-van', { date: now.slice(0, 10), condition: 'Cuộc tư vấn đã diễn ra', note: c.id, evidence: c.id }, by), { summary: 'Chuyển phễu → 5. Tư vấn' })
    toast.success('Đã ghi nhận cuộc tư vấn diễn ra + chuyển phễu')
  }

  const markSent = async (offerId: string) => {
    const o = db.get('offer', offerId)
    if (!o) return
    if (o.designFee == null) {
      toast.error('Đề xuất chưa có phí tư vấn — nhập phí do Tony Hoang quyết định trước khi gửi.')
      return
    }
    const d = today()
    await act.patch('offer', offerId, { status: 'da-gui', sentAt: d }, { summary: 'Đánh dấu đề xuất đã gửi' })
    const lead = o.leadId ? db.get('lead', o.leadId) : undefined
    if (lead && stageIndex(lead.stage) < stageIndex('de-xuat'))
      await act.save('lead', withStage(lead, 'de-xuat', { date: d, condition: 'Đã gửi đề xuất', note: o.id, evidence: o.id }, by), { summary: 'Chuyển phễu → 6. Đề xuất' })
    toast.success('Đã đánh dấu gửi + chuyển phễu')
  }

  const reject = async (offerId: string) => {
    await act.patch('offer', offerId, { status: 'tu-choi', decidedAt: today() }, { summary: 'Khách từ chối đề xuất' })
    toast.success('Đã ghi khách từ chối')
  }

  /** Khách chấp nhận → hộp ghi nhận hợp đồng (tạo khách + hợp đồng). */
  const startAccept = (leadId: string, offer?: GrowthRecord) => {
    const lead = db.get('lead', leadId)
    if (lead) setAccept({ lead, offer })
  }

  const dialogs: ReactNode = (
    <>
      {dialog}
      {accept && (
        <AcceptDialog
          req={accept}
          onCancel={() => setAccept(null)}
          onDone={async (date, fee) => {
            const lead = db.get('lead', accept.lead.id) ?? accept.lead
            const offer = accept.offer ? (db.get('offer', accept.offer.id) ?? accept.offer) : undefined
            const research = lead.sourceResearchId ? db.get('researchProfile', lead.sourceResearchId) : undefined
            await act.batch(acceptOps(lead, { contractDate: date, signedDesignFee: fee, offer, by, research }), `Ghi nhận hợp đồng tư vấn từ lead ${lead.id}`)
            setAccept(null)
            toast.success('Đã tạo hồ sơ khách + hợp đồng tư vấn (nhập chi phí ở B1 · Khách hàng → Hợp đồng)')
          }}
        />
      )}
    </>
  )
  return { addLead, moveStage, schedule, markHeld, markSent, reject, startAccept, confirm: ask, dialogs }
}

const FEE_FIELD = { key: 'fee', label: '', type: 'money' as const }

function AcceptDialog({ req, onCancel, onDone }: { req: AcceptReq; onCancel: () => void; onDone: (date: string, fee: number | null) => Promise<void> }) {
  const [date, setDate] = useState(today())
  const [fee, setFee] = useState<number | null>(req.offer?.designFee ?? null)
  const [busy, setBusy] = useState(false)
  return (
    <Dialog open onOpenChange={(o) => !o && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Khách chấp nhận — ghi nhận hợp đồng?</DialogTitle>
          <DialogDescription>
            Tạo hồ sơ khách (nếu lead chưa có) và hợp đồng tư vấn cho {req.lead.name}
            {req.offer ? `, đề xuất ${req.offer.id} (${money(req.offer.designFee)}) chuyển sang “chấp nhận”` : ''}.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label className="text-xs">Ngày ký *</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Phí tư vấn đã ký (do bạn nhập theo hợp đồng thật)</Label>
            <FieldInput field={FEE_FIELD} kind="contract" record={{ id: '', fee } as unknown as GrowthRecord} onChange={(_k, v) => setFee(v as number | null)} />
          </div>
          <p className="text-xs text-muted-foreground">Hệ thống không tự đặt phí. Doanh thu ghi nhận, lịch thu và chi phí nhập tiếp ở B1 · Khách hàng → Hợp đồng và thanh toán.</p>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel}>
            Huỷ
          </Button>
          <Button
            disabled={!date || busy}
            onClick={() => {
              setBusy(true)
              void onDone(date, fee).catch(() => setBusy(false))
            }}
          >
            Ghi nhận
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
