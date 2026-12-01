// Mục "Đơn đăng ký và Zoom" trong phiếu hồ sơ: chặng, các đơn đã nhập, lịch Zoom, ghi nhận ký hợp đồng.
import { useState } from 'react'
import { toast } from 'sonner'
import type { GrowthFields, GrowthRecord } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { FieldForm, FieldInput } from '../../ui/field-form'
import { dateTimeVi, today } from '../../lib/format'
import { MR_FIELDS, MR_INTAKE_LABEL, MR_ZOOM_STATUS } from '../../domain/market-research-data'
import { advanceIntake, arr, customerExtraFromForms, formByVersion, intakeForms, newZoom, recordingKind, signContractOps } from '../../domain/market-research'
import { emptyParts, stageIndex, withStage } from '../../domain/crm'
import { ListEditor } from './bits'
import { type Mr } from './mr-hooks'

const FIELDS = MR_FIELDS.filter((f) => f.section === 'Đơn đăng ký và Zoom').map((f) => ({ ...f, section: '' }))

export function IntakeSection({ rec, set, mr, disabled, flush }: { rec: GrowthRecord; set: (p: GrowthFields) => void; mr: Mr; disabled?: boolean; flush: () => Promise<void> }) {
  const forms = intakeForms(mr.db.meta)
  const subs = [...arr(rec.formSubmissions)].sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)))
  const zooms = arr<ReturnType<typeof newZoom> & Record<string, unknown>>(rec.zoomSessions)
  const [sign, setSign] = useState(false)
  const customer = rec.convertedCustomerId ? mr.db.get('customer', rec.convertedCustomerId) : undefined
  // Như plugin (Id → go/wd): hồ sơ đã có lead mà buổi Zoom chưa gắn cuộc tư vấn → tạo cuộc tư vấn "đã diễn ra"
  // (chẩn đoán = ghi chú buổi Zoom) và đưa lead lên giai đoạn "tư vấn" nếu còn thấp hơn.
  const markHappened = async (id: string) => {
    const z = zooms.find((x) => x.id === id)
    if (!z) return
    let consultationId = String(z.consultationId ?? '')
    const lead = rec.convertedLeadId ? mr.db.get('lead', rec.convertedLeadId) : undefined
    if (!consultationId && lead) {
      const at = String(z.scheduledAt || `${today()}T09:00`)
      const by = mr.db.settings.userName
      const ops: Parameters<typeof mr.actions.batch>[0] = [
        {
          op: 'create',
          kind: 'consultation',
          ref: 'cst',
          data: { leadId: lead.id, customerId: lead.customerId ?? '', scheduledAt: at, consultant: by, parts: emptyParts(), status: 'da-dien-ra', heldAt: at, diagnosis: String(z.notes ?? '') },
        },
      ]
      if (stageIndex(lead.stage) < stageIndex('tu-van'))
        ops.push({ op: 'save', kind: 'lead', record: withStage(lead, 'tu-van', { date: at.slice(0, 10), condition: 'Cuộc tư vấn đã diễn ra', note: '$ref:cst', evidence: '$ref:cst' }, by) })
      try {
        const res = await mr.actions.batch(ops, 'Buổi Zoom tư vấn đã diễn ra')
        consultationId = res[0]?.record?.id ?? ''
      } catch {
        return
      }
    }
    set({
      zoomSessions: zooms.map((x) => (x.id === id ? { ...x, status: 'da-dien-ra', consultationId } : x)),
      intakeStatus: advanceIntake(rec.intakeStatus ?? '', 'da-tu-van'),
    })
  }
  return (
    <div className="space-y-4">
      <FieldForm kind="researchProfile" record={rec} fields={FIELDS} onChange={set} disabled={disabled} />
      <div className="space-y-2">
        <p className="text-xs font-medium">Đơn đăng ký ({subs.length})</p>
        {subs.length === 0 && <p className="text-xs text-muted-foreground">Chưa có đơn. Nhập đơn ở tab “Khách đăng ký”.</p>}
        {subs.map((s) => {
          const form = formByVersion(forms, s.formVersion)
          return (
            <details key={s.id} className="rounded-md border p-2 text-sm">
              <summary className="cursor-pointer">{dateTimeVi(s.submittedAt)} · {s.via} · mẫu v{s.formVersion}</summary>
              <dl className="mt-2 space-y-1 text-xs">
                {form.questions.filter((q) => s.answers?.[q.id] != null && s.answers[q.id] !== '').map((q) => (
                  <div key={q.id}><dt className="text-muted-foreground">{q.text}</dt><dd>{Array.isArray(s.answers[q.id]) ? s.answers[q.id].join(', ') : String(s.answers[q.id])}</dd></div>
                ))}
              </dl>
            </details>
          )
        })}
      </div>
      <div className="space-y-2">
        <p className="text-xs font-medium">Buổi Zoom tư vấn 1-1</p>
        <ListEditor
          items={zooms}
          onChange={(zoomSessions) => set({ zoomSessions, intakeStatus: zoomSessions.length > zooms.length ? advanceIntake(rec.intakeStatus ?? '', 'da-hen-zoom') : rec.intakeStatus })}
          make={() => newZoom(mr.user)}
          addLabel="Đặt lịch Zoom"
          noun="buổi Zoom"
          sortable={false}
          title={(z) => dateTimeVi(String(z.scheduledAt))}
          isBlank={(z) => !z.scheduledAt && !z.notes}
          render={(z, up) => (
            <div className="space-y-1.5">
              <div className="grid gap-1.5 sm:grid-cols-4">
                <Input type="datetime-local" value={String(z.scheduledAt ?? '').slice(0, 16)} disabled={disabled} onChange={(e) => up({ scheduledAt: e.target.value })} />
                <Input placeholder="Đặt qua (Calendly…)" value={String(z.bookedVia)} disabled={disabled} onChange={(e) => up({ bookedVia: e.target.value })} />
                <Input placeholder="Người host" value={String(z.host)} disabled={disabled} onChange={(e) => up({ host: e.target.value })} />
                <select className="h-8 rounded-lg border bg-transparent px-2 text-sm" value={String(z.status)} disabled={disabled} onChange={(e) => (e.target.value === 'da-dien-ra' ? void markHappened(z.id) : up({ status: e.target.value }))}>
                  {Object.entries(MR_ZOOM_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </div>
              <Input placeholder="Link vào Zoom" value={String(z.joinLink)} disabled={disabled} onChange={(e) => up({ joinLink: e.target.value })} />
              <Textarea rows={2} placeholder="Ghi chú / chẩn đoán sau buổi" value={String(z.notes)} disabled={disabled} onChange={(e) => up({ notes: e.target.value })} />
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Link ghi hình (mỗi dòng một link){z.status === 'da-dien-ra' && !arr(z.recordings).length && <Badge variant="destructive" className="ml-2 text-[10px]">thiếu link ghi hình</Badge>}</p>
                <Textarea rows={2} value={arr<string>(z.recordings).join('\n')} disabled={disabled} onChange={(e) => up({ recordings: e.target.value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean) })} />
                <div className="flex flex-wrap gap-1">{arr<string>(z.recordings).map((r) => <Badge key={r} variant="secondary" className="text-[10px]">{recordingKind(r)}</Badge>)}</div>
              </div>
              {z.status === 'da-dat' && <Button type="button" size="xs" variant="outline" disabled={disabled} onClick={() => void markHappened(z.id)}>Đã diễn ra</Button>}
            </div>
          )}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {rec.intakeStatus === 'khong-chot' && <Badge variant="destructive">Không chốt: {rec.dropReason || '—'}</Badge>}
        {customer && rec.intakeStatus === 'da-chot' ? (
          <Badge>Đã chốt — khách {customer.id}</Badge>
        ) : (
          <Button type="button" size="xs" disabled={disabled} onClick={() => void flush().then(() => setSign(true))}>Ghi nhận ký hợp đồng tư vấn…</Button>
        )}
        <span className="text-xs text-muted-foreground">Chặng hiện tại: {MR_INTAKE_LABEL[rec.intakeStatus ?? ''] ?? '—'}</span>
      </div>
      {sign && <SignDialog rec={rec} mr={mr} onClose={() => setSign(false)} />}
    </div>
  )
}

