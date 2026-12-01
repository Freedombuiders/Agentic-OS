import { useCallback, useEffect, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { GrowthRecord } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useGrowthActions, useGrowthDb, useRecordEditor } from '../../growth-api'
import { dateTimeVi } from '../../lib/format'
import type { FieldDef } from '../../lib/fields'
import { FieldForm } from '../../ui/field-form'
import { Callout, Empty, SaveIndicator, Section, useConfirm } from '../../ui/common'
import {
  EXP_DECISION,
  EXP_RESULT,
  EXP_RESULT_SHORT,
  EVIDENCE_AUTHOR,
  WHO_DEMO_EXAMPLES,
  WHO_FIELDS,
  WHO_PRIORITY,
  WHO_STATUS,
  WHO_STATUS_KEYS,
  WHO_WIDE,
  assessmentOf,
  newWhoData,
  whoCanTransition,
  whoEditPatch,
  whoTransitionPatch,
  whyMissing,
} from '../../domain/features'
import { customerName } from './library'
import { DemoBanner, DemoBadge, Lbl, SimpleSelect, TextArea, toOptions } from './parts'
import { useRun } from './use-run'

const sortWho = (a: GrowthRecord, b: GrowthRecord) => String(a.code).localeCompare(String(b.code))
const tone = (s: string) => (s === 'da-kiem-chung' ? 'default' : s === 'bi-bac-bo' ? 'destructive' : 'secondary')

export const EXPERIMENT_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Tên thử nghiệm', type: 'text', essential: true },
  { key: 'metric', label: 'Chỉ số đo', type: 'text', essential: true },
  { key: 'successCriteria', label: 'Tiêu chí thành công', type: 'longtext', essential: true },
  { key: 'startDate', label: 'Bắt đầu', type: 'date', essential: true },
  { key: 'endDate', label: 'Kết thúc', type: 'date', essential: true },
  { key: 'result', label: 'Kết quả', type: 'select', essential: true, options: toOptions(EXP_RESULT) },
  { key: 'resultEvidence', label: 'Bằng chứng kết quả (lead, tư vấn, hợp đồng, đóng góp thực tế)', type: 'longtext', essential: true },
  { key: 'decision', label: 'Quyết định', type: 'select', options: toOptions(EXP_DECISION) },
  { key: 'notes', label: 'Ghi chú', type: 'longtext' },
]

/** Sửa thẻ WHO: gom thay đổi, lưu sau 800ms; mỗi lần lưu ghi lịch sử + tăng phiên bản (gộp nếu < 10 phút). */
function useWhoEditor(id: string) {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const server = db.get('who', id)
  const [local, setLocal] = useState<Record<string, unknown>>({})
  const pending = useRef<Record<string, unknown>>({})
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [status, setStatus] = useState('')
  const dbRef = useRef(db)
  useEffect(() => {
    dbRef.current = db
  })
  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    const ch = pending.current
    if (!Object.keys(ch).length) return
    pending.current = {}
    const cur = dbRef.current.get('who', id)
    if (!cur) return
    const patch = whoEditPatch(cur, ch, dbRef.current.settings.userName)
    setStatus('Đang lưu…')
    try {
      if (patch) await act.patch('who', id, patch, { summary: `Sửa giả thuyết ${cur.code}` })
      setStatus('Đã lưu vào vault')
      setLocal((l) => {
        const n = { ...l }
        for (const k of Object.keys(ch)) if (JSON.stringify(n[k]) === JSON.stringify(ch[k])) delete n[k]
        return n
      })
    } catch {
      setStatus('Chưa lưu được')
    }
  }, [act, id])
  useEffect(() => () => void flush(), [flush])
  const set = (c: Record<string, unknown>) => {
    setLocal((l) => ({ ...l, ...c }))
    pending.current = { ...pending.current, ...c }
    setStatus('Đang sửa…')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), 800)
  }
  return { w: server ? ({ ...server, ...local } as GrowthRecord) : undefined, set, flush, status }
}

