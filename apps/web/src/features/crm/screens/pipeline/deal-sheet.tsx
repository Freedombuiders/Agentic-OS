// Sheet chi tiết cơ hội: sửa trường, đổi giai đoạn, việc cần làm, dòng thời gian, xoá mềm.
import { useState } from 'react'
import { Link } from 'react-router'
import { Check, Trash2 } from 'lucide-react'
import { type CrmActivityType, type CrmDeal, type CrmDealInput } from '@aios/shared'
import { useLocale } from '@/lib/i18n'
import { crmI18n } from '@/i18n/crm'
import { activityLabel, sourceLabel } from '../../lib/labels'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { crmApi, useActivities, useCrmMutation, useCrmSettings, useTasks } from '../../crm-api'
import { crmHref } from '../../routes'
import { dateTimeVi, dateVi, nowIso, today } from '../../lib/format'
import { Empty, useConfirm } from '../../ui/common'
import { CompanyPick, ContactPick, MoneyField, OwnerInput, ProductInput } from './pickers'
import { F, StageSelect } from './deal-dialogs'

export function DealSheet({ deal, onClose, onStageChange }: { deal: CrmDeal | null; onClose: () => void; onStageChange: (d: CrmDeal, stage: string) => void }) {
  return (
    <Sheet open={!!deal} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {deal && <DealBody key={deal.id} deal={deal} onClose={onClose} onStageChange={onStageChange} />}
      </SheetContent>
    </Sheet>
  )
}

function DealBody({ deal, onClose, onStageChange }: { deal: CrmDeal; onClose: () => void; onStageChange: (d: CrmDeal, stage: string) => void }) {
  const t = crmI18n.useT()
  const locale = useLocale()
  const { settings } = useCrmSettings()
  const [f, setF] = useState<CrmDealInput>({})
  const [contactName, setContactName] = useState(deal.contactName ?? '')
  const [companyName, setCompanyName] = useState(deal.companyName ?? '')
  const dirty = Object.keys(f).length > 0
  const set = (p: CrmDealInput) => setF((x) => ({ ...x, ...p }))
  const v = { ...deal, ...f }
  const save = useCrmMutation(crmApi.updateDeal, { success: t('common.saved') })
  const del = useCrmMutation(crmApi.deleteDeal, { success: t('pipeline.dealDeleted') })
  const { ask, dialog } = useConfirm()

  return (
    <>
      <SheetHeader>
        <SheetTitle className="pr-6">{deal.title}</SheetTitle>
        <SheetDescription className="flex flex-wrap items-center gap-2 text-xs">
          <span>{t('pipeline.createdOn', { date: dateVi(deal.createdAt, locale) })}</span>
          {deal.contactId && <Link className="text-primary underline" to={crmHref('khach-hang', { id: deal.contactId })}>{t('pipeline.openContact', { name: deal.contactName ?? '' })}</Link>}
        </SheetDescription>
      </SheetHeader>
      <div className="grid gap-3 px-4 pb-6 sm:grid-cols-2">
        <F label={t('field.stage')} className="sm:col-span-2"><StageSelect value={deal.stage} stages={settings.stages} onChange={(s) => onStageChange(deal, s)} /></F>
        <F label={t('field.title')} className="sm:col-span-2"><Input value={v.title} onChange={(e) => set({ title: e.target.value })} /></F>
        <F label={t('field.contact')}><ContactPick id={v.contactId} name={contactName} onChange={(id, n) => { set({ contactId: id }); setContactName(n) }} /></F>
        <F label={t('field.company')}><CompanyPick id={v.companyId} name={companyName} onChange={(id, n) => { set({ companyId: id }); setCompanyName(n) }} /></F>
        <F label={t('field.value')}><MoneyField value={v.valueVnd} onChange={(x) => set({ valueVnd: x })} /></F>
        <F label={t('field.expectedClose')}><Input type="date" value={v.expectedClose} onChange={(e) => set({ expectedClose: e.target.value })} /></F>
        <F label={t('field.product')}><ProductInput value={v.product} onChange={(x) => set({ product: x })} /></F>
        <F label={t('field.sourceShort')}>
          <Input value={v.source} list="crm-source-list2" onChange={(e) => set({ source: e.target.value })} />
          <datalist id="crm-source-list2">{settings.sources.map((s) => <option key={s} value={sourceLabel(s, locale)} />)}</datalist>
        </F>
        <F label={t('field.owner')}><OwnerInput value={v.owner} onChange={(x) => set({ owner: x })} /></F>
        {settings.stages.find((s) => s.id === deal.stage)?.kind === 'lost' && (
          <F label={t('pipeline.lostReason')}><Input value={v.lostReason} onChange={(e) => set({ lostReason: e.target.value })} /></F>
        )}
        <F label={t('field.notes')} className="sm:col-span-2"><Textarea rows={3} value={v.notes} onChange={(e) => set({ notes: e.target.value })} /></F>
        <div className="flex justify-between sm:col-span-2">
          <Button
            variant="ghost"
            className="text-destructive"
            onClick={async () => {
              if (await ask({ title: t('pipeline.deleteTitle'), description: t('pipeline.deleteDesc', { title: deal.title }), confirmText: t('common.delete'), danger: true })) del.mutate([deal.id], { onSuccess: onClose })
            }}
          >
            <Trash2 className="size-4" /> {t('common.delete')}
          </Button>
          <Button disabled={!dirty || !v.title.trim() || save.isPending} onClick={() => save.mutate([deal.id, f], { onSuccess: () => setF({}) })}>{t('common.saveChanges')}</Button>
        </div>
        <div className="space-y-4 border-t pt-3 sm:col-span-2">
          <DealTasks deal={deal} />
          <DealTimeline deal={deal} />
        </div>
      </div>
      {dialog}
    </>
  )
}

