// Tab "Cài đặt": tên người dùng, giai đoạn pipeline, nguồn, nhãn, người phụ trách, trường riêng.
import { useState } from 'react'
import type { CrmCustomField, CrmSettings, CrmStage } from '@aios/shared'
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { useLocale } from '@/lib/i18n'
import { crmI18n } from '@/i18n/crm'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { crmApi, useCrmMutation, useCrmSettings, useDeals } from '../../crm-api'
import { Callout, Section } from '../../ui/common'
import { norm } from '../../lib/format'
import { sourceLabel, stageLabel } from '../../lib/labels'

const slug = (s: string) => norm(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

function ListEditor({ items, onChange, placeholder, formatItem }: { items: string[]; onChange: (v: string[]) => void; placeholder: string; formatItem?: (item: string) => string }) {
  const t = crmI18n.useT()
  const [v, setV] = useState('')
  const add = () => {
    const val = v.trim()
    if (val && !items.includes(val)) onChange([...items, val])
    setV('')
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {items.length === 0 && <span className="text-xs text-muted-foreground">{t('settings.noneYet')}</span>}
        {items.map((it) => {
          const display = formatItem ? formatItem(it) : it
          return (
            <Badge key={it} variant="secondary" className="gap-1">
              {display}
              <button type="button" aria-label={t('settings.removeItemAria', { item: display })} onClick={() => onChange(items.filter((x) => x !== it))}><X className="size-3" /></button>
            </Badge>
          )
        })}
      </div>
      <div className="flex gap-2">
        <Input className="h-8 max-w-xs" value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} />
        <Button size="sm" variant="outline" onClick={add}><Plus className="size-4" /> {t('common.add')}</Button>
      </div>
    </div>
  )
}

