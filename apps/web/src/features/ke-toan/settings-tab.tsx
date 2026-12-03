import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { KT_CADENCES, KT_ROLES, KT_SETTINGS_DEFAULT, type KtCadence, type KtCategory, type KtRecurring, type KtRecurringInput, type KtRole, type KtSettings } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useGenbotBots } from '@/features/genbot/bots-api'
import { keToanI18n } from '@/i18n/ke-toan'
import { useLocale } from '@/lib/i18n'
import { useKtLabels } from './labels'
import { errMsg, useAddRecurring, useDeleteRecurring, useKtRecurring, useKtSettings, usePatchRecurring, useSaveSettings } from './ke-toan-api'
import { vndFull } from './format'
import { BlockSkeleton, EmptyState, Panel } from './parts'

const num = (s: string) => Number(s.replace(/\D/g, '')) || 0
const NONE = '-'

function Field({ id, label, children, hint }: { id: string; label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

function GeneralForm({ initial }: { initial: KtSettings }) {
  const t = keToanI18n.useT()
  const locale = useLocale()
  const labels = useKtLabels()
  const [s, setS] = useState<KtSettings>(initial)
  const save = useSaveSettings()
  const bots = useGenbotBots()
  const set = <K extends keyof KtSettings>(k: K, v: KtSettings[K]) => setS((p) => ({ ...p, [k]: v }))
  const linked = (bots.data ?? []).filter((b) => b.linked && b.linkedId)
  return (
    <>
      <Panel title={t('settings.businessTitle')} action={<Button size="sm" disabled={save.isPending} onClick={() => save.mutate(s)}>{t('settings.save')}</Button>}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field id="st-name" label={t('settings.companyName')}><Input id="st-name" value={s.entityName} onChange={(e) => set('entityName', e.target.value)} /></Field>
          <Field id="st-regime" label={t('settings.regime')}>
            <Select value={s.regime} onValueChange={(v) => set('regime', v as KtSettings['regime'])}>
              <SelectTrigger id="st-regime" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="tt133">{t('settings.regime.tt133')}</SelectItem>
                <SelectItem value="tt200">{t('settings.regime.tt200')}</SelectItem>
                <SelectItem value="ho-kinh-doanh">{t('settings.regime.hkd')}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field id="st-vat" label={t('settings.vatPeriod')}>
            <Select value={s.vatPeriod} onValueChange={(v) => set('vatPeriod', v as KtSettings['vatPeriod'])}>
              <SelectTrigger id="st-vat" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="thang">{t('settings.vat.monthly')}</SelectItem><SelectItem value="quy">{t('settings.vat.quarterly')}</SelectItem></SelectContent>
            </Select>
          </Field>
          <Field id="st-safe" label={t('settings.safeCash')} hint={s.safeCashVnd ? vndFull(s.safeCashVnd, locale) : t('settings.safeCashHint')}>
            <Input id="st-safe" inputMode="numeric" value={s.safeCashVnd ? String(s.safeCashVnd) : ''} placeholder="0" onChange={(e) => set('safeCashVnd', num(e.target.value))} />
          </Field>
          <Field id="st-open" label={t('settings.openingCash')} hint={t('settings.openingCashHint')}>
            <Input id="st-open" inputMode="numeric" value={s.openingCashVnd === null ? '' : String(s.openingCashVnd)} placeholder={t('settings.notEntered')} onChange={(e) => set('openingCashVnd', e.target.value.trim() === '' ? null : num(e.target.value))} />
          </Field>
          <Field id="st-date" label={t('settings.balanceDate')}><Input id="st-date" type="date" value={s.openingDate} onChange={(e) => set('openingDate', e.target.value)} /></Field>
        </div>
      </Panel>

      <Panel title={t('settings.botsTitle')} hint={t('settings.botsHint')} action={<Button size="sm" disabled={save.isPending} onClick={() => save.mutate(s)}>{t('settings.save')}</Button>}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {KT_ROLES.map((r: KtRole) => (
            <Field key={r} id={`bot-${r}`} label={labels.role[r]}>
              <Select value={s.bots[r] || NONE} onValueChange={(v) => set('bots', { ...s.bots, [r]: v === NONE ? '' : v })}>
                <SelectTrigger id={`bot-${r}`} className="w-full"><SelectValue placeholder={t('settings.notSelected')} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{t('settings.notSelected')}</SelectItem>
                  {linked.map((b) => <SelectItem key={b.linkedId} value={b.linkedId as string}>{b.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          ))}
        </div>
        {bots.isError ? <p className="text-xs text-destructive">{t('settings.botsLoadError', { msg: errMsg(bots.error) })}</p> : null}
        {bots.data && !linked.length ? <p className="text-xs text-muted-foreground">{t('settings.noLinkedBots')}</p> : null}
      </Panel>
    </>
  )
}

const NEW: KtRecurringInput = { label: '', direction: 'chi', category: 'chi-khac', amountVnd: 0, cadence: 'thang', day: 1, startDate: '', endDate: '', active: true }

function RecurringTable() {
  const t = keToanI18n.useT()
  const locale = useLocale()
  const labels = useKtLabels()
  const list = useKtRecurring()
  const add = useAddRecurring()
  const patch = usePatchRecurring()
  const del = useDeleteRecurring()
  const [draft, setDraft] = useState<KtRecurringInput>(NEW)
  const up = (r: KtRecurring, p: Partial<KtRecurringInput>) => patch.mutate({ id: r.id, patch: p })
  const dayHint = (c: KtCadence) => (c === 'tuan' ? t('settings.dayHintWeekly') : t('settings.dayHintMonthly'))
  return (
    <Panel title={t('settings.recurringTitle')} hint={t('settings.recurringHint')}>
      {list.isLoading ? <BlockSkeleton className="h-32" /> : !list.data?.length ? <EmptyState title={t('settings.recurringEmptyTitle')} body={t('settings.recurringEmptyBody')} /> : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>{t('settings.col.item')}</TableHead><TableHead>{t('settings.col.type')}</TableHead><TableHead>{t('settings.col.category')}</TableHead><TableHead className="text-right">{t('settings.col.amount')}</TableHead><TableHead>{t('settings.col.cadence')}</TableHead><TableHead>{t('settings.col.date')}</TableHead><TableHead>{t('settings.col.active')}</TableHead><TableHead><span className="sr-only">{t('settings.col.delete')}</span></TableHead></TableRow></TableHeader>
            <TableBody>
              {list.data.map((r) => (
                <TableRow key={r.id} className={r.active ? '' : 'opacity-60'}>
                  <TableCell className="font-medium">{r.label}</TableCell>
                  <TableCell>{r.direction === 'thu' ? t('ledger.field.income') : t('ledger.field.expense')}</TableCell>
                  <TableCell className="text-xs">{labels.category[r.category]}</TableCell>
                  <TableCell className="text-right tabular-nums">{vndFull(r.amountVnd, locale)}</TableCell>
                  <TableCell className="text-xs">{labels.cadence[r.cadence]}</TableCell>
                  <TableCell className="tabular-nums">{r.day}</TableCell>
                  <TableCell><Switch checked={r.active} onCheckedChange={(v) => up(r, { active: v })} aria-label={t('settings.toggleAria', { label: r.label })} /></TableCell>
                  <TableCell><Button size="icon" variant="ghost" className="size-8 text-muted-foreground hover:text-destructive" aria-label={t('settings.deleteAria', { label: r.label })} onClick={() => confirm(t('settings.deleteConfirm', { label: r.label })) && del.mutate(r.id)}><Trash2 className="size-4" /></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <div className="grid items-end gap-2 rounded-lg border bg-muted/20 p-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field id="rc-label" label={t('settings.col.item')}><Input id="rc-label" value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} placeholder={t('settings.itemPlaceholder')} /></Field>
        <Field id="rc-dir" label={t('settings.col.type')}>
          <Select value={draft.direction} onValueChange={(v) => setDraft({ ...draft, direction: v as 'thu' | 'chi', category: v === 'thu' ? 'doanh-thu' : 'chi-khac' })}>
            <SelectTrigger id="rc-dir" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="chi">{t('ledger.field.expense')}</SelectItem><SelectItem value="thu">{t('ledger.field.income')}</SelectItem></SelectContent>
          </Select>
        </Field>
        <Field id="rc-cat" label={t('settings.col.category')}>
          <Select value={draft.category} onValueChange={(v) => setDraft({ ...draft, category: v as KtCategory })}>
            <SelectTrigger id="rc-cat" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{labels.categories.filter((c) => c.direction === draft.direction || c.direction === 'both').map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field id="rc-amt" label={t('ledger.field.amount')}><Input id="rc-amt" inputMode="numeric" value={draft.amountVnd ? String(draft.amountVnd) : ''} onChange={(e) => setDraft({ ...draft, amountVnd: num(e.target.value) })} /></Field>
        <Field id="rc-cad" label={t('settings.col.cadence')}>
          <Select value={draft.cadence} onValueChange={(v) => setDraft({ ...draft, cadence: v as KtCadence })}>
            <SelectTrigger id="rc-cad" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{KT_CADENCES.map((c) => <SelectItem key={c} value={c}>{labels.cadence[c]}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field id="rc-day" label={dayHint(draft.cadence)}><Input id="rc-day" type="number" min={1} max={31} value={draft.day} onChange={(e) => setDraft({ ...draft, day: Math.min(31, Math.max(1, Number(e.target.value) || 1)) })} /></Field>
        <div className="flex items-center gap-2 pb-2"><Switch id="rc-act" checked={draft.active} onCheckedChange={(v) => setDraft({ ...draft, active: v })} /><Label htmlFor="rc-act">{t('settings.col.active')}</Label></div>
        <Button disabled={!draft.label.trim() || draft.amountVnd <= 0 || add.isPending} onClick={() => add.mutate(draft, { onSuccess: () => setDraft(NEW) })}><Plus className="size-4" /> {t('ledger.addEntry')}</Button>
      </div>
    </Panel>
  )
}

export function SettingsTab() {
  const t = keToanI18n.useT()
  const st = useKtSettings()
  return (
    <div className="grid w-full gap-4">
      {st.isLoading ? <BlockSkeleton className="h-64" /> : st.isError ? <EmptyState title={t('settings.loadError')} body={errMsg(st.error)} /> : <GeneralForm key={JSON.stringify(st.data)} initial={st.data ?? KT_SETTINGS_DEFAULT} />}
      <RecurringTable />
    </div>
  )
}
