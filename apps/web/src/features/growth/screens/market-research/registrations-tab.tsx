// Tab "Khách đăng ký": khách điền đơn Zoom 1-1 từ quảng cáo — chặng, nhập đơn theo mẫu, lịch Zoom 7 ngày tới, buổi thiếu link ghi hình, quản lý mẫu đơn.
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'
import { MR_INTAKE_FORM_DEFAULT } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { Callout, Empty, Section } from '../../ui/common'
import { addDays, dateTimeVi, dateVi } from '../../lib/format'
import { MR_INTAKE_LABEL, MR_INTAKE_MAP_OPTIONS, MR_INTAKE_STAGES, MR_INTAKE_VARIANTS } from '../../domain/market-research-data'
import { arr, formByVersion, intakeForms, intakeOps, isIntake, latestSubmission, missingRecordings, nextZoom, profileName, upcomingZooms, type IntakeForm, type IntakeQuestion } from '../../domain/market-research'
import { Avatar, RankBadge } from './bits'
import { useChangeIntakeStage, useMr, useOpenProfile, type Mr } from './mr-hooks'
import { evaluate } from '../../domain/market-research'


export function RegistrationsTab() {
  const mr = useMr()
  const { open } = useOpenProfile()
  const { change, dialog } = useChangeIntakeStage(mr, open)
  const [stage, setStage] = useState('')
  const [importing, setImporting] = useState(false)
  const [formMgr, setFormMgr] = useState(false)
  const list = useMemo(() => (mr?.profiles ?? []).filter(isIntake).sort((a, b) => String(latestSubmission(b)?.submittedAt ?? b.createdAt).localeCompare(String(latestSubmission(a)?.submittedAt ?? a.createdAt))), [mr?.profiles])
  if (!mr) return null
  const shown = list.filter((p) => !stage || (p.intakeStatus || 'moi-dang-ky') === stage)
  const zooms = upcomingZooms(list, mr.day, addDays(mr.day, 7))
  const noRec = missingRecordings(list)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => setImporting(true)}><Plus /> Nhập đơn đăng ký</Button>
        <Button size="sm" variant="outline" onClick={() => setFormMgr(true)}>Mẫu đơn (phiên bản)…</Button>
        <span className="text-xs text-muted-foreground">{list.length} khách đăng ký</span>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="📅 Zoom 7 ngày tới" actions={<span className="text-xs text-muted-foreground">{zooms.length} buổi</span>}>
          {zooms.length ? <ul className="space-y-1">{zooms.map(({ p, z }) => <li key={z.id}><button type="button" className="flex w-full items-center gap-2 rounded p-1.5 text-left text-sm hover:bg-muted/50" onClick={() => open(p.id, 'table')}><Badge variant="secondary">{dateTimeVi(String(z.scheduledAt))}</Badge><b className="truncate">{profileName(p)}</b><span className="ml-auto text-xs text-muted-foreground">{z.host}</span></button></li>)}</ul> : <p className="text-sm text-muted-foreground">Không có buổi Zoom nào trong 7 ngày tới.</p>}
        </Section>
        <Section title="🎥 Đã họp, thiếu link ghi hình" actions={<span className="text-xs text-muted-foreground">{noRec.length} buổi</span>}>
          {noRec.length ? <ul className="space-y-1">{noRec.map(({ p, z }) => <li key={z.id}><button type="button" className="flex w-full items-center gap-2 rounded p-1.5 text-left text-sm hover:bg-muted/50" onClick={() => open(p.id, 'table')}><b className="truncate">{profileName(p)}</b><span className="text-xs text-muted-foreground">{dateTimeVi(String(z.scheduledAt))}</span><Badge variant="destructive" className="ml-auto text-[10px]">thiếu link</Badge></button></li>)}</ul> : <p className="text-sm text-muted-foreground">Mọi buổi đã họp đều có link ghi hình.</p>}
        </Section>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={cn('rounded-full border px-2.5 py-0.5 text-xs', !stage && 'border-primary bg-primary/10 text-primary')} onClick={() => setStage('')}>Tất cả {list.length}</button>
        {MR_INTAKE_STAGES.map((s) => <button key={s} type="button" className={cn('rounded-full border px-2.5 py-0.5 text-xs', stage === s && 'border-primary bg-primary/10 text-primary')} onClick={() => setStage(stage === s ? '' : s)}>{MR_INTAKE_LABEL[s]} {list.filter((p) => (p.intakeStatus || 'moi-dang-ky') === s).length}</button>)}
      </div>
      {shown.length === 0 ? <Empty>Chưa có khách đăng ký. Bấm “Nhập đơn đăng ký” để thêm đơn từ form.</Empty> : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b bg-muted/40 text-xs text-muted-foreground"><tr><th className="p-2 text-left">Ngày đăng ký</th><th className="text-left">Khách</th><th className="text-left">Địa điểm · Quy mô DN</th><th className="text-right">Đơn</th><th className="text-left">Zoom</th><th className="text-left">Chặng</th><th className="text-center">Hạng</th></tr></thead>
            <tbody>
              {shown.map((p) => {
                const sub = latestSubmission(p)
                const z = nextZoom(p)
                return (
                  <tr key={p.id} className="cursor-pointer border-b last:border-0 hover:bg-muted/40" onClick={() => open(p.id, 'table')}>
                    <td className="p-2 text-xs tabular-nums">{dateVi(String(sub?.submittedAt ?? p.createdAt).slice(0, 10))}</td>
                    <td><div className="flex items-center gap-2"><Avatar profile={p} size={28} /><div><b>{profileName(p)}</b><p className="text-xs text-muted-foreground">{p.phone || p.email || '—'}</p></div></div></td>
                    <td className="max-w-48 truncate text-xs">{[p.nextPlace, p.staffCount ? `${p.staffCount} nhân sự` : ''].filter(Boolean).join(' · ') || '—'}</td>
                    <td className="text-right tabular-nums">{arr(p.formSubmissions).length}</td>
                    <td className="text-xs">{z ? <Badge variant="secondary">{dateTimeVi(String(z.scheduledAt))}</Badge> : 'chưa hẹn'}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <select className="h-7 rounded-lg border bg-transparent px-1.5 text-xs" aria-label={`Chặng của ${profileName(p)}`} value={p.intakeStatus || 'moi-dang-ky'} onChange={(e) => void change(p, e.target.value)}>
                        {MR_INTAKE_STAGES.map((s) => <option key={s} value={s}>{MR_INTAKE_LABEL[s]}</option>)}
                      </select>
                    </td>
                    <td className="text-center"><RankBadge rank={evaluate(p, mr.criteria).rank} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-muted-foreground">Chặng tự chuyển: nhập đơn → Mới đăng ký · hẹn Zoom → Đã hẹn Zoom · bấm “Đã diễn ra” → Đã tư vấn · ghi hợp đồng đã ký → Đã chốt (khách lên Bước 1).</p>
      {importing && <ImportDialog mr={mr} onClose={() => setImporting(false)} onOpen={(id) => open(id, 'table')} />}
      {formMgr && <FormManager mr={mr} onClose={() => setFormMgr(false)} />}
      {dialog}
    </div>
  )
}

// ---------- nhập đơn ----------
function ImportDialog({ mr, onClose, onOpen }: { mr: Mr; onClose: () => void; onOpen: (id: string) => void }) {
  const forms = intakeForms(mr.db.meta)
  const [version, setVersion] = useState(formByVersion(forms).version)
  const form = forms.find((f) => f.version === version) ?? forms[0]!
  const [answers, setAnswers] = useState<Record<string, unknown>>({})
  const [via, setVia] = useState('Nhập tay')
  const [campaignId, setCampaignId] = useState('')
  const [busy, setBusy] = useState(false)
  const missing = form.questions.filter((q) => q.required && (answers[q.id] == null || answers[q.id] === '' || (Array.isArray(answers[q.id]) && !(answers[q.id] as unknown[]).length)))
  const submit = async () => {
    setBusy(true)
    try {
      const r = intakeOps({ form, answers, via, campaignId }, { profiles: mr.db.list('researchProfile'), leads: mr.db.list('lead'), user: mr.user, criteria: mr.criteria })
      if (r.error) return void toast.error(r.error)
      if (r.duplicate) return void toast.info('Đơn này đã nhập rồi.')
      const res = await mr.actions.batch(r.ops, r.created ? 'Nhập đơn đăng ký — tạo hồ sơ + lead' : 'Thêm đơn đăng ký (khách đăng ký lại)')
      const prof = res.find((x) => x.kind === 'researchProfile')?.record
      const lead = res.find((x) => x.kind === 'lead')?.record
      if (r.linkLead && prof && lead) await mr.actions.patch('researchProfile', prof.id, { convertedLeadId: lead.id })
      toast.success(r.created ? 'Đã tạo hồ sơ khách đăng ký + lead' : 'Đã thêm đơn vào hồ sơ có sẵn')
      onClose()
      if (prof) onOpen(prof.id)
    } finally {
      setBusy(false)
    }
  }
  const setA = (id: string, v: unknown) => setAnswers((a) => ({ ...a, [id]: v }))
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Nhập đơn đăng ký tư vấn Zoom 1-1</DialogTitle></DialogHeader>
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="sm:col-span-2"><p className="mb-1 text-xs font-medium">Mẫu đơn</p><select className="h-8 w-full rounded-lg border bg-transparent px-2 text-sm" value={version} onChange={(e) => { setVersion(Number(e.target.value)); setAnswers({}) }}>{forms.map((f) => <option key={f.version} value={f.version}>v{f.version} · {f.title}</option>)}</select></div>
          <div><p className="mb-1 text-xs font-medium">Nhập qua</p><Input value={via} onChange={(e) => setVia(e.target.value)} /></div>
          <div className="sm:col-span-3"><p className="mb-1 text-xs font-medium">Chiến dịch (mã, nếu có)</p><select className="h-8 w-full rounded-lg border bg-transparent px-2 text-sm" value={campaignId} onChange={(e) => setCampaignId(e.target.value)}><option value="">— Không —</option>{mr.db.list('campaign').map((c) => <option key={c.id} value={c.id}>{mr.db.title('campaign', c)}</option>)}</select></div>
        </div>
        <div className="space-y-3">
          {form.questions.map((q, qi) => {
            const head = q.page && q.page !== form.questions[qi - 1]?.page ? <h4 className="border-b pb-1 pt-2 text-sm font-semibold">{q.page}</h4> : null
            return (
              <div key={q.id}>
                {head}
                <p className="mb-1 text-xs font-medium">{q.text}{q.required && <span className="text-destructive"> *</span>}</p>
                {q.help && <p className="mb-1 text-[11px] text-muted-foreground">{q.help}</p>}
                <QuestionInput q={q} value={answers[q.id]} onChange={(v) => setA(q.id, v)} />
              </div>
            )
          })}
        </div>
        {missing.length > 0 && <Callout tone="warn">Còn thiếu câu bắt buộc: {missing.map((q) => q.text).join('; ')}.</Callout>}
        <DialogFooter><Button variant="ghost" onClick={onClose}>Huỷ</Button><Button disabled={busy} onClick={() => void submit()}>Nhập đơn</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function QuestionInput({ q, value, onChange }: { q: IntakeQuestion; value: unknown; onChange: (v: unknown) => void }) {
  const str = value == null ? '' : String(value)
  if (q.type === 'longtext') return <Textarea rows={3} value={str} onChange={(e) => onChange(e.target.value)} />
  if (q.type === 'consent') return <label className="flex items-center gap-2 text-sm"><Checkbox checked={!!value} onCheckedChange={(v) => onChange(v ? 'Có' : '')} />Đồng ý</label>
  if (q.type === 'single') return <div className="flex flex-wrap gap-1.5">{(q.options ?? []).map((o) => <button key={o} type="button" className={cn('rounded-full border px-2.5 py-1 text-xs', value === o && 'border-primary bg-primary/10 text-primary')} onClick={() => onChange(value === o ? '' : o)}>{o}</button>)}</div>
  if (q.type === 'multi') {
    const cur = arr<string>(value)
    return <div className="flex flex-wrap gap-1.5">{(q.options ?? []).map((o) => <button key={o} type="button" className={cn('rounded-full border px-2.5 py-1 text-xs', cur.includes(o) && 'border-primary bg-primary/10 text-primary')} onClick={() => onChange(cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o])}>{o}</button>)}</div>
  }
  return <Input type={q.type === 'number' || q.type === 'scale' ? 'number' : q.type === 'date' ? 'date' : q.type === 'email' ? 'email' : 'text'} value={str} onChange={(e) => onChange(e.target.value)} />
}

// ---------- quản lý mẫu đơn ----------
const Q_TYPES: [string, string][] = [['text', 'Một dòng'], ['longtext', 'Nhiều dòng'], ['phone', 'Số điện thoại'], ['email', 'Email'], ['number', 'Số'], ['date', 'Ngày'], ['single', 'Chọn một'], ['multi', 'Chọn nhiều'], ['consent', 'Đồng ý'], ['scale', 'Thang điểm']]

function FormManager({ mr, onClose }: { mr: Mr; onClose: () => void }) {
  const forms = intakeForms(mr.db.meta)
  const [editing, setEditing] = useState<IntakeForm | null>(null)
  if (editing) return <FormEditor mr={mr} base={editing} onClose={() => setEditing(null)} />
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Mẫu đơn đăng ký — các phiên bản</DialogTitle></DialogHeader>
        <p className="text-xs text-muted-foreground">Sửa mẫu thì lên phiên bản mới; đơn cũ giữ nguyên theo phiên bản đã nhập. “Đưa vào hồ sơ” (mapTo) quyết định câu trả lời chép vào trường nào của hồ sơ.</p>
        <ul className="space-y-2">
          {[...forms].reverse().map((f) => (
            <li key={f.version} className="flex items-center gap-2 rounded-md border p-2 text-sm">
              <Badge variant="secondary">v{f.version}</Badge>
              <span className="min-w-0 flex-1"><b className="block truncate">{f.title}</b><span className="text-xs text-muted-foreground">{f.questions.length} câu{f.at ? ` · ${dateVi(f.at)}` : ''}{f.variant ? ` · ${MR_INTAKE_VARIANTS.find((v) => v.value === f.variant)?.label ?? f.variant}` : ''}{f.note ? ` — ${f.note}` : ''}</span></span>
              <Button size="xs" variant="outline" onClick={() => setEditing(f)}>Sửa → v{Math.max(...forms.map((x) => x.version)) + 1}</Button>
            </li>
          ))}
        </ul>
        <DialogFooter><Button onClick={onClose}>Đóng</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function FormEditor({ mr, base, onClose }: { mr: Mr; base: IntakeForm; onClose: () => void }) {
  const [title, setTitle] = useState(base.title)
  const [note, setNote] = useState('')
  const [qs, setQs] = useState<IntakeQuestion[]>(() => structuredClone(base.questions))
  const [busy, setBusy] = useState(false)
  const up = (i: number, p: Partial<IntakeQuestion>) => setQs((l) => l.map((q, j) => (j === i ? { ...q, ...p } : q)))
  const move = (i: number, d: number) => setQs((l) => { const n = [...l]; [n[i], n[i + d]] = [n[i + d]!, n[i]!]; return n })
  const ids = qs.map((q) => q.id)
  const error = !qs.length ? 'Biểu mẫu cần ít nhất một câu hỏi.' : new Set(ids).size !== ids.length ? 'Hai câu hỏi trùng mã.' : qs.some((q) => !q.text.trim()) ? 'Có câu hỏi chưa có nội dung.' : qs.some((q) => (q.type === 'single' || q.type === 'multi') && !(q.options ?? []).filter(Boolean).length) ? 'Câu chọn một / chọn nhiều cần danh sách lựa chọn.' : ''
  const save = async () => {
    const meta = mr.db.meta
    if (!meta) return toast.error('Chưa có bản ghi trạng thái hệ thống (meta).')
    setBusy(true)
    try {
      const saved = Array.isArray(meta.mrIntakeForms) && meta.mrIntakeForms.length ? (meta.mrIntakeForms as IntakeForm[]) : [MR_INTAKE_FORM_DEFAULT as unknown as IntakeForm]
      const version = Math.max(...intakeForms(meta).map((f) => f.version)) + 1
      const next: IntakeForm = { ...base, version, title: title.trim() || base.title, note, at: new Date().toISOString(), questions: qs.map((q) => ({ ...q, options: q.options?.filter(Boolean) })) }
      await mr.actions.patch('meta', meta.id, { mrIntakeForms: [...saved, next] }, { summary: `Mẫu đơn đăng ký lên v${version}` })
      toast.success(`Đã lưu mẫu đơn v${version}`)
      onClose()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>Sửa mẫu đơn — tạo phiên bản mới</DialogTitle></DialogHeader>
        <div className="grid gap-2 sm:grid-cols-2"><div><p className="mb-1 text-xs font-medium">Tiêu đề</p><Input value={title} onChange={(e) => setTitle(e.target.value)} /></div><div><p className="mb-1 text-xs font-medium">Ghi chú phiên bản</p><Input value={note} onChange={(e) => setNote(e.target.value)} /></div></div>
        <div className="space-y-2">
          {qs.map((q, i) => (
            <div key={i} className="space-y-1.5 rounded-md border p-2">
              <div className="flex items-center gap-1.5">
                <Button size="icon-xs" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Lên"><ArrowUp /></Button>
                <Button size="icon-xs" variant="ghost" disabled={i === qs.length - 1} onClick={() => move(i, 1)} aria-label="Xuống"><ArrowDown /></Button>
                <Input className="flex-1" placeholder="Nội dung câu hỏi" value={q.text} onChange={(e) => up(i, { text: e.target.value })} />
                <Button size="icon-xs" variant="ghost" onClick={() => setQs(qs.filter((_, j) => j !== i))} aria-label="Bỏ câu"><X /></Button>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-[100px_130px_1fr_auto]">
                <Input value={q.id} aria-label="Mã câu" onChange={(e) => up(i, { id: e.target.value.trim() })} />
                <select className="h-8 rounded-lg border bg-transparent px-2 text-sm" value={q.type} onChange={(e) => up(i, { type: e.target.value })}>{Q_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                <select className="h-8 rounded-lg border bg-transparent px-2 text-sm" aria-label="Đưa vào hồ sơ" value={q.mapTo ?? ''} onChange={(e) => up(i, { mapTo: e.target.value || undefined })}>
                  <option value="">— Không đưa vào hồ sơ —</option>
                  {q.mapTo && !MR_INTAKE_MAP_OPTIONS.some((o) => o.value === q.mapTo) && <option value={q.mapTo}>{q.mapTo}</option>}
                  {MR_INTAKE_MAP_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
                <label className="flex items-center gap-1 text-xs"><Checkbox checked={!!q.required} onCheckedChange={(v) => up(i, { required: !!v })} />Bắt buộc</label>
              </div>
              {(q.type === 'single' || q.type === 'multi') && <Textarea rows={3} placeholder="Mỗi dòng một lựa chọn" value={(q.options ?? []).join('\n')} onChange={(e) => up(i, { options: e.target.value.split(/\r?\n/) })} />}
            </div>
          ))}
          <Button size="xs" variant="outline" onClick={() => setQs([...qs, { id: `cau-${qs.length + 1}-${Math.random().toString(36).slice(2, 5)}`, text: '', type: 'text' }])}>+ Thêm câu hỏi</Button>
        </div>
        {error && <Callout tone="danger">{error}</Callout>}
        <DialogFooter><Button variant="ghost" onClick={onClose}>Huỷ</Button><Button disabled={!!error || busy} onClick={() => void save()}>Lưu phiên bản mới</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
