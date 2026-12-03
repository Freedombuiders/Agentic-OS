// List việc cần làm + thêm nhanh, tích xong, sửa hạn. Truyền TaskQuery; id trong query được gắn vào việc mới.
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { CrmTask } from '@aios/shared'
import { useLocale } from '@/lib/i18n'
import { crmI18n } from '@/i18n/crm'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { crmApi, useCrmMutation, useCrmSettings, useTasks, type TaskQuery } from '../crm-api'
import { dateVi, nowIso, today } from '../lib/format'
import { Empty, useConfirm } from '../ui/common'
import { errMsg } from './util'

export function TaskList({ query, canAdd = true, showContact = false }: { query: TaskQuery; canAdd?: boolean; showContact?: boolean }) {
  const t = crmI18n.useT()
  const { settings } = useCrmSettings()
  const list = useTasks({ scope: 'all', ...query })
  const [title, setTitle] = useState('')
  const [due, setDue] = useState(() => today())
  const confirm = useConfirm()
  const add = useCrmMutation(crmApi.createTask, { success: t('tasks.added') })
  const upd = useCrmMutation(crmApi.updateTask)
  const del = useCrmMutation(crmApi.deleteTask)

  const submit = () => {
    if (!title.trim()) return toast.error(t('tasks.enterTitle'))
    add.mutate([{ title: title.trim(), dueAt: due, owner: query.owner ?? settings.userName, contactId: query.contactId ?? null, companyId: query.companyId ?? null, dealId: query.dealId ?? null }], {
      onSuccess: () => setTitle(''),
    })
  }
  const items = [...(list.data ?? [])].sort((a, b) => Number(!!a.doneAt) - Number(!!b.doneAt) || a.dueAt.localeCompare(b.dueAt))
  const t0 = today()

  return (
    <div className="space-y-2">
      {canAdd && (
        <div className="flex flex-wrap gap-1.5">
          <Input className="min-w-40 flex-1" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} placeholder={t('tasks.quickPlaceholder')} />
          <Input className="w-36" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          <Button size="sm" className="h-9" disabled={add.isPending} onClick={submit}>
            {t('common.add')}
          </Button>
        </div>
      )}
      {list.isLoading ? (
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      ) : list.isError ? (
        <p className="text-sm text-destructive">{t('tasks.loadError', { error: errMsg(list.error) })}</p>
      ) : !items.length ? (
        <Empty>{t('tasks.empty')}</Empty>
      ) : (
        <ul className="divide-y rounded-lg border">
          {items.map((item) => (
            <TaskRow
              key={item.id}
              task={item}
              overdue={!item.doneAt && !!item.dueAt && item.dueAt.slice(0, 10) < t0}
              showContact={showContact}
              onToggle={() => upd.mutate([item.id, { doneAt: item.doneAt ? null : nowIso() }])}
              onDue={(v) => upd.mutate([item.id, { dueAt: v }])}
              onDelete={async () => {
                if (await confirm.ask({ title: t('tasks.deleteTitle'), description: item.title, danger: true, confirmText: t('common.delete') })) del.mutate([item.id])
              }}
            />
          ))}
        </ul>
      )}
      {confirm.dialog}
    </div>
  )
}

function TaskRow({ task, overdue, showContact, onToggle, onDue, onDelete }: { task: CrmTask; overdue: boolean; showContact: boolean; onToggle: () => void; onDue: (v: string) => void; onDelete: () => void }) {
  const t = crmI18n.useT()
  const locale = useLocale()
  return (
    <li className="flex items-center gap-2 px-2.5 py-1.5 text-sm">
      <Checkbox checked={!!task.doneAt} onCheckedChange={onToggle} aria-label={task.doneAt ? t('tasks.undoDone') : t('tasks.markDone')} />
      <div className="min-w-0 flex-1">
        <p className={cn('truncate', task.doneAt && 'text-muted-foreground line-through')}>{task.title}</p>
        {showContact && task.contactName && <p className="text-[11px] text-muted-foreground">{task.contactName}</p>}
      </div>
      {task.doneAt ? (
        <span className="text-xs text-muted-foreground">{dateVi(task.dueAt, locale)}</span>
      ) : (
        <input
          type="date"
          value={task.dueAt.slice(0, 10)}
          onChange={(e) => e.target.value && onDue(e.target.value)}
          className={cn('w-32 rounded border bg-transparent px-1.5 py-0.5 text-xs', overdue && 'border-destructive/50 font-medium text-destructive')}
          title={overdue ? t('tasks.overdue') : t('tasks.due')}
        />
      )}
      <Button variant="ghost" size="icon-xs" aria-label={t('common.delete')} onClick={onDelete}>
        <Trash2 />
      </Button>
    </li>
  )
}