/** 5. D2. XÂY DỰNG 03 GIẢ THUYẾT WHO 10X™ */
export function WhoTab() {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const { run, split } = useRun()
  const list = db.list('who').sort(sortWho)
  const [sel, setSel] = useState(list[0]?.id ?? '')
  const create = async () => {
    const rec = await act.create('who', newWhoData(list.length, db.settings.userName, { linkedCustomerIds: split.top, rankingRunId: run?.id ?? '' }), { summary: 'Tạo thẻ WHO' })
    setSel(rec.id)
    toast.success('Đã tạo thẻ WHO')
  }
  return (
    <div className="space-y-4">
      <Section
        title="D2. XÂY DỰNG 03 GIẢ THUYẾT WHO 10X™"
        actions={
          <>
            <Button size="sm" onClick={() => void create()}>
              <Plus /> Thẻ WHO
            </Button>
            {list.length === 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  for (let i = 0; i < 3; i++) {
                    const rec = await act.create('who', newWhoData(i, db.settings.userName, { linkedCustomerIds: split.top, rankingRunId: run?.id ?? '' }), { summary: 'Tạo 3 thẻ WHO trống' })
                    if (i === 0) setSel(rec.id)
                  }
                  toast.success('Đã tạo 3 thẻ trống')
                }}
              >
                Tạo 3 thẻ trống
              </Button>
            )}
          </>
        }
      >
        <p className="mb-2 text-xs">Mỗi thẻ có 20 mục. Thêm hoặc bớt thẻ tuỳ ý. Giả thuyết ≠ khách tốt nhất trong quá khứ ≠ WHO đã kiểm chứng.</p>
        <details className="mb-3 rounded-md border border-amber-300/60 p-2 text-xs">
          <summary className="cursor-pointer font-medium">Xem ví dụ — CASE GIẢ LẬP (chỉ để tham khảo cách viết)</summary>
          <div className="mt-2 space-y-1">
            <DemoBanner />
            {WHO_DEMO_EXAMPLES.map((s) => (
              <p key={s.code}>
                <b>{s.code}:</b> {s.whoIs}
              </p>
            ))}
          </div>
        </details>
        <div className="flex flex-wrap gap-2">
          {list.map((s) => (
            <button key={s.id} type="button" onClick={() => setSel(s.id)} className={cn('flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs', sel === s.id ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>
              {s.code} · {s.name || '(chưa tên)'} <Badge variant={tone(s.status)}>{WHO_STATUS[s.status]}</Badge>
              {s.isDemo && <DemoBadge />}
            </button>
          ))}
        </div>
      </Section>
      {sel && db.get('who', sel) ? <WhoCard key={sel} id={sel} onDeleted={() => setSel('')} /> : list.length === 0 && <Empty>Chưa có giả thuyết WHO.</Empty>}
    </div>
  )
}