function DealTasks({ deal }: { deal: CrmDeal }) {
  const tr = crmI18n.useT()
  const locale = useLocale()
  const { settings } = useCrmSettings()
  const q = useTasks({ dealId: deal.id, scope: 'all' })
  const [title, setTitle] = useState('')
  const [due, setDue] = useState(today())
  const add = useCrmMutation(crmApi.createTask)
  const upd = useCrmMutation(crmApi.updateTask)
  const tasks = q.data ?? []
  return (
    <div className="space-y-2">
      <h4 className="text-sm font-medium">{tr('common.todos')}</h4>
      <form
        className="flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault()
          if (!title.trim()) return
          add.mutate([{ title: title.trim(), dueAt: due, dealId: deal.id, contactId: deal.contactId, companyId: deal.companyId, owner: deal.owner || settings.userName }], { onSuccess: () => setTitle('') })
        }}
      >
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr('tasks.shortPlaceholder')} />
        <Input type="date" className="w-36 shrink-0" value={due} onChange={(e) => setDue(e.target.value)} />
        <Button type="submit" size="sm" disabled={!title.trim()}>{tr('common.add')}</Button>
      </form>
      {tasks.length === 0 && <p className="text-xs text-muted-foreground">{tr('tasks.empty')}</p>}
      {tasks.map((task) => {
        const late = !task.doneAt && task.dueAt && task.dueAt.slice(0, 10) < today()
        return (
          <div key={task.id} className="flex items-center gap-2 text-sm">
            <Button size="icon" variant={task.doneAt ? 'default' : 'outline'} className="size-6 shrink-0" onClick={() => upd.mutate([task.id, { doneAt: task.doneAt ? null : nowIso() }])} aria-label={task.doneAt ? tr('tasks.undoDone') : tr('tasks.markDone')}>
              {task.doneAt && <Check className="size-3.5" />}
            </Button>
            <span className={task.doneAt ? 'text-muted-foreground line-through' : ''}>{task.title}</span>
            <span className={`ml-auto shrink-0 text-xs ${late ? 'font-medium text-destructive' : 'text-muted-foreground'}`}>{dateVi(task.dueAt, locale)}</span>
          </div>
        )
      })}
    </div>
  )
}

const NOTE_TYPES: CrmActivityType[] = ['ghi-chu', 'goi-dien', 'tin-nhan', 'email', 'gap-mat']

function DealTimeline({ deal }: { deal: CrmDeal }) {
  const tr = crmI18n.useT()
  const locale = useLocale()
  const { settings } = useCrmSettings()
  const q = useActivities({ dealId: deal.id, limit: 50 })
  const [type, setType] = useState<CrmActivityType>('ghi-chu')
  const [body, setBody] = useState('')
  const add = useCrmMutation(crmApi.createActivity)
  const items = q.data ?? []
  return (
    <div className="space-y-2">
      <h4 className="text-sm font-medium">{tr('common.timeline')}</h4>
      <div className="flex gap-1.5">
        <Select value={type} onValueChange={(x) => setType(x as CrmActivityType)}>
          <SelectTrigger className="w-32 shrink-0"><SelectValue /></SelectTrigger>
          <SelectContent>{NOTE_TYPES.map((nt) => <SelectItem key={nt} value={nt}>{activityLabel(nt, locale)}</SelectItem>)}</SelectContent>
        </Select>
        <Input value={body} onChange={(e) => setBody(e.target.value)} placeholder={tr('timeline.shortPlaceholder')} />
        <Button
          size="sm"
          disabled={!body.trim()}
          onClick={() => add.mutate([{ type, body: body.trim(), at: nowIso(), by: settings.userName, dealId: deal.id, contactId: deal.contactId, companyId: deal.companyId }], { onSuccess: () => setBody('') })}
        >
          {tr('timeline.log')}
        </Button>
      </div>
      {items.length === 0 ? (
        <Empty>{tr('timeline.empty')}</Empty>
      ) : (
        <ul className="space-y-2">
          {items.map((a) => (
            <li key={a.id} className="rounded-md border p-2 text-sm">
              <div className="mb-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                <Badge variant={a.type === 'he-thong' ? 'secondary' : 'outline'} className="text-[10px]">{activityLabel(a.type, locale)}</Badge>
                <span>{dateTimeVi(a.at, locale)}</span>
                {a.by && <span>· {a.by}</span>}
              </div>
              <p className="whitespace-pre-wrap">{a.body}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