function SignDialog({ rec, mr, onClose }: { rec: GrowthRecord; mr: Mr; onClose: () => void }) {
  const [date, setDate] = useState(today())
  const [fee, setFee] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    if (!date) return toast.error('Cần ngày ký hợp đồng.')
    setBusy(true)
    try {
      const fresh = mr.db.get('researchProfile', rec.id) ?? rec
      const lead = fresh.convertedLeadId ? mr.db.get('lead', fresh.convertedLeadId) : undefined
      const ops = signContractOps(fresh, mr.criteria, { user: mr.user, customers: mr.db.list('customer'), lead, date, fee, formExtra: customerExtraFromForms(fresh, intakeForms(mr.db.meta)) })
      await mr.actions.batch(ops, `Chốt — ký hợp đồng tư vấn từ hồ sơ Bước 0 ${rec.id}`)
      toast.success('Đã ghi hợp đồng — khách lên Bước 1.')
      onClose()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Ghi nhận ký hợp đồng tư vấn</DialogTitle></DialogHeader>
        <div className="space-y-2">
          <div><p className="mb-1 text-xs font-medium">Ngày ký</p><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div><p className="mb-1 text-xs font-medium">Phí tư vấn đã ký (VND)</p><FieldInput field={{ key: 'fee', label: 'Phí', type: 'money' }} record={{ fee } as unknown as GrowthRecord} kind="contract" onChange={(_, v) => setFee(v as number | null)} /></div>
          <p className="text-xs text-muted-foreground">Máy tạo hồ sơ khách (nếu chưa có) + hợp đồng “Đã ký”, đưa lead sang “Ký hợp đồng” và đặt chặng Đã chốt.</p>
        </div>
        <DialogFooter><Button variant="ghost" onClick={onClose}>Huỷ</Button><Button disabled={busy} onClick={() => void submit()}>Ghi hợp đồng</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
