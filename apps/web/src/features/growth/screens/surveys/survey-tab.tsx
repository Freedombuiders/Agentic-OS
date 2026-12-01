// 1. Biểu mẫu khảo sát: phiếu theo khách, câu hỏi có logic điều kiện, nộp phiếu, ghi câu trả lời thành bằng chứng.
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { DEMO_LABEL, Callout, Section, SaveIndicator, useConfirm } from '../../ui/common'
import { useGrowthActions, useGrowthDb, useRecordEditor } from '../../growth-api'
import { today } from '../../lib/format'
import { SURVEY_SECTIONS_DEFAULT, type SurveyQuestion } from '../../domain/surveys-data'
import { ensureSurvey } from './ensure'
import { evidenceFromAnswer, hasAnswer, surveyProgress, validateAnswer, visibleQuestions, type AnswerValue } from '../../domain/surveys'
import { CustomerPicker, LabeledField, Tone } from './bits'
import { EvidenceDialog, type EvidenceDraft } from './evidence-dialog'

function QuestionInput({ q, value, onChange }: { q: SurveyQuestion; value: AnswerValue; onChange: (v: AnswerValue) => void }) {
  if (q.type === 'single')
    return (
      <div className="space-y-1">
        {q.options?.map((o) => (
          <label key={o} className="flex items-center gap-2 text-sm">
            <input type="radio" checked={value === o} onChange={() => onChange(o)} /> {o}
          </label>
        ))}
        {hasAnswer(value) && (
          <button type="button" className="text-xs text-muted-foreground underline" onClick={() => onChange(null)}>
            bỏ chọn
          </button>
        )}
      </div>
    )
  if (q.type === 'multi') {
    const cur = Array.isArray(value) ? value : []
    return (
      <div className="space-y-1">
        {q.options?.map((o) => (
          <label key={o} className="flex items-center gap-2 text-sm">
            <Checkbox checked={cur.includes(o)} onCheckedChange={(c) => onChange(c ? [...cur, o] : cur.filter((x) => x !== o))} /> {o}
          </label>
        ))}
      </div>
    )
  }
  if (q.type === 'scale') {
    const lo = q.scaleMin ?? 0
    const hi = q.scaleMax ?? 10
    return (
      <div className="flex flex-wrap gap-1">
        {Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).map((n) => (
          <Button key={n} type="button" size="xs" variant={value === n ? 'default' : 'outline'} onClick={() => onChange(value === n ? null : n)}>
            {n}
          </Button>
        ))}
      </div>
    )
  }
  if (q.type === 'number')
    return (
      <Input
        type="number"
        min={0}
        value={typeof value === 'number' ? value : ''}
        placeholder={/VND/.test(q.text) ? 'VND' : ''}
        onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      />
    )
  if (q.type === 'date') return <Input type="date" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
  if (q.type === 'text') return <Input value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
  return <Textarea rows={3} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
}

