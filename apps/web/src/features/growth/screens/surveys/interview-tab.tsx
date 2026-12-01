// 2. Phỏng vấn chuyên sâu 45 phút: đồng hồ, 5 phần kịch bản, ghi chú từng phần, thẻ, kết thúc buổi.
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { Callout, DEMO_LABEL, Section, SaveIndicator } from '../../ui/common'
import { useGrowthActions, useGrowthDb, useRecordEditor } from '../../growth-api'
import { mmss, nowIso } from '../../lib/format'
import { INTERVIEW_BEHAVIOR_TAGS, INTERVIEW_PAIN_TAGS, INTERVIEW_PARTS, INTERVIEW_TRIGGER_TAGS } from '../../domain/surveys-data'
import { blankPart, defaultPartCategory, elapsedSec, evidenceFromPart } from '../../domain/surveys'
import { ensureInterview } from './ensure'
import { CustomerPicker, LabeledField, Pick, Tone } from './bits'
import { EvidenceDialog, type EvidenceDraft } from './evidence-dialog'

const STATUS_LABEL: Record<string, string> = { 'chua-bat-dau': 'Chưa bắt đầu', 'dang-dien-ra': 'Đang diễn ra', 'tam-dung': 'Tạm dừng', 'hoan-thanh': 'Hoàn thành' }

function Tags({ label, value, options, onChange }: { label: string; value: string[]; options: string[]; onChange: (v: string[]) => void }) {
  // ChoiceChips lưu chuỗi nối " + "; thẻ có thể chứa dấu "+" nên dùng nút riêng.
  return (
    <LabeledField label={label}>
      <div className="flex flex-wrap gap-1">
        {options.map((o) => (
          <Button key={o} type="button" size="xs" variant={value.includes(o) ? 'default' : 'outline'} onClick={() => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o])}>
            {o}
          </Button>
        ))}
      </div>
    </LabeledField>
  )
}

