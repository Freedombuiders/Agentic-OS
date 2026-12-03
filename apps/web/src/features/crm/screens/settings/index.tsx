// Tab "Cài đặt": tên người dùng, giai đoạn pipeline, nguồn, nhãn, người phụ trách, trường riêng.
import { useState } from 'react'
import type { CrmCustomField, CrmSettings, CrmStage } from '@aios/shared'
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { crmApi, useCrmMutation, useCrmSettings, useDeals } from '../../crm-api'
import { Callout, Section } from '../../ui/common'
import { norm } from '../../lib/format'

const slug = (s: string) => norm(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

function ListEditor({ items, onChange, placeholder }: { items: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [v, setV] = useState('')
  const add = () => {
    const t = v.trim()
    if (t && !items.includes(t)) onChange([...items, t])
    setV('')
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {items.length === 0 && <span className="text-xs text-muted-foreground">Chưa có.</span>}
        {items.map((it) => (
          <Badge key={it} variant="secondary" className="gap-1">
            {it}
            <button type="button" aria-label={`Xoá ${it}`} onClick={() => onChange(items.filter((x) => x !== it))}><X className="size-3" /></button>
          </Badge>
        ))}
      </div>
      <div className="flex gap-2">
        <Input className="h-8 max-w-xs" value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} />
        <Button size="sm" variant="outline" onClick={add}><Plus className="size-4" /> Thêm</Button>
      </div>
    </div>
  )
}

function Editor({ initial }: { initial: CrmSettings }) {
  const [s, setS] = useState<CrmSettings>(initial)
  const deals = useDeals({ status: 'all' })
  const save = useCrmMutation(crmApi.saveSettings, { success: 'Đã lưu cài đặt.' })
  const patch = (p: Partial<CrmSettings>) => setS((x) => ({ ...x, ...p }))
  const usedStages = new Set((deals.data?.items ?? []).map((d) => d.stage))

  const setStage = (i: number, p: Partial<CrmStage>) => patch({ stages: s.stages.map((st, j) => (j === i ? { ...st, ...p } : st)) })
  const move = (i: number, d: number) => {
    const a = [...s.stages]
    const j = i + d
    if (j < 0 || j >= a.length) return
    ;[a[i], a[j]] = [a[j]!, a[i]!]
    patch({ stages: a })
  }
  const removeStage = (i: number) => {
    const st = s.stages[i]!
    if (usedStages.has(st.id)) return void toast.error(`Giai đoạn “${st.label}” đang có cơ hội, không xoá được.`)
    patch({ stages: s.stages.filter((_, j) => j !== i) })
  }
  const addStage = () => {
    let id = 'giai-doan'
    for (let n = 1; s.stages.some((x) => x.id === id) || id === 'giai-doan'; n++) id = `giai-doan-${n}`
    const at = Math.max(0, s.stages.findIndex((x) => x.kind !== 'open'))
    const a = [...s.stages]
    a.splice(at === 0 && s.stages[0]?.kind === 'open' ? a.length : at, 0, { id, label: 'Giai đoạn mới', kind: 'open', probability: 50 })
    patch({ stages: a })
  }

  const setField = (i: number, p: Partial<CrmCustomField>) => patch({ customFields: s.customFields.map((f, j) => (j === i ? { ...f, ...p } : f)) })
  const addField = () => patch({ customFields: [...s.customFields, { key: '', label: '', type: 'text', entity: 'contact' }] })

  const problems: string[] = []
  if (!s.stages.some((x) => x.kind === 'won')) problems.push('Cần ít nhất một giai đoạn kiểu “Thắng”.')
  if (!s.stages.some((x) => x.kind === 'lost')) problems.push('Cần ít nhất một giai đoạn kiểu “Thua”.')
  if (s.stages.some((x) => !x.label.trim())) problems.push('Giai đoạn không được để trống tên.')
  if (s.customFields.some((f) => !f.label.trim())) problems.push('Trường riêng cần có tên.')

  const doSave = () => {
    const stages = s.stages.map((x) => ({ ...x, label: x.label.trim(), probability: Math.min(100, Math.max(0, Math.round(x.probability) || 0)) }))
    const taken = new Set<string>()
    const customFields = s.customFields.map((f) => {
      let key = f.key || slug(f.label).replace(/-/g, '_') || 'truong'
      const base = key
      for (let n = 2; taken.has(key); n++) key = `${base}_${n}`
      taken.add(key)
      return { ...f, key, label: f.label.trim(), options: f.type === 'select' ? (f.options ?? []).filter(Boolean) : undefined }
    })
    save.mutate([{ ...s, stages, customFields, userName: s.userName.trim() }])
  }

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-6">
      <Section title="Người dùng" description="Tên này được ghi vào hoạt động bạn tạo.">
        <Input className="max-w-xs" value={s.userName} placeholder="Tên của bạn" onChange={(e) => patch({ userName: e.target.value })} />
      </Section>

      <Section title="Giai đoạn pipeline" description="Thứ tự từ trái sang phải trong Kanban. Cần ít nhất một giai đoạn Thắng và một giai đoạn Thua.">
        <div className="space-y-1.5">
          {s.stages.map((st, i) => (
            <div key={st.id} className="flex flex-wrap items-center gap-2">
              <Input className="h-8 w-44" value={st.label} onChange={(e) => setStage(i, { label: e.target.value })} />
              <Select value={st.kind} onValueChange={(v) => setStage(i, { kind: v as CrmStage['kind'], probability: v === 'won' ? 100 : v === 'lost' ? 0 : st.probability })}>
                <SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="open">Đang theo</SelectItem>
                  <SelectItem value="won">Thắng</SelectItem>
                  <SelectItem value="lost">Thua</SelectItem>
                </SelectContent>
              </Select>
              <div className="flex items-center gap-1 text-xs">
                <Input type="number" min={0} max={100} className="h-8 w-16" value={st.probability} disabled={st.kind !== 'open'} onChange={(e) => setStage(i, { probability: Number(e.target.value) })} />%
              </div>
              <Button size="icon" variant="ghost" className="size-7" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Lên"><ArrowUp className="size-3.5" /></Button>
              <Button size="icon" variant="ghost" className="size-7" disabled={i === s.stages.length - 1} onClick={() => move(i, 1)} aria-label="Xuống"><ArrowDown className="size-3.5" /></Button>
              <Button size="icon" variant="ghost" className="size-7" onClick={() => removeStage(i)} aria-label="Xoá"><Trash2 className="size-3.5" /></Button>
              {usedStages.has(st.id) && <span className="text-[11px] text-muted-foreground">đang có cơ hội</span>}
            </div>
          ))}
          <Button size="sm" variant="outline" onClick={addStage}><Plus className="size-4" /> Thêm giai đoạn</Button>
        </div>
      </Section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Section title="Nguồn khách"><ListEditor items={s.sources} onChange={(v) => patch({ sources: v })} placeholder="Facebook…" /></Section>
        <Section title="Nhãn"><ListEditor items={s.tags} onChange={(v) => patch({ tags: v })} placeholder="VIP…" /></Section>
        <Section title="Người phụ trách"><ListEditor items={s.owners} onChange={(v) => patch({ owners: v })} placeholder="Tên người…" /></Section>
      </div>

      <Section title="Trường riêng" description="Thêm thông tin riêng cho khách hoặc công ty. Mã trường tự sinh từ tên.">
        <div className="space-y-2">
          {s.customFields.map((f, i) => (
            <div key={i} className="flex flex-wrap items-start gap-2">
              <Input className="h-8 w-44" placeholder="Tên trường" value={f.label} onChange={(e) => setField(i, { label: e.target.value })} />
              <Select value={f.type} onValueChange={(v) => setField(i, { type: v as CrmCustomField['type'] })}>
                <SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">Văn bản</SelectItem>
                  <SelectItem value="number">Số</SelectItem>
                  <SelectItem value="date">Ngày</SelectItem>
                  <SelectItem value="select">Chọn một</SelectItem>
                </SelectContent>
              </Select>
              <Select value={f.entity} onValueChange={(v) => setField(i, { entity: v as CrmCustomField['entity'] })}>
                <SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="contact">Khách</SelectItem>
                  <SelectItem value="company">Công ty</SelectItem>
                </SelectContent>
              </Select>
              {f.type === 'select' && (
                <Input className="h-8 w-56" placeholder="Lựa chọn, cách nhau bằng dấu phẩy" value={(f.options ?? []).join(', ')} onChange={(e) => setField(i, { options: e.target.value.split(',').map((x) => x.trim()) })} />
              )}
              {f.key && <span className="self-center text-[11px] text-muted-foreground">mã: {f.key}</span>}
              <Button size="icon" variant="ghost" className="size-7" onClick={() => patch({ customFields: s.customFields.filter((_, j) => j !== i) })} aria-label="Xoá trường"><Trash2 className="size-3.5" /></Button>
            </div>
          ))}
          <Button size="sm" variant="outline" onClick={addField}><Plus className="size-4" /> Thêm trường</Button>
        </div>
      </Section>

      {problems.map((p) => <Callout key={p} tone="warn">{p}</Callout>)}
      <Button disabled={save.isPending || problems.length > 0} onClick={doSave}>Lưu cài đặt</Button>
    </div>
  )
}

export function SettingsScreen() {
  const { settings, isSuccess } = useCrmSettings()
  if (!isSuccess) return <p className="text-sm text-muted-foreground">Đang tải…</p>
  return <Editor initial={settings} />
}
