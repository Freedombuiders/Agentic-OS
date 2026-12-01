import { useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import type { GrowthRecord } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { useGrowthActions, useGrowthDb, useRecordEditor } from '../../growth-api'
import { dateTimeVi } from '../../lib/format'
import { Callout, DEMO_LABEL, Empty, SaveIndicator, Section, SplitView, useConfirm } from '../../ui/common'
import {
  EVIDENCE_AUTHOR,
  EVIDENCE_CATEGORY,
  EVIDENCE_VERIFY,
  FEATURE_CATEGORIES,
  FEATURE_DATA_TYPES,
  FEATURE_DATA_TYPES_SHORT,
  featureIssues,
  hasObservation,
  withObservation,
  type Observation,
} from '../../domain/features'
import { DemoBanner, DemoBadge, Lbl, NumInput, SimpleSelect, TextArea, toOptions } from './parts'

export const customerName = (db: NonNullable<ReturnType<typeof useGrowthDb>>, id: string) => {
  const c = db.get('customer', id)
  return c ? c.anonymousName || c.fullName || c.id : `${id} (không còn)`
}

export function LibraryTab() {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const [sel, setSel] = useState('')
  const [cat, setCat] = useState('')
  const rows = db.list('feature').filter((f) => !cat || f.category === cat)
  const detail = sel && db.get('feature', sel) ? <FeatureDetail key={sel} id={sel} onClose={() => setSel('')} /> : undefined
  return (
    <SplitView
      list={
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <SimpleSelect className="w-48" value={cat} onChange={setCat} placeholder="Mọi nhóm" options={[{ value: '', label: 'Mọi nhóm' }, ...toOptions(FEATURE_CATEGORIES)]} />
            <Button
              size="sm"
              onClick={async () => {
                const r = await act.create('feature', { name: 'Đặc điểm mới', category: cat || 'hoan-canh' }, { summary: 'Tạo đặc điểm' })
                setSel(r.id)
                toast.success('Đã tạo đặc điểm')
              }}
            >
              <Plus /> Đặc điểm
            </Button>
          </div>
          {rows.length === 0 ? (
            <Empty>
              <strong>Chưa có đặc điểm.</strong> Thêm đặc điểm theo 6 nhóm: hoàn cảnh, dự án, sự kiện kích hoạt, nỗi đau, hành vi tìm kiếm, điều kiện quyết định.
            </Empty>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Đặc điểm</TableHead>
                    <TableHead>Nhóm</TableHead>
                    <TableHead>Kiểu</TableHead>
                    <TableHead>Nhận diện trước bán</TableHead>
                    <TableHead className="text-right">Quan sát</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((f) => (
                    <TableRow key={f.id} data-state={f.id === sel ? 'selected' : undefined} className="cursor-pointer" onClick={() => setSel(f.id)}>
                      <TableCell className="font-medium">
                        {f.name} {f.isDemo && <DemoBadge />}
                      </TableCell>
                      <TableCell>{FEATURE_CATEGORIES[f.category] ?? f.category}</TableCell>
                      <TableCell>{FEATURE_DATA_TYPES_SHORT[f.dataType] ?? f.dataType}</TableCell>
                      <TableCell>{f.observableBeforePurchase ? 'Có' : 'Không'}</TableCell>
                      <TableCell className="text-right tabular-nums">{(f.observations ?? []).filter(hasObservation).length}</TableCell>
                      <TableCell>{featureIssues(f).length > 0 && <Badge variant="outline" className="border-amber-400 text-amber-700">thiếu</Badge>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      }
      detail={detail}
    />
  )
}

function FeatureDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const act = useGrowthActions()
  const { record: r, set, state, resolve, readOnly } = useRecordEditor('feature', id)
  const { ask, dialog } = useConfirm()
  if (!r) return null
  const issues = featureIssues(r)
  const pv: string[] = r.possibleValues ?? []
  return (
    <div className="space-y-4">
      {dialog}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-base font-semibold">
          {r.name} <code className="text-xs font-normal text-muted-foreground">{r.id}</code>
        </h2>
        <div className="flex items-center gap-2">
          <SaveIndicator state={state} onResolve={resolve} />
          <Button
            size="sm"
            variant="destructive"
            onClick={async () => {
              const reason = await ask<string>({ title: 'Xoá đặc điểm?', description: 'Chuyển vào thùng rác cùng các quan sát của nó.', input: { label: 'Lý do' }, danger: true, confirmText: 'Chuyển vào thùng rác' })
              if (reason === null) return
              await act.softDelete('feature', r.id, String(reason))
              onClose()
            }}
          >
            <Trash2 /> Xoá…
          </Button>
          <Button size="sm" variant="ghost" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </div>
      {r.isDemo && <DemoBanner />}
      {readOnly && <Callout tone="warn">Bản ghi chỉ đọc (phiên bản schema mới hơn).</Callout>}
      {issues.length > 0 && (
        <Callout tone="warn">
          {issues.map((i) => (
            <div key={i}>⚠ {i}</div>
          ))}
        </Callout>
      )}
      <Section>
        <div className="grid gap-3 sm:grid-cols-2">
          <Lbl label="Tên (featureId tự cấp)">
            <Input value={r.name} onChange={(e) => set({ name: e.target.value })} />
          </Lbl>
          <Lbl label="Nhóm">
            <SimpleSelect value={r.category} onChange={(v) => set({ category: v })} options={toOptions(FEATURE_CATEGORIES)} />
          </Lbl>
          <Lbl label="Mô tả" className="sm:col-span-2">
            <TextArea value={r.description ?? ''} onChange={(v) => set({ description: v })} />
          </Lbl>
          <Lbl label="Kiểu dữ liệu">
            <SimpleSelect value={r.dataType} onChange={(v) => set({ dataType: v })} options={toOptions(FEATURE_DATA_TYPES)} />
          </Lbl>
          {r.dataType === 'category' && (
            <>
              <Lbl label="Giá trị có thể (phẩy ngăn cách)">
                <Input
                  key={pv.join('|')}
                  defaultValue={pv.join(', ')}
                  onBlur={(e) => set({ possibleValues: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })}
                />
              </Lbl>
              <Lbl label="Giá trị được coi là “có đặc điểm”">
                <SimpleSelect value={r.positiveValue ?? ''} onChange={(v) => set({ positiveValue: v })} options={[{ value: '', label: '— chọn —' }, ...pv.map((v) => ({ value: v, label: v }))]} />
              </Lbl>
            </>
          )}
          {r.dataType === 'number' && (
            <Lbl label="Có đặc điểm khi giá trị">
              <div className="flex gap-2">
                <SimpleSelect className="w-24" value={r.numberOp ?? ''} onChange={(v) => set({ numberOp: v })} options={[{ value: '', label: '—' }, { value: '>=', label: '≥' }, { value: '<=', label: '≤' }]} />
                <NumInput value={r.numberThreshold} onChange={(v) => set({ numberThreshold: v })} />
              </div>
            </Lbl>
          )}
          <Lbl label="Quy tắc nhận diện" className="sm:col-span-2">
            <TextArea value={r.identificationRule ?? ''} onChange={(v) => set({ identificationRule: v })} />
            <p className="text-[11px] text-muted-foreground">Làm sao biết khách có đặc điểm này? Dựa vào câu hỏi/trường nào?</p>
          </Lbl>
          <Lbl label="Nguồn bằng chứng">
            <Input value={r.evidenceSource ?? ''} onChange={(e) => set({ evidenceSource: e.target.value })} />
          </Lbl>
          <label className="flex items-center gap-2 self-end pb-1 text-sm">
            <Switch checked={!!r.observableBeforePurchase} onCheckedChange={(v) => set({ observableBeforePurchase: v })} />
            Nhận diện được TRƯỚC khi bán
          </label>
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground">
          Tạo {dateTimeVi(r.createdAt)} · cập nhật {dateTimeVi(r.updatedAt)}
        </p>
      </Section>
      <EvidenceSection feature={r} />
    </div>
  )
}

/** "Bằng chứng gắn với quan sát": gắn bằng chứng của khách vào quan sát; thêm/sửa/xoá bằng chứng. */
function EvidenceSection({ feature }: { feature: GrowthRecord }) {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const { ask, dialog } = useConfirm()
  const [edit, setEdit] = useState('')
  const obs: Observation[] = (feature.observations ?? []).filter((o: Observation) => o.value !== null && o.value !== '')
  const attach = (o: Observation, evId: string) => {
    const cur = db.get('feature', feature.id)!
    return act.patch('feature', feature.id, withObservation(cur, o.customerId, o.value, [...new Set([...o.evidenceIds, evId])]), { summary: `Gắn bằng chứng ${evId} vào quan sát` })
  }
  const detach = (o: Observation, evId: string) => {
    const cur = db.get('feature', feature.id)!
    return act.patch('feature', feature.id, withObservation(cur, o.customerId, o.value, o.evidenceIds.filter((x) => x !== evId)))
  }
  return (
    <Section title="Bằng chứng gắn với quan sát" description="Mỗi quan sát có giá trị có thể gắn bằng chứng của đúng khách đó.">
      {dialog}
      {obs.length === 0 && <p className="text-sm text-muted-foreground">Chưa có quan sát — nhập ở tab “2. Ma trận khách hàng”.</p>}
      <div className="space-y-3">
        {obs.map((o) => {
          const evs = db.list('evidence').filter((e) => e.customerId === o.customerId)
          const free = evs.filter((e) => !o.evidenceIds.includes(e.id))
          return (
            <div key={o.id} className="space-y-1.5 rounded-md border p-2">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span>
                  {customerName(db, o.customerId)}: <b>{String(o.value)}</b>
                </span>
                <SimpleSelect
                  className="w-64"
                  value=""
                  placeholder={evs.length ? '+ gắn bằng chứng…' : '(khách chưa có bằng chứng)'}
                  onChange={(v) => v && void attach(o, v)}
                  options={free.map((e) => ({ value: e.id, label: `${e.id}: ${String(e.content).slice(0, 50)}` }))}
                />
                <Button size="xs" variant="outline" onClick={async () => {
                  const rec = await act.create('evidence', { customerId: o.customerId, sourceType: 'observation', sourceId: feature.id, sourceField: feature.name, category: 'pain', content: '' }, { summary: 'Tạo bằng chứng' })
                  await attach(o, rec.id)
                  setEdit(rec.id)
                }}>
                  <Plus /> Bằng chứng mới
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {o.evidenceIds.map((e) => {
                  const ev = db.get('evidence', e)
                  return (
                    <span key={e} className="inline-flex items-center gap-1">
                      <Badge variant="secondary" className="cursor-pointer" title={ev?.content} onClick={() => ev && setEdit(edit === e ? '' : e)}>
                        {e}
                      </Badge>
                      <button type="button" className="text-muted-foreground hover:text-destructive" onClick={() => void detach(o, e)} title="Gỡ khỏi quan sát">
                        <X className="size-3" />
                      </button>
                    </span>
                  )
                })}
              </div>
              {o.evidenceIds.includes(edit) && db.get('evidence', edit) && (
                <EvidenceEditor
                  id={edit}
                  onClose={() => setEdit('')}
                  onDelete={async () => {
                    if (!(await ask({ title: 'Xoá bằng chứng?', description: 'Chuyển vào thùng rác.', danger: true, confirmText: 'Xoá' }))) return
                    await act.softDelete('evidence', edit, '')
                    setEdit('')
                  }}
                />
              )}
            </div>
          )
        })}
      </div>
    </Section>
  )
}

export function EvidenceEditor({ id, onClose, onDelete }: { id: string; onClose: () => void; onDelete: () => void }) {
  const { record: e, set, state, resolve } = useRecordEditor('evidence', id)
  if (!e) return null
  return (
    <div className={cn('space-y-2 rounded-md bg-muted/40 p-3')}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium">
          {e.id} {e.isDemo && DEMO_LABEL}
        </span>
        <div className="flex items-center gap-2">
          <SaveIndicator state={state} onResolve={resolve} />
          <Button size="xs" variant="ghost" onClick={onDelete}>
            <Trash2 /> Xoá
          </Button>
          <Button size="xs" variant="ghost" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </div>
      <Lbl label="Nội dung">
        <TextArea value={e.content ?? ''} onChange={(v) => set({ content: v })} />
      </Lbl>
      <div className="grid gap-2 sm:grid-cols-3">
        <Lbl label="Loại">
          <SimpleSelect value={e.category} onChange={(v) => set({ category: v })} options={toOptions(EVIDENCE_CATEGORY)} />
        </Lbl>
        <Lbl label="Tác giả">
          <SimpleSelect value={e.author} onChange={(v) => set({ author: v })} options={toOptions(EVIDENCE_AUTHOR)} />
        </Lbl>
        <Lbl label="Xác minh">
          <SimpleSelect value={e.verification} onChange={(v) => set({ verification: v })} options={toOptions(EVIDENCE_VERIFY)} />
        </Lbl>
        <Lbl label="Người xác minh">
          <Input value={e.verifiedBy ?? ''} onChange={(x) => set({ verifiedBy: x.target.value })} />
        </Lbl>
        <Lbl label="Link">
          <Input value={e.link ?? ''} onChange={(x) => set({ link: x.target.value })} />
        </Lbl>
        <Lbl label="Thẻ (phẩy ngăn cách)">
          <Input key={(e.tags ?? []).join('|')} defaultValue={(e.tags ?? []).join(', ')} onBlur={(x) => set({ tags: x.target.value.split(',').map((t) => t.trim()).filter(Boolean) })} />
        </Lbl>
      </div>
    </div>
  )
}
