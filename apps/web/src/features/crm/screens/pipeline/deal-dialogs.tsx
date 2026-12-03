// Dialog "+ Cơ hội" và "Mark as won".
import { useState } from 'react'
import type { CrmDeal, CrmDealInput, CrmStage } from '@aios/shared'
import { useLocale } from '@/lib/i18n'
import { crmI18n } from '@/i18n/crm'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { crmApi, useCrmMutation, useCrmSettings } from '../../crm-api'
import { today } from '../../lib/format'
import { CompanyPick, ContactPick, MoneyField, OwnerInput, ProductInput } from './pickers'
import { sourceLabel, stageLabel } from '../../lib/labels'

export const F = ({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) => (
  <div className={`space-y-1 ${className ?? ''}`}>
    <Label className="text-xs">{label}</Label>
    {children}
  </div>
)

export function StageSelect({ value, stages, onChange, className }: { value: string; stages: CrmStage[]; onChange: (id: string) => void; className?: string }) {
  const locale = useLocale()
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={className ?? 'w-full'}><SelectValue /></SelectTrigger>
      <SelectContent>{stages.map((s) => <SelectItem key={s.id} value={s.id}>{stageLabel(s.label, locale)}</SelectItem>)}</SelectContent>
    </Select>
  )
}

export function NewDealDialog({ open, onOpenChange, defaultStage, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; defaultStage?: string; onCreated?: (d: CrmDeal) => void }) {
  const t = crmI18n.useT()
  const locale = useLocale()
  const { settings } = useCrmSettings()
  const firstOpen = settings.stages.find((s) => s.kind === 'open')?.id ?? settings.stages[0]?.id ?? ''
  const [f, setF] = useState<CrmDealInput>({ title: '', stage: defaultStage || firstOpen, valueVnd: null, expectedClose: '', product: '', source: '', owner: settings.userName })
  const [contactName, setContactName] = useState('')
  const [companyName, setCompanyName] = useState('')
  const create = useCrmMutation(crmApi.createDeal, { success: t('pipeline.dealAdded') })
  const set = (p: CrmDealInput) => setF((x) => ({ ...x, ...p }))
  const submit = () => {
    if (!f.title?.trim()) return
    create.mutate([{ ...f, title: f.title.trim() }], {
      onSuccess: (d) => {
        onCreated?.(d)
        onOpenChange(false)
      },
    })
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>{t('pipeline.newDeal')}</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <F label={t('field.titleRequired')} className="sm:col-span-2"><Input autoFocus value={f.title ?? ''} onChange={(e) => set({ title: e.target.value })} placeholder={t('pipeline.titlePlaceholder')} /></F>
          <F label={t('field.contact')}><ContactPick id={f.contactId ?? null} name={contactName} onChange={(id, n) => { set({ contactId: id }); setContactName(n) }} /></F>
          <F label={t('field.company')}><CompanyPick id={f.companyId ?? null} name={companyName} onChange={(id, n) => { set({ companyId: id }); setCompanyName(n) }} /></F>
          <F label={t('field.value')}><MoneyField value={f.valueVnd ?? null} onChange={(v) => set({ valueVnd: v })} /></F>
          <F label={t('field.expectedClose')}><Input type="date" value={f.expectedClose ?? ''} onChange={(e) => set({ expectedClose: e.target.value })} /></F>
          <F label={t('field.product')}><ProductInput value={f.product ?? ''} onChange={(v) => set({ product: v })} /></F>
          <F label={t('field.sourceShort')}>
            <Input value={f.source ?? ''} list="crm-source-list" onChange={(e) => set({ source: e.target.value })} />
            <datalist id="crm-source-list">{settings.sources.map((s) => <option key={s} value={sourceLabel(s, locale)} />)}</datalist>
          </F>
          <F label={t('field.owner')}><OwnerInput value={f.owner ?? ''} onChange={(v) => set({ owner: v })} /></F>
          <F label={t('field.stage')}><StageSelect value={f.stage ?? firstOpen} stages={settings.stages} onChange={(v) => set({ stage: v })} /></F>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
          <Button disabled={!f.title?.trim() || create.isPending} onClick={submit}>{t('pipeline.addDeal')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export interface WonResult { closedAt: string; valueVnd: number | null; createContract: boolean }

export function WonDialog({ deal, onCancel, onConfirm }: { deal: CrmDeal | null; onCancel: () => void; onConfirm: (r: WonResult) => void }) {
  return (
    <Dialog open={!!deal} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="sm:max-w-md">
        {deal && <WonBody key={deal.id} deal={deal} onCancel={onCancel} onConfirm={onConfirm} />}
      </DialogContent>
    </Dialog>
  )
}
function WonBody({ deal, onCancel, onConfirm }: { deal: CrmDeal; onCancel: () => void; onConfirm: (r: WonResult) => void }) {
  const t = crmI18n.useT()
  const [day, setDay] = useState(today())
  const [value, setValue] = useState<number | null>(deal.valueVnd)
  const [mk, setMk] = useState(true)
  return (
    <>
      <DialogHeader><DialogTitle>{t('pipeline.wonTitle', { title: deal.title })}</DialogTitle></DialogHeader>
      <div className="grid gap-3">
        <F label={t('pipeline.closeDate')}><Input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></F>
        <F label={t('pipeline.closedValue')}><MoneyField value={value} onChange={setValue} /></F>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={mk} onCheckedChange={(v) => setMk(v === true)} /> {t('pipeline.createContractNow')}
        </label>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button disabled={!day} onClick={() => onConfirm({ closedAt: day, valueVnd: value, createContract: mk })}>{t('pipeline.markAsWon')}</Button>
      </DialogFooter>
    </>
  )
}