export function SurveyTab({ cid, setCid }: { cid: string; setCid: (v: string) => void }) {
  const db = useGrowthDb()
  const act = useGrowthActions()
  const { ask, dialog } = useConfirm()
  const resp = db?.list('surveyResponse').find((r) => r.customerId === cid)
  const ed = useRecordEditor('surveyResponse', resp?.id)
  const [sec, setSec] = useState('A')
  const [evDraft, setEvDraft] = useState<(EvidenceDraft & { q: SurveyQuestion }) | null>(null)
  if (!db) return null
  const picker = (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      Khách: <CustomerPicker value={cid} onChange={setCid} />
    </div>
  )
  if (!cid)
    return (
      <Section title="Biểu mẫu khảo sát">
        {picker}
        <p className="mt-2 text-sm text-muted-foreground">Chọn khách để mở hoặc tạo phiếu khảo sát.</p>
      </Section>
    )

  const createResponse = async () => {
    await ensureSurvey(db, act, cid)
    toast.success('Đã tạo phiếu khảo sát')
  }

  const rec = ed.record
  const tpl = rec ? db.get('surveyTemplate', rec.templateId) : undefined
  if (!rec || !tpl)
    return (
      <Section title="Biểu mẫu khảo sát">
        {picker}
        <p className="mt-2 text-sm">Khách chưa có phiếu.</p>
        <Button className="mt-2" size="sm" onClick={() => void createResponse()}>
          Tạo phiếu khảo sát
        </Button>
      </Section>
    )

  const sections = tpl.sections as typeof SURVEY_SECTIONS_DEFAULT
  const answers = (rec.answers ?? {}) as Record<string, AnswerValue>
  const visible = new Set(visibleQuestions(sections, answers).map((q) => q.id))
  const prog = surveyProgress(tpl, rec)
  const cur = sections.find((s) => s.id === sec) ?? sections[0]!
  const submitted = rec.status === 'da-nop'

  const submit = async () => {
    await ed.flush()
    if (prog.answered < prog.visible) {
      const ok = await ask({ title: 'Nộp khi còn câu chưa trả lời?', description: `Còn ${prog.visible - prog.answered} câu trống. Câu trống được ghi là thiếu dữ liệu, không tự điền.`, confirmText: 'Nộp phiếu' })
      if (!ok) return
    }
    await act.patch('surveyResponse', rec.id, { status: 'da-nop', respondedAt: rec.respondedAt || today() }, { summary: 'Nộp phiếu khảo sát' })
    await act.patch('customer', rec.customerId, { surveyStatus: 'hoan-thanh' })
    toast.success('Đã nộp phiếu')
  }

  return (
    <div className="space-y-3">
      {dialog}
      <Section
        title={`Phiếu ${rec.id} · ${tpl.name} v${tpl.version}`}
        actions={
          <>
            <SaveIndicator state={ed.state} onResolve={(h) => void ed.resolve(h)} />
            <Tone tone={submitted ? 'green' : 'blue'}>{submitted ? 'Đã nộp' : 'Nháp'}</Tone>
          </>
        }
      >
        {rec.isDemo && <Callout tone="warn" className="mb-2">{DEMO_LABEL}</Callout>}
        {picker}
        <p className="mt-2 text-xs">
          Đã trả lời {prog.answered}/{prog.visible} câu đang hiển thị
        </p>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          <LabeledField label="Ngày khảo sát">
            <Input type="date" value={rec.respondedAt ?? ''} onChange={(e) => ed.set({ respondedAt: e.target.value })} />
          </LabeledField>
          <LabeledField label="Người thu thập">
            <Input value={rec.collectedBy ?? ''} onChange={(e) => ed.set({ collectedBy: e.target.value })} />
          </LabeledField>
          <LabeledField label="Kênh">
            <Input value={rec.channel ?? ''} placeholder="Gọi điện / gặp trực tiếp / Google Form" onChange={(e) => ed.set({ channel: e.target.value })} />
          </LabeledField>
        </div>
      </Section>

      <div className="flex flex-wrap gap-1">
        {sections.map((s) => {
          const vis = s.questions.filter((q) => visible.has(q.id))
          return (
            <Button key={s.id} size="xs" variant={s.id === cur.id ? 'default' : 'outline'} onClick={() => setSec(s.id)}>
              {s.title} ({vis.filter((q) => hasAnswer(answers[q.id])).length}/{vis.length})
            </Button>
          )
        })}
      </div>

      <Section title={cur.title}>
        <div className="space-y-4">
          {cur.questions
            .filter((q) => visible.has(q.id))
            .map((q) => {
              const err = validateAnswer(q, answers[q.id])
              const canEvidence = hasAnswer(answers[q.id]) && (q.type === 'longtext' || q.type === 'text' || q.type === 'multi')
              return (
                <div key={q.id} className={cn('space-y-1', q.showIf && 'border-l-2 pl-3')}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium">
                      <code className="mr-1 text-xs">{q.id}</code>
                      {q.text}
                    </p>
                    {canEvidence && (
                      <Button size="xs" variant="ghost" onClick={() => setEvDraft({ q, title: 'Ghi câu trả lời thành bằng chứng', category: q.category ?? 'pain', verbatim: q.type === 'longtext' || q.id === 'G1' })}>
                        → Bằng chứng
                      </Button>
                    )}
                  </div>
                  {q.help && <p className="text-[11px] text-muted-foreground">{q.help}</p>}
                  <QuestionInput q={q} value={answers[q.id]} onChange={(v) => ed.set({ answers: { ...answers, [q.id]: v } })} />
                  {err && <p className="text-xs text-destructive">{err}</p>}
                </div>
              )
            })}
          <p className="text-xs text-muted-foreground">Câu hỏi phụ chỉ hiện khi câu trả lời trước đó liên quan (logic điều kiện).</p>
        </div>
      </Section>

      <div className="flex gap-2">
        {!submitted ? (
          <Button onClick={() => void submit()}>Nộp phiếu</Button>
        ) : (
          <Button variant="outline" onClick={() => void act.patch('surveyResponse', rec.id, { status: 'nhap' }, { summary: 'Mở lại phiếu để sửa' })}>
            Mở lại để sửa
          </Button>
        )}
      </div>

      <EvidenceDialog
        draft={evDraft}
        onCancel={() => setEvDraft(null)}
        onDone={async (category, verbatim) => {
          const q = evDraft!.q
          setEvDraft(null)
          await ed.flush()
          const latest = db.get('surveyResponse', rec.id) ?? rec
          await act.create('evidence', evidenceFromAnswer(latest, q, category, verbatim), { summary: `Tạo bằng chứng từ ${rec.id} · ${q.id}` })
          toast.success('Đã tạo bằng chứng liên kết tới phiếu gốc')
        }}
      />
    </div>
  )
}
