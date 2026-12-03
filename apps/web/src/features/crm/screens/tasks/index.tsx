// Tab "To-dos": nhóm theo hạn, lọc người phụ trách, thêm/sửa/xoá, tích xong, dời hạn nhanh.
import { useState } from 'react'
import { Link } from 'react-router'
import type { CrmTask, CrmTaskInput } from '@aios/shared'
import { Plus, Trash2, Pencil, Undo2 } from 'lucide-react'
import { useLocale } from '@/lib/i18n'
import { crmI18n } from '@/i18n/crm'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { crmApi, useContacts, useCrmMutation, useCrmSettings, useDeals, useTasks } from '../../crm-api'
import { crmHref } from '../../routes'
import { Empty, Section, useConfirm } from '../../ui/common'
import { addDays, dateTimeVi, dateVi, today } from '../../lib/format'

const NONE = '__none'
const hasTime = (s: string) => s.length > 10

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1"><Label className="text-xs">{label}</Label>{children}</div>
}

function TaskDialog({ task, onClose }: { task: CrmTask | 'new' | null; onClose: () => void }) {
  const tr = crmI18n.useT()
  const { settings } = useCrmSettings()
  const editing = task && task !== 'new' ? task : null
  const [title, setTitle] = useState(editing?.title ?? '')
  const [date, setDate] = useState(editing?.dueAt.slice(0, 10) ?? today())
  const [time, setTime] = useState(editing && hasTime(editing.dueAt) ? editing.dueAt.slice(11, 16) : '')
  const [owner, setOwner] = useState(editing?.owner ?? settings.userName)
  const [notes, setNotes] = useState(editing?.notes ?? '')
  const [contactId, setContactId] = useState<number | null>(editing?.contactId ?? null)
  const [dealId, setDealId] = useState<number | null>(editing?.dealId ?? null)
  const [q, setQ] = useState('')
  const contacts = useContacts({ q, limit: 20 })
  const deals = useDeals({ status: 'open' })
  const create = useCrmMutation(crmApi.createTask, { success: tr('tasks.added') })
  const update = useCrmMutation(crmApi.updateTask, { success: tr('common.saved') })

  const save = () => {
    if (!title.trim()) return
    const body: CrmTaskInput = { title: title.trim(), dueAt: date ? (time ? `${date}T${time}` : date) : '', owner, notes, contactId, dealId }
    const done = { onSuccess: onClose }
    if (editing) update.mutate([editing.id, body], done)
    else create.mutate([body], done)
  }
  const contactOptions = [...(contacts.data?.items ?? [])]
  if (editing?.contactId && !contactOptions.some((c) => c.id === editing.contactId))
    contactOptions.unshift({ id: editing.contactId, name: editing.contactName ?? `#${editing.contactId}` } as never)

  return (
    <Dialog open={!!task} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{editing ? tr('tasks.editTask') : tr('tasks.addTask')}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <Field label={tr('field.title')}><Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr('tasks.titlePlaceholder')} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={tr('tasks.dueDate')}><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label={tr('tasks.timeOptional')}><Input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
          </div>
          <Field label={tr('tasks.relatedContact')}>
            <Input placeholder={tr('tasks.findContact')} value={q} onChange={(e) => setQ(e.target.value)} className="mb-1" />
            <Select value={contactId ? String(contactId) : NONE} onValueChange={(v) => setContactId(v === NONE ? null : Number(v))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>{tr('tasks.noContact')}</SelectItem>
                {contactOptions.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label={tr('tasks.relatedDeal')}>
            <Select value={dealId ? String(dealId) : NONE} onValueChange={(v) => setDealId(v === NONE ? null : Number(v))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>{tr('tasks.noDeal')}</SelectItem>
                {(deals.data?.items ?? []).map((d) => <SelectItem key={d.id} value={String(d.id)}>{d.title}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label={tr('field.owner')}>
            <Input list="crm-task-owners" value={owner} onChange={(e) => setOwner(e.target.value)} />
            <datalist id="crm-task-owners">{settings.owners.map((o) => <option key={o} value={o} />)}</datalist>
          </Field>
          <Field label={tr('field.notes')}><Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{tr('common.cancel')}</Button>
          <Button disabled={!title.trim() || create.isPending || update.isPending} onClick={save}>{tr('common.save')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function TasksScreen() {
  const tr = crmI18n.useT()
  const locale = useLocale()
  const { settings } = useCrmSettings()
  const [owner, setOwner] = useState('all')
  const tasks = useTasks({ scope: 'all', owner: owner === 'all' ? undefined : owner })
  const [dlg, setDlg] = useState<CrmTask | 'new' | null>(null)
  const update = useCrmMutation(crmApi.updateTask)
  const del = useCrmMutation(crmApi.deleteTask, { success: tr('tasks.deleted') })
  const { ask, dialog } = useConfirm()

  const t = today()
  const week = addDays(t, 7)
  const all = tasks.data ?? []
  const open = all.filter((x) => !x.doneAt).sort((a, b) => (a.dueAt || '9').localeCompare(b.dueAt || '9'))
  const day = (x: CrmTask) => x.dueAt.slice(0, 10)
  const groups: { key: string; title: string; items: CrmTask[]; tone?: string }[] = [
    { key: 'overdue', title: tr('tasks.overdue'), tone: 'text-destructive', items: open.filter((x) => x.dueAt && day(x) < t) },
    { key: 'today', title: tr('tasks.today'), items: open.filter((x) => x.dueAt && day(x) === t) },
    { key: 'week', title: tr('tasks.next7Days'), items: open.filter((x) => x.dueAt && day(x) > t && day(x) <= week) },
    { key: 'later', title: tr('tasks.later'), items: open.filter((x) => x.dueAt && day(x) > week) },
    { key: 'nodue', title: tr('tasks.noDueDate'), items: open.filter((x) => !x.dueAt) },
    { key: 'done', title: tr('tasks.doneRecent'), items: all.filter((x) => x.doneAt).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '')).slice(0, 15) },
  ]

  const shift = (x: CrmTask, n: number) => {
    const base = x.dueAt && day(x) > t ? day(x) : t
    const nd = addDays(base, n)
    update.mutate([x.id, { dueAt: hasTime(x.dueAt) ? `${nd}${x.dueAt.slice(10)}` : nd }])
  }
  const remove = async (x: CrmTask) => {
    if (await ask({ title: tr('tasks.deleteTitle'), description: x.title, confirmText: tr('common.delete'), danger: true })) del.mutate([x.id])
  }

  const row = (x: CrmTask, tone?: string) => {
    const done = !!x.doneAt
    return (
      <li key={x.id} className="flex items-start gap-2 rounded-md border px-3 py-2">
        <Checkbox
          className="mt-0.5"
          checked={done}
          onCheckedChange={(c) => update.mutate([x.id, { doneAt: c ? new Date().toISOString() : null }])}
          aria-label={done ? tr('tasks.undoDone') : tr('tasks.markDone')}
        />
        <div className="min-w-0 flex-1">
          <p className={`text-sm ${done ? 'text-muted-foreground line-through' : ''}`}>{x.title}</p>
          <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
            {x.dueAt && <span className={done ? '' : tone}>{hasTime(x.dueAt) ? dateTimeVi(x.dueAt, locale) : dateVi(x.dueAt, locale)}</span>}
            {x.contactId && x.contactName && <Link className="hover:underline" to={crmHref('khach-hang', { id: x.contactId })}>{x.contactName}</Link>}
            {x.dealId && x.dealTitle && <Link className="hover:underline" to={crmHref('pipeline', { id: x.dealId })}>{x.dealTitle}</Link>}
            {x.owner && <span>· {x.owner}</span>}
          </p>
          {x.notes && <p className="mt-0.5 text-xs">{x.notes}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-0.5">
          {done ? (
            <Button size="icon" variant="ghost" className="size-7" title={tr('common.undo')} aria-label={tr('common.undo')} onClick={() => update.mutate([x.id, { doneAt: null }])}><Undo2 className="size-3.5" /></Button>
          ) : (
            <>
              <Button size="sm" variant="ghost" className="h-7 px-1.5 text-xs" onClick={() => shift(x, 1)}>{tr('tasks.plus1Day')}</Button>
              <Button size="sm" variant="ghost" className="h-7 px-1.5 text-xs" onClick={() => shift(x, 7)}>{tr('tasks.plus1Week')}</Button>
            </>
          )}
          <Button size="icon" variant="ghost" className="size-7" title={tr('common.edit')} aria-label={tr('common.edit')} onClick={() => setDlg(x)}><Pencil className="size-3.5" /></Button>
          <Button size="icon" variant="ghost" className="size-7" title={tr('common.delete')} aria-label={tr('common.delete')} onClick={() => remove(x)}><Trash2 className="size-3.5" /></Button>
        </div>
      </li>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => setDlg('new')}><Plus className="size-4" /> {tr('tasks.addTask')}</Button>
        <Select value={owner} onValueChange={setOwner}>
          <SelectTrigger className="h-8 w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{tr('tasks.allOwners')}</SelectItem>
            {[...new Set([settings.userName, ...settings.owners].filter(Boolean))].map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-6">
        {tasks.isLoading ? null : all.length === 0 ? (
          <Empty>{tr('tasks.emptyScreen')}</Empty>
        ) : (
          groups.filter((g) => g.items.length).map((g) => (
            <Section key={g.key} title={<span className={g.tone}>{g.title} ({g.items.length})</span>}>
              <ul className="space-y-1.5">{g.items.map((x) => row(x, g.tone))}</ul>
            </Section>
          ))
        )}
      </div>
      {dlg && <TaskDialog key={dlg === 'new' ? 'new' : dlg.id} task={dlg} onClose={() => setDlg(null)} />}
      {dialog}
    </div>
  )
}