export function InterviewTab({ cid, setCid }: { cid: string; setCid: (v: string) => void }) {
  const db = useGrowthDb()
  const act = useGrowthActions()
  const list = (db?.list('interview') ?? []).filter((x) => x.customerId === cid).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  const [pickId, setPickId] = useState('')
  const sel = list.find((x) => x.id === pickId) ?? list.find((x) => x.status !== 'hoan-thanh') ?? list[0]
  const ed = useRecordEditor('interview', sel?.id)
  const [, tick] = useState(0)
  const [evDraft, setEvDraft] = useState<(EvidenceDraft & { field: 'verbatim' | 'interpretation' }) | null>(null)
  const running = ed.record?.timerRunningSince
  useEffect(() => {
    if (!running) return
    const t = window.setInterval(() => tick((n) => n + 1), 1000)
    return () => window.clearInterval(t)
  }, [running])
  if (!db) return null

  const picker = (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      Khách:
      <CustomerPicker
        value={cid}
        onChange={(v) => {
          setCid(v)
          setPickId('')
        }}
      />
      {list.length > 1 && <Pick className="w-56" value={sel?.id ?? ''} onChange={setPickId} options={list.map((x) => ({ value: x.id, label: `${x.id} · ${STATUS_LABEL[x.status] ?? x.status}` }))} />}
    </div>
  )
  if (!cid)
    return (
      <Section title="Phỏng vấn chuyên sâu 45 phút">
        {picker}
        <p className="mt-2 text-sm text-muted-foreground">Chọn khách để bắt đầu hoặc tiếp tục cuộc phỏng vấn đang dang dở.</p>
      </Section>
    )
  const rec = ed.record
  if (!rec)
    return (
      <Section title="Phỏng vấn chuyên sâu 45 phút">
        {picker}
        <Button
          className="mt-2"
          size="sm"
          onClick={async () => {
            const r = await ensureInterview(db, act, cid)
            setPickId(r.id)
            toast.success('Đã tạo buổi phỏng vấn')
          }}
        >
          Bắt đầu buổi phỏng vấn mới
        </Button>
      </Section>
    )

  const parts = (rec.parts ?? []) as ReturnType<typeof blankPart>[]
  const script = INTERVIEW_PARTS.find((p) => p.id === rec.currentPart) ?? INTERVIEW_PARTS[0]!
  const part = parts.find((p) => p.partId === script.id) ?? blankPart(script.id)
  const setPart = (x: Partial<typeof part>) => ed.set({ parts: [...parts.filter((p) => p.partId !== script.id), { ...part, ...x }] })
  const total = INTERVIEW_PARTS.reduce((a, p) => a + p.minutes, 0)
  const before = INTERVIEW_PARTS.slice(0, INTERVIEW_PARTS.indexOf(script)).reduce((a, p) => a + p.minutes, 0)
  const el = elapsedSec(rec)
  const done = rec.status === 'hoan-thanh'

  const toggleTimer = async (start: boolean) => {
    ed.set(start ? { timerRunningSince: nowIso(), startedAt: rec.startedAt || nowIso(), status: 'dang-dien-ra' } : { elapsedSec: Math.round(elapsedSec(rec)), timerRunningSince: '', status: 'tam-dung' })
    await ed.flush()
  }
  const finish = async () => {
    ed.set({ status: 'hoan-thanh', elapsedSec: Math.round(elapsedSec(rec)), timerRunningSince: '' })
    await ed.flush()
    await act.patch('customer', rec.customerId, { interviewStatus: 'hoan-thanh' })
    toast.success('Đã đánh dấu hoàn thành')
  }

  return (
    <div className="space-y-3">
      <Section
        title={`Phỏng vấn ${rec.id}`}
        actions={
          <>
            <SaveIndicator state={ed.state} onResolve={(h) => void ed.resolve(h)} />
            <Tone tone={done ? 'green' : 'blue'}>{STATUS_LABEL[rec.status] ?? rec.status}</Tone>
          </>
        }
      >
        {rec.isDemo && <Callout tone="warn" className="mb-2">{DEMO_LABEL}</Callout>}
        {picker}
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div aria-live="polite" className={cn('rounded-md border px-3 py-1.5 font-mono text-2xl tabular-nums', el > total * 60 && 'border-destructive text-destructive')}>
            {mmss(el)} <span className="text-sm text-muted-foreground">/ {total}:00</span>
          </div>
          {rec.timerRunningSince ? (
            <Button variant="outline" onClick={() => void toggleTimer(false)}>
              ⏸ Tạm dừng
            </Button>
          ) : (
            <Button disabled={done} onClick={() => void toggleTimer(true)}>
              {rec.elapsedSec ? '▶ Tiếp tục' : '▶ Bắt đầu'}
            </Button>
          )}
          <span className="text-xs text-muted-foreground">
            Phần này dự kiến {before}′–{before + script.minutes}′
          </span>
          <div className="w-48">
            <LabeledField label="Người phỏng vấn">
              <Input value={rec.interviewer ?? ''} onChange={(e) => ed.set({ interviewer: e.target.value })} />
            </LabeledField>
          </div>
        </div>
        <label className="mt-3 flex items-start gap-2 text-sm">
          <Checkbox checked={!!rec.recordingConsent} onCheckedChange={(c) => ed.set({ recordingConsent: !!c })} className="mt-0.5" />
          Khách đồng ý ghi âm (chỉ ghi nhận sự đồng ý — app CHƯA ghi âm; dùng thiết bị riêng và lưu tệp an toàn)
        </label>
      </Section>

      <div className="flex flex-wrap gap-1">
        {INTERVIEW_PARTS.map((p) => (
          <Button key={p.id} size="xs" variant={p.id === script.id ? 'default' : 'outline'} onClick={() => ed.set({ currentPart: p.id })}>
            {p.title.split('·')[0]}· {p.minutes}′{parts.find((x) => x.partId === p.id)?.verbatim ? ' ✔' : ''}
          </Button>
        ))}
      </div>

      <Section title={script.title}>
        <div className="space-y-3">
          <p className="rounded-md bg-muted p-3 text-sm italic">“{script.main}”</p>
          <p className="text-xs font-medium">Câu hỏi đào sâu (đánh dấu khi đã hỏi)</p>
          <div className="space-y-1">
            {script.probes.map((x) => (
              <label key={x} className="flex items-center gap-2 text-sm">
                <Checkbox checked={part.probesAsked.includes(x)} onCheckedChange={(c) => setPart({ probesAsked: c ? [...part.probesAsked, x] : part.probesAsked.filter((a) => a !== x) })} /> {x}
              </label>
            ))}
          </div>
          <LabeledField label="Ghi chú NGUYÊN VĂN lời khách">
            <Textarea rows={4} value={part.verbatim} placeholder="Ghi đúng từng chữ khách nói, kể cả từ ngữ đời thường." onChange={(e) => setPart({ verbatim: e.target.value })} />
            {part.verbatim.trim() && (
              <Button size="xs" variant="ghost" onClick={() => setEvDraft({ field: 'verbatim', title: 'Ghi nguyên văn thành bằng chứng', category: defaultPartCategory(script.id), verbatim: true, fixedVerbatim: true })}>
                → Bằng chứng
              </Button>
            )}
          </LabeledField>
          <LabeledField label="Nhận định riêng của người phỏng vấn (KHÔNG phải lời khách)">
            <Textarea rows={3} value={part.interpretation} onChange={(e) => setPart({ interpretation: e.target.value })} />
            {part.interpretation.trim() && (
              <Button size="xs" variant="ghost" onClick={() => setEvDraft({ field: 'interpretation', title: 'Ghi nhận định thành bằng chứng', category: defaultPartCategory(script.id), verbatim: false, fixedVerbatim: true })}>
                → Bằng chứng
              </Button>
            )}
          </LabeledField>
          <Tags label="Thẻ nỗi đau" value={part.painTags} options={INTERVIEW_PAIN_TAGS} onChange={(v) => setPart({ painTags: v })} />
          <Tags label="Thẻ hành vi" value={part.behaviorTags} options={INTERVIEW_BEHAVIOR_TAGS} onChange={(v) => setPart({ behaviorTags: v })} />
          <Tags label="Thẻ sự kiện kích hoạt" value={part.triggerTags} options={INTERVIEW_TRIGGER_TAGS} onChange={(v) => setPart({ triggerTags: v })} />
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={part.needsVerification} onCheckedChange={(c) => setPart({ needsVerification: !!c })} /> Cần xác minh lại thông tin phần này
          </label>
        </div>
      </Section>

      <Section title="Kết thúc buổi">
        <LabeledField label="Tóm tắt buổi phỏng vấn">
          <Textarea rows={4} value={rec.summary ?? ''} onChange={(e) => ed.set({ summary: e.target.value })} />
        </LabeledField>
        <div className="mt-3 flex flex-wrap gap-2">
          {!done ? (
            <Button onClick={() => void finish()}>Hoàn thành phỏng vấn</Button>
          ) : (
            <Button variant="outline" onClick={() => void act.patch('interview', rec.id, { status: 'tam-dung' }, { summary: 'Mở lại buổi phỏng vấn' })}>
              Mở lại
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={async () => {
              const r = await act.create('interview', { customerId: cid, parts: parts.map((p) => blankPart(p.partId)) }, { summary: `Tạo buổi phỏng vấn mới cho ${cid}` })
              setPickId(r.id)
              toast.success('Đã tạo buổi mới')
            }}
          >
            + Buổi phỏng vấn mới
          </Button>
        </div>
      </Section>

      <EvidenceDialog
        draft={evDraft}
        onCancel={() => setEvDraft(null)}
        onDone={async (category) => {
          const field = evDraft!.field
          setEvDraft(null)
          await ed.flush()
          const latest = db.get('interview', rec.id) ?? rec
          await act.create('evidence', evidenceFromPart(latest, script.id, field, category), { summary: `Tạo bằng chứng từ ${rec.id} · ${script.id}` })
          toast.success('Đã tạo bằng chứng')
        }}
      />
    </div>
  )
}