function Editor({ initial }: { initial: CrmSettings }) {
  const t = crmI18n.useT()
  const locale = useLocale()
  const [s, setS] = useState<CrmSettings>(initial)
  const deals = useDeals({ status: 'all' })
  const save = useCrmMutation(crmApi.saveSettings, { success: t('settings.saved') })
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
    if (usedStages.has(st.id)) return void toast.error(t('settings.stageInUse', { label: stageLabel(st.label, locale) }))
    patch({ stages: s.stages.filter((_, j) => j !== i) })
  }
  const addStage = () => {
    let id = 'giai-doan'
    for (let n = 1; s.stages.some((x) => x.id === id) || id === 'giai-doan'; n++) id = `giai-doan-${n}`
    const at = Math.max(0, s.stages.findIndex((x) => x.kind !== 'open'))
    const a = [...s.stages]
    a.splice(at === 0 && s.stages[0]?.kind === 'open' ? a.length : at, 0, { id, label: t('settings.newStageDefault'), kind: 'open', probability: 50 })
    patch({ stages: a })
  }

  const setField = (i: number, p: Partial<CrmCustomField>) => patch({ customFields: s.customFields.map((f, j) => (j === i ? { ...f, ...p } : f)) })
  const addField = () => patch({ customFields: [...s.customFields, { key: '', label: '', type: 'text', entity: 'contact' }] })

  const problems: string[] = []
  if (!s.stages.some((x) => x.kind === 'won')) problems.push(t('settings.errNeedWon'))
  if (!s.stages.some((x) => x.kind === 'lost')) problems.push(t('settings.errNeedLost'))
  if (s.stages.some((x) => !x.label.trim())) problems.push(t('settings.errStageName'))
  if (s.customFields.some((f) => !f.label.trim())) problems.push(t('settings.errFieldName'))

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
      <Section title={t('settings.userTitle')} description={t('settings.userDesc')}>
        <Input className="max-w-xs" value={s.userName} placeholder={t('settings.userPlaceholder')} onChange={(e) => patch({ userName: e.target.value })} />
      </Section>

      <Section title={t('settings.stagesTitle')} description={t('settings.stagesDesc')}>
        <div className="space-y-1.5">
          {s.stages.map((st, i) => (
            <div key={st.id} className="flex flex-wrap items-center gap-2">
              <Input className="h-8 w-44" value={st.label} onChange={(e) => setStage(i, { label: e.target.value })} />
              <Select value={st.kind} onValueChange={(v) => setStage(i, { kind: v as CrmStage['kind'], probability: v === 'won' ? 100 : v === 'lost' ? 0 : st.probability })}>
                <SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="open">{t('pipeline.status.open')}</SelectItem>
                  <SelectItem value="won">{t('pipeline.status.won')}</SelectItem>
                  <SelectItem value="lost">{t('pipeline.status.lost')}</SelectItem>
                </SelectContent>
              </Select>
              <div className="flex items-center gap-1 text-xs">
                <Input type="number" min={0} max={100} className="h-8 w-16" value={st.probability} disabled={st.kind !== 'open'} onChange={(e) => setStage(i, { probability: Number(e.target.value) })} />%
              </div>
              <Button size="icon" variant="ghost" className="size-7" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('settings.moveUpAria')}><ArrowUp className="size-3.5" /></Button>
              <Button size="icon" variant="ghost" className="size-7" disabled={i === s.stages.length - 1} onClick={() => move(i, 1)} aria-label={t('settings.moveDownAria')}><ArrowDown className="size-3.5" /></Button>
              <Button size="icon" variant="ghost" className="size-7" onClick={() => removeStage(i)} aria-label={t('common.delete')}><Trash2 className="size-3.5" /></Button>
              {usedStages.has(st.id) && <span className="text-[11px] text-muted-foreground">{t('settings.hasDeals')}</span>}
            </div>
          ))}
          <Button size="sm" variant="outline" onClick={addStage}><Plus className="size-4" /> {t('settings.addStage')}</Button>
        </div>
      </Section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Section title={t('settings.sourcesTitle')}><ListEditor items={s.sources} onChange={(v) => patch({ sources: v })} placeholder={t('settings.sourcesPlaceholder')} formatItem={(item) => sourceLabel(item, locale)} /></Section>
        <Section title={t('settings.tagsTitle')}><ListEditor items={s.tags} onChange={(v) => patch({ tags: v })} placeholder={t('settings.tagsPlaceholder')} /></Section>
        <Section title={t('settings.ownersTitle')}><ListEditor items={s.owners} onChange={(v) => patch({ owners: v })} placeholder={t('settings.ownersPlaceholder')} /></Section>
      </div>

      <Section title={t('settings.customFieldsTitle')} description={t('settings.customFieldsDesc')}>
        <div className="space-y-2">
          {s.customFields.map((f, i) => (
            <div key={i} className="flex flex-wrap items-start gap-2">
              <Input className="h-8 w-44" placeholder={t('settings.fieldNamePlaceholder')} value={f.label} onChange={(e) => setField(i, { label: e.target.value })} />
              <Select value={f.type} onValueChange={(v) => setField(i, { type: v as CrmCustomField['type'] })}>
                <SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">{t('settings.type.text')}</SelectItem>
                  <SelectItem value="number">{t('settings.type.number')}</SelectItem>
                  <SelectItem value="date">{t('settings.type.date')}</SelectItem>
                  <SelectItem value="select">{t('settings.type.select')}</SelectItem>
                </SelectContent>
              </Select>
              <Select value={f.entity} onValueChange={(v) => setField(i, { entity: v as CrmCustomField['entity'] })}>
                <SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="contact">{t('field.contact')}</SelectItem>
                  <SelectItem value="company">{t('field.company')}</SelectItem>
                </SelectContent>
              </Select>
              {f.type === 'select' && (
                <Input className="h-8 w-56" placeholder={t('settings.optionsPlaceholder')} value={(f.options ?? []).join(', ')} onChange={(e) => setField(i, { options: e.target.value.split(',').map((x) => x.trim()) })} />
              )}
              {f.key && <span className="self-center text-[11px] text-muted-foreground">{t('settings.keyPrefix', { key: f.key })}</span>}
              <Button size="icon" variant="ghost" className="size-7" onClick={() => patch({ customFields: s.customFields.filter((_, j) => j !== i) })} aria-label={t('settings.deleteFieldAria')}><Trash2 className="size-3.5" /></Button>
            </div>
          ))}
          <Button size="sm" variant="outline" onClick={addField}><Plus className="size-4" /> {t('settings.addField')}</Button>
        </div>
      </Section>

      {problems.map((p) => <Callout key={p} tone="warn">{p}</Callout>)}
      <Button disabled={save.isPending || problems.length > 0} onClick={doSave}>{t('settings.saveBtn')}</Button>
    </div>
  )
}

export function SettingsScreen() {
  const t = crmI18n.useT()
  const { settings, isSuccess } = useCrmSettings()
  if (!isSuccess) return <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
  return <Editor initial={settings} />
}