function WhoCard({ id, onDeleted }: { id: string; onDeleted: () => void }) {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const { ask, dialog } = useConfirm()
  const { w, set, flush, status } = useWhoEditor(id)
  const { run } = useRun()
  if (!w) return null
  const features = db.list('feature')
  const chosen = run ? features.filter((f) => assessmentOf(f, run.id).selected) : []
  const rest = features.filter((f) => !chosen.includes(f))
  const evidence = db.list('evidence')
  const linkedEv: string[] = w.linkedEvidenceIds ?? []
  const linkedF: string[] = w.linkedFeatureIds ?? []
  const missing = whyMissing(w)
  return (
    <Section
      title={`${w.code} — ${w.name || '(chưa đặt tên)'}`}
      actions={
        <>
          <Badge variant="outline">phiên bản {w.version}</Badge>
          <Badge variant={tone(w.status)}>{WHO_STATUS[w.status]}</Badge>
          <Button
            size="xs"
            variant="destructive"
            onClick={async () => {
              const reason = await ask<string>({ title: `Xoá ${w.code}?`, input: { label: 'Lý do' }, danger: true, confirmText: 'Chuyển vào thùng rác' })
              if (reason === null) return
              await act.softDelete('who', w.id, String(reason))
              onDeleted()
            }}
          >
            <Trash2 /> Xoá…
          </Button>
        </>
      }
    >
      {dialog}
      <div className="space-y-4">
        {w.isDemo && <DemoBanner />}
        {missing.length > 0 && <Callout tone="warn">Còn trống: {missing.join(' · ')}</Callout>}
        <div className="grid gap-3 sm:grid-cols-2">
          {WHO_FIELDS.map((d) => (
            <Lbl key={d.key} label={<>{d.label}{d.required && <span className="text-destructive"> *</span>}</>} className={WHO_WIDE.includes(d.key) ? 'sm:col-span-2' : ''}>
              {d.key === 'name' || d.key === 'owner' ? <Input value={String(w[d.key] ?? '')} onChange={(e) => set({ [d.key]: e.target.value })} /> : <TextArea value={String(w[d.key] ?? '')} onChange={(v) => set({ [d.key]: v })} rows={2} />}
            </Lbl>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Lbl label="Đặc điểm liên kết (ưu tiên 3–5 đặc điểm đã chọn)">
            <div className="space-y-1">
              {[...chosen, ...rest].map((f) => (
                <label key={f.id} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={linkedF.includes(f.id)} onCheckedChange={(v) => set({ linkedFeatureIds: v ? [...linkedF, f.id] : linkedF.filter((x) => x !== f.id) })} />
                  {f.name}
                  {chosen.includes(f) ? ' ★' : ''}
                </label>
              ))}
              {features.length === 0 && <p className="text-xs text-muted-foreground">Chưa có đặc điểm.</p>}
            </div>
          </Lbl>
          <Lbl label={`Bằng chứng liên kết (${linkedEv.length})`}>
            <SimpleSelect
              value=""
              placeholder="+ thêm bằng chứng…"
              onChange={(v) => v && set({ linkedEvidenceIds: [...new Set([...linkedEv, v])] })}
              options={evidence.filter((e) => !linkedEv.includes(e.id)).map((e) => ({ value: e.id, label: `${e.id} · ${e.author === 'khach-noi-nguyen-van' ? 'nguyên văn' : 'nhận định'} · ${String(e.content).slice(0, 50)}` }))}
            />
            <ul className="mt-1 space-y-1 text-xs">
              {linkedEv.map((d) => {
                const m = db.get('evidence', d)
                return (
                  <li key={d}>
                    {m ? (
                      <>
                        “{m.content}” — {customerName(db, m.customerId)} <span className="text-muted-foreground">({m.sourceField || EVIDENCE_AUTHOR[m.author]})</span>
                      </>
                    ) : (
                      <span className="text-destructive">{d} (không còn)</span>
                    )}{' '}
                    <button type="button" className="text-primary hover:underline" onClick={() => set({ linkedEvidenceIds: linkedEv.filter((x) => x !== d) })}>
                      gỡ
                    </button>
                  </li>
                )
              })}
            </ul>
          </Lbl>
        </div>
        <p className="text-xs text-muted-foreground">Khách Top liên kết: {(w.linkedCustomerIds ?? []).map((d: string) => customerName(db, d)).join(', ') || '—'}</p>
        <details className="rounded-md border p-2 text-xs">
          <summary className="cursor-pointer font-medium">20. Lịch sử cập nhật ({(w.history ?? []).length})</summary>
          <ul className="mt-2 space-y-1">
            {[...(w.history ?? [])].reverse().map((d: { at: string; by: string; action: string; toStatus?: string; changedFields?: string[]; note?: string }, i: number) => (
              <li key={i}>
                <b>{dateTimeVi(d.at)}</b> · {d.by} · {d.action}
                {d.toStatus ? ` → ${WHO_STATUS[d.toStatus]}` : ''}
                {d.changedFields?.length ? ` · ${d.changedFields.join(', ')}` : ''}
                {d.note ? ` · ${d.note}` : ''}
              </li>
            ))}
          </ul>
        </details>
        <div className="flex items-center gap-3">
          <Button size="sm" variant="outline" onClick={() => void flush()}>
            Lưu ngay
          </Button>
          <span className="text-xs text-muted-foreground">{status || 'Tự lưu sau khi ngừng gõ. Trạng thái đổi ở tab 6.'}</span>
        </div>
      </div>
    </Section>
  )
}

/** 6. Ưu tiên & kiểm chứng. */
export function ValidateTab() {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const { ask, dialog } = useConfirm()
  const list = db.list('who').sort(sortWho)
  const exps = db.list('experiment')
  const [open, setOpen] = useState('')
  const move = async (w: GrowthRecord, to: string) => {
    const c = whoCanTransition(w, to, exps)
    const by = db.settings.userName
    const apply = (note: string, force: boolean) => act.patch('who', w.id, whoTransitionPatch(w, to, note, exps, by, force), { summary: `${w.code}: ${WHO_STATUS[w.status]} → ${WHO_STATUS[to]}` }).then(() => toast.success(force ? 'Đã chuyển (ghi cảnh báo vào lịch sử)' : 'Đã chuyển trạng thái'))
    if (c.ok) {
      const note = await ask<string>({ title: `${w.code}: chuyển sang “${WHO_STATUS[to]}”`, input: { label: 'Ghi chú (tuỳ chọn)' } })
      if (note !== null) await apply(String(note), false)
      return
    }
    if (to === 'da-kiem-chung') {
      await ask({ title: 'Chưa thể kiểm chứng', description: (<><p>Không tự chuyển giả thuyết thành “Đã kiểm chứng” chỉ vì điểm cao.</p><ul className="mt-2 list-disc pl-5">{c.reasons.map((r) => <li key={r}>{r}</li>)}</ul></>), confirmText: 'Đã hiểu' })
      return
    }
    const note = await ask<string>({ title: 'Chưa đủ điều kiện', description: <ul className="list-disc pl-5">{c.reasons.map((r) => <li key={r}>{r}</li>)}</ul>, input: { label: 'Vẫn chuyển — ghi lý do (bắt buộc)', required: true }, confirmText: 'Chuyển kèm cảnh báo', danger: true })
    if (note) await apply(String(note), true)
  }
  const setPriority = async (w: GrowthRecord, p: string) => {
    if (p === 'uu-tien') for (const o of list) if (o.id !== w.id && o.priority === 'uu-tien') await act.patch('who', o.id, { priority: 'du-phong' })
    await act.patch('who', w.id, { priority: p }, { summary: `${w.code}: ${WHO_PRIORITY[p]}` })
  }
  return (
    <div className="space-y-4">
      {dialog}
      {list.map((w) => {
        const mine = exps.filter((e) => e.whoId === w.id)
        return (
          <Section key={w.id} title={`${w.code} — ${w.name}`} actions={<SimpleSelect className="w-44" value={w.priority ?? ''} onChange={(v) => void setPriority(w, v)} options={toOptions(WHO_PRIORITY)} />}>
            <div className="space-y-3">
              {w.isDemo && <DemoBanner />}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                Trạng thái: <b>{WHO_STATUS[w.status]}</b> →
                {WHO_STATUS_KEYS.filter((s) => s !== w.status).map((s) => {
                  const c = whoCanTransition(w, s, exps)
                  return (
                    <Button key={s} size="xs" variant={c.ok ? 'secondary' : 'ghost'} title={c.ok ? '' : c.reasons.join(' ')} onClick={() => void move(w, s)}>
                      {WHO_STATUS[s]}
                      {c.ok ? '' : ' ⚠'}
                    </Button>
                  )
                })}
              </div>
              <p className="text-xs">
                <b>Tiêu chí kiểm chứng:</b> {w.validationCriteria || <span className="text-muted-foreground">chưa ghi</span>}
              </p>
              <div className="flex items-center justify-between">
                <strong className="text-sm">Thử nghiệm kiểm chứng ({mine.length})</strong>
                <Button size="xs" variant="outline" onClick={async () => { const e = await act.create('experiment', { whoId: w.id, whoVersion: w.version, name: `Thử nghiệm ${w.code}`, successCriteria: w.validationCriteria }, { summary: 'Tạo thử nghiệm' }); setOpen(e.id) }}>
                  <Plus /> Thử nghiệm
                </Button>
              </div>
              {mine.map((e) => (
                <div key={e.id} className="rounded-md border p-2">
                  <button type="button" className="text-left text-sm text-primary hover:underline" onClick={() => setOpen(open === e.id ? '' : e.id)}>
                    {e.name} · {EXP_RESULT_SHORT[e.result]} · WHO v{e.whoVersion}
                  </button>
                  {open === e.id && <ExperimentEditor id={e.id} />}
                </div>
              ))}
            </div>
          </Section>
        )
      })}
      {list.length === 0 && <Empty>Chưa có giả thuyết WHO</Empty>}
    </div>
  )
}

export function ExperimentEditor({ id }: { id: string }) {
  const { record, set, state, resolve } = useRecordEditor('experiment', id)
  const act = useGrowthActions()
  const { ask, dialog } = useConfirm()
  if (!record) return null
  return (
    <div className="mt-3 space-y-2">
      {dialog}
      <div className="flex items-center justify-between">
        <SaveIndicator state={state} onResolve={resolve} />
        <Button size="xs" variant="ghost" onClick={async () => { if (await ask({ title: 'Xoá thử nghiệm?', danger: true, confirmText: 'Xoá' })) await act.softDelete('experiment', id, '') }}>
          <Trash2 /> Xoá
        </Button>
      </div>
      <FieldForm kind="experiment" record={record} fields={EXPERIMENT_FIELDS} onChange={set} />
    </div>
  )
}

