import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { useGrowthActions, useGrowthDb, useRecordEditor } from '../../growth-api'
import { Callout, DEMO_LABEL, SaveIndicator, Section, useConfirm } from '../../ui/common'
import { FieldForm } from '../../ui/field-form'
import { LEAD_FIELDS } from '../../domain/crm-fields'
import {
  CRITERION_LABEL,
  CRITERION_SCALE,
  LEAD_CRITERIA,
  LEAD_STAGES,
  REQUIRED_CRITERIA,
  STAGE_DESC,
  STAGE_LABEL,
  leadGrade,
  nextScore,
  stageIndex,
  withStage,
  type LeadScore,
} from '../../domain/crm'
import { dateVi, dateTimeVi, today } from '../../lib/format'
import type { useCrm } from './use-crm'

type Crm = ReturnType<typeof useCrm>

export function LeadDetail({ id, crm, onClose, onOpenSub }: { id: string; crm: Crm; onClose: () => void; onOpenSub: (sub: string, id: string) => void }) {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const ed = useRecordEditor('lead', id)
  const { ask, dialog } = useConfirm()
  const r = ed.record
  const [to, setTo] = useState('')
  const [form, setForm] = useState({ date: today(), condition: '', note: '', evidence: '' })
  const [draft, setDraft] = useState<LeadScore | null>(null)
  if (!r) return null
  const target = to || LEAD_STAGES[Math.min(LEAD_STAGES.length - 1, stageIndex(r.stage) + 1)]!
  const grade = leadGrade(r.score)
  const consults = db.list('consultation').filter((c) => c.leadId === r.id)
  const offers = db.list('offer').filter((o) => o.leadId === r.id)
  const customer = r.customerId ? db.get('customer', r.customerId) : undefined

  const change = async () => {
    await ed.flush()
    if (target === 'ky-hop-dong' || stageIndex(target) < stageIndex(r.stage)) {
      const done = await crm.moveStage(r.id, target, form)
      if (done) setForm({ date: today(), condition: '', note: '', evidence: '' })
      return
    }
    ed.set(withStage(r, target, { ...form, condition: form.condition || STAGE_DESC[target] || '' }, db.settings.userName))
    await ed.flush()
    setForm({ date: today(), condition: '', note: '', evidence: '' })
    setTo('')
    toast.success('Đã chuyển giai đoạn')
  }
  const remove = async () => {
    const reason = await ask<string>({ title: 'Xoá lead?', input: { label: 'Lý do' }, danger: true, confirmText: 'Chuyển vào thùng rác' })
    if (reason === null) return
    await ed.flush()
    await act.softDelete('lead', r.id, typeof reason === 'string' ? reason : '')
    onClose()
  }
  const cur = draft && draft.version === (r.score?.version ?? 0) + 1 ? draft : null
  const score: LeadScore = cur ?? nextScore(r.score, db.settings.userName)
  const view = cur ?? (r.score as LeadScore | null) ?? score
  const g = leadGrade(cur ?? (r.score as LeadScore | null) ?? (draft ? score : null))
  const setCrit = (k: string, p: Record<string, unknown>) => setDraft({ ...score, criteria: { ...score.criteria, [k]: { ...score.criteria[k]!, ...p } } })
  const saveScore = () => {
    ed.set({ score: { ...score, scoredAt: new Date().toISOString() }, scoreHistory: r.score ? [...(r.scoreHistory ?? []), r.score] : (r.scoreHistory ?? []) })
    setDraft(null)
    toast.success('Đã lưu điểm (phiên bản mới)')
  }

  return (
    <div className="space-y-4">
      {dialog}
      {r.isDemo && <Callout tone="warn">{DEMO_LABEL}</Callout>}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">
            {r.name || '(chưa đặt tên)'} <code className="text-xs font-normal text-muted-foreground">{r.id}</code>
          </h2>
          <SaveIndicator state={ed.state} onResolve={ed.resolve} />
        </div>
        <Button size="sm" variant="destructive" onClick={() => void remove()}>
          <Trash2 /> Xoá…
        </Button>
      </div>
      {r.duplicateOf && (
        <Callout tone="warn">
          Lead này trùng {r.duplicateOf} — không tính vào KPI.{' '}
          <Button size="xs" variant="outline" onClick={() => ed.set({ duplicateOf: '' })}>
            Không phải trùng
          </Button>
        </Callout>
      )}
      {customer && <Callout tone="ok">Đã thành khách hàng {customer.id}.</Callout>}

      <Section title={`Giai đoạn hiện tại: ${STAGE_LABEL[r.stage] ?? r.stage}`}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-xs">Chuyển sang</Label>
            <Select value={target} onValueChange={setTo}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LEAD_STAGES.filter((s) => s !== r.stage).map((s) => (
                  <SelectItem key={s} value={s}>
                    {STAGE_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Ngày *</Label>
            <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Điều kiện đạt</Label>
            <Input value={form.condition} placeholder={STAGE_DESC[target]} onChange={(e) => setForm({ ...form, condition: e.target.value })} />
            <p className="text-[11px] text-muted-foreground">Gợi ý: {STAGE_DESC[target]}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Bằng chứng liên quan</Label>
            <Input value={form.evidence} placeholder="mã tư vấn/đề xuất/hợp đồng, link…" onChange={(e) => setForm({ ...form, evidence: e.target.value })} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs">Ghi chú</Label>
            <Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button disabled={!form.date} onClick={() => void change()}>
            {target === 'ky-hop-dong' ? 'Ghi nhận hợp đồng…' : 'Chuyển giai đoạn'}
          </Button>
          {consults.length === 0 && (
            <Button variant="outline" onClick={() => void ed.flush().then(() => crm.schedule(r.id))}>
              Đặt lịch tư vấn
            </Button>
          )}
        </div>
        <ul className="mt-3 space-y-1 text-xs">
          {[...(r.stageHistory ?? [])].reverse().map((h: Record<string, string>) => (
            <li key={h.id}>
              <b>{dateVi(h.date)}</b> {h.from ? `${STAGE_LABEL[h.from] ?? h.from} → ` : ''}
              {STAGE_LABEL[h.to] ?? h.to} · {h.by || '—'}
              {h.condition ? ` · ${h.condition}` : ''}
              {h.evidence ? ` · bằng chứng: ${h.evidence}` : ''}
              {h.note ? ` · ${h.note}` : ''}
            </li>
          ))}
        </ul>
      </Section>

      <Section
        title={`Điểm lead WHO 10X · ${grade.total ?? '?'} · ${grade.label}`}
        description="Điểm lead (0–10) đo mức phù hợp của lead MỚI — khác điểm giá trị khách hàng ở Bước 3. A = 8–10 · B = 5–7 · C = 3–4 · D = 0–2."
      >
        <p className="mb-2 text-xs text-muted-foreground">Hạng A chỉ được công nhận khi {REQUIRED_CRITERIA.map((k) => CRITERION_LABEL[k]).join(' + ')} đã xác minh.</p>
        <div className="space-y-3">
          {LEAD_CRITERIA.map((k) => {
            const c = view.criteria[k] ?? { score: null, verified: false, note: '' }
            return (
              <div key={k} className="space-y-1 rounded-md border p-2">
                <div className="text-sm font-medium">
                  {CRITERION_LABEL[k]}
                  {REQUIRED_CRITERIA.includes(k) ? ' *' : ''}
                </div>
                <div className="flex flex-wrap gap-1">
                  {([null, 0, 1, 2] as const).map((v) => (
                    <Button key={String(v)} size="xs" variant={c.score === v ? 'default' : 'outline'} title={v === null ? 'Chưa rõ — thiếu dữ liệu' : CRITERION_SCALE[k]![v]} onClick={() => setCrit(k, { score: v })}>
                      {v === null ? 'Chưa rõ' : v}
                    </Button>
                  ))}
                </div>
                <div className="text-[11px] text-muted-foreground">{CRITERION_SCALE[k]!.join(' · ')}</div>
                <div className="flex items-center gap-2">
                  <label className="flex shrink-0 items-center gap-1 text-xs">
                    <Checkbox checked={c.verified} onCheckedChange={(v) => setCrit(k, { verified: v === true })} /> Đã xác minh
                  </label>
                  <Input className="h-8" value={c.note} placeholder="Căn cứ / ghi chú" onChange={(e) => setCrit(k, { note: e.target.value })} />
                </div>
              </div>
            )
          })}
          {(cur ? g : grade).reasons.map((x) => (
            <p key={x} className="text-xs text-destructive">
              {x}
            </p>
          ))}
          <div className="flex gap-2">
            <Button disabled={!cur} onClick={saveScore}>
              Lưu điểm
            </Button>
            {cur && (
              <Button variant="ghost" onClick={() => setDraft(null)}>
                Bỏ thay đổi
              </Button>
            )}
          </div>
          {(r.scoreHistory ?? []).length > 0 && (
            <p className="text-xs text-muted-foreground">
              Lịch sử: {(r.scoreHistory as LeadScore[]).map((d) => `v${d.version} ${leadGrade(d).label} (${dateTimeVi(d.scoredAt)})`).join(' · ')}
            </p>
          )}
        </div>
      </Section>

      <Section title="Thông tin lead">
        <FieldForm kind="lead" record={r} fields={LEAD_FIELDS} onChange={ed.set} disabled={ed.readOnly} />
      </Section>

      {(consults.length > 0 || offers.length > 0) && (
        <Section title="Tư vấn & đề xuất của lead">
          <ul className="space-y-1 text-sm">
            {consults.map((c) => (
              <li key={c.id}>
                <button type="button" className={cn('underline')} onClick={() => onOpenSub('tu-van', c.id)}>
                  {c.id}
                </button>{' '}
                · hẹn {dateTimeVi(c.scheduledAt)} <Badge variant="outline">{c.status}</Badge>
              </li>
            ))}
            {offers.map((o) => (
              <li key={o.id}>
                <button type="button" className="underline" onClick={() => onOpenSub('de-xuat', o.id)}>
                  {o.id}
                </button>{' '}
                <Badge variant="outline">{o.status}</Badge>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  )
}
