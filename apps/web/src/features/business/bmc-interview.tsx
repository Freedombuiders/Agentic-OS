import { useMemo, useState } from 'react'
import { Check, MessageSquare, Wand2 } from 'lucide-react'
import { BMC_BLOCK_LABELS, BMC_INTERVIEW, type BmcBlock, type BmcData, type BrainRecord } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Textarea } from '@/components/ui/textarea'
import { businessI18n } from '@/i18n/business'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useRecordSaver } from './canvas-parts'
import { useHandoffAction } from './use-handoff-action'

type Step = BmcBlock | 'opening'
const stepOf = (b: BmcBlock | null): Step => b ?? 'opening'
const STEPS: Step[] = [...new Set(BMC_INTERVIEW.map((q) => stepOf(q.block)))]

/** Phỏng vấn 20 câu theo khối: lưu vào record.data.phongVan; bot biến câu trả lời thành canvas. */
export function BmcInterview({ record, path, initialStep }: { record: BrainRecord<BmcData>; path: string; initialStep?: string | null }) {
  const t = businessI18n.useT()
  const locale = useLocale()
  const { save, saving } = useRecordSaver(path, record)
  const handoff = useHandoffAction()
  const saved = record.data.phongVan ?? {}
  // Chỉ giữ phần đang sửa; giá trị hiển thị = bản sửa ?? bản đã lưu (nên bot ghi thêm vẫn hiện ra khi chưa sửa).
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [step, setStep] = useState<Step>(STEPS.includes(initialStep as Step) ? (initialStep as Step) : STEPS[0]!)
  const val = (id: string) => edits[id] ?? saved[id] ?? ''
  const dirty = Object.keys(edits).some((id) => edits[id] !== (saved[id] ?? ''))
  const answered = (id: string) => !!val(id).trim()
  const done = BMC_INTERVIEW.filter((q) => answered(q.id)).length
  const stepLabel = (s: Step) => (s === 'opening' ? t('iv.opening') : BMC_BLOCK_LABELS[s][locale])
  const qs = useMemo(() => BMC_INTERVIEW.filter((q) => stepOf(q.block) === step), [step])
  const idx = STEPS.indexOf(step)
  const hint = step === 'opening' ? '' : BMC_BLOCK_LABELS[step].hint

  const goto = (s: Step) => {
    if (s === step) return
    if (dirty && !window.confirm(t('iv.unsaved'))) return
    if (dirty) setEdits({})
    setStep(s)
  }

  async function saveAll(): Promise<boolean> {
    const merged: Record<string, string> = {}
    for (const q of BMC_INTERVIEW) { const v = val(q.id).trim(); if (v) merged[q.id] = v }
    const next: BmcData = { ...record.data, phongVan: merged }
    // Câu "tên" đã trả lời mà canvas còn tên mặc định thì lấy làm tên canvas.
    const name = merged.gt1?.slice(0, 160)
    if (name && (record.data.ten === 'Business Model Canvas')) next.ten = name
    const ok = await save(next)
    if (ok) setEdits({})
    return ok
  }
  async function saveNext() {
    if (dirty && !(await saveAll())) return
    if (idx < STEPS.length - 1) setStep(STEPS[idx + 1]!)
  }
  async function send(mode: 'fill' | 'interview') {
    if (dirty && !(await saveAll())) return
    await handoff.run({ mode, note: t(mode === 'fill' ? 'iv.fillNote' : 'iv.chatNote') })
  }

  return (
    <div className="grid gap-3 lg:grid-cols-[220px_minmax(0,1fr)_300px]">
      <Card className="gap-1 rounded-[14px] p-2">
        {STEPS.map((s) => {
          const ids = BMC_INTERVIEW.filter((q) => stepOf(q.block) === s).map((q) => q.id)
          const complete = ids.every(answered)
          return (
            <button key={s} type="button" onClick={() => goto(s)} className={cn('flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] hover:bg-muted', s === step && 'bg-primary/10 font-medium text-primary')}>
              <span className={cn('flex size-4 shrink-0 items-center justify-center rounded-full border', complete && 'border-primary bg-primary text-primary-foreground')}>{complete && <Check className="size-3" />}</span>
              <span className="truncate">{stepLabel(s)}</span>
            </button>
          )
        })}
      </Card>

      <Card className="gap-4 rounded-[14px] p-4">
        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold">{stepLabel(step)}</h3>
            {dirty && <span className="text-[11.5px] text-amber-600 dark:text-amber-400">{t('iv.unsavedBadge')}</span>}
          </div>
          {hint && <p className="mt-0.5 text-[12.5px] text-muted-foreground">{hint}</p>}
        </div>
        {qs.map((q) => (
          <label key={q.id} className="block space-y-1.5">
            <span className="text-[13.5px] font-medium">{q[locale]}</span>
            <Textarea rows={4} value={val(q.id)} placeholder={t('iv.placeholder')} onChange={(e) => setEdits((d) => ({ ...d, [q.id]: e.target.value }))} />
          </label>
        ))}
        <div className="flex justify-between gap-2">
          <Button variant="ghost" disabled={idx === 0} onClick={() => goto(STEPS[idx - 1]!)}>{t('iv.back')}</Button>
          <Button disabled={saving} onClick={() => void saveNext()}>{saving ? t('common.saving') : idx === STEPS.length - 1 ? t('iv.saveDone') : t('iv.saveNext')}</Button>
        </div>
      </Card>

      <Card className="h-fit gap-3 rounded-[14px] p-4">
        <div>
          <p className="text-[13px] font-semibold">{t('iv.title')}</p>
          <p className="mt-1 text-[12px] text-muted-foreground">{t('iv.progress', { done, total: BMC_INTERVIEW.length })}</p>
          <Progress value={(done / BMC_INTERVIEW.length) * 100} className="mt-1.5" />
        </div>
        <div className="border-t pt-3">
          <p className="text-[13px] font-semibold">{t('iv.sideTitle')}</p>
          <p className="mt-1 mb-2.5 text-[12px] text-muted-foreground">{t('iv.sideDesc')}</p>
          <div className="flex flex-col gap-2">
            <Button disabled={handoff.pending || saving || done === 0} onClick={() => void send('fill')}><Wand2 /> {t('iv.fill')}</Button>
            <Button variant="outline" className="h-auto whitespace-normal py-2" disabled={handoff.pending || saving} onClick={() => void send('interview')}><MessageSquare /> {t('iv.chat')}</Button>
          </div>
        </div>
      </Card>
    </div>
  )
}
