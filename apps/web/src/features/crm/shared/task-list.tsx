// Danh sách việc cần làm + thêm nhanh, tích xong, sửa hạn. Truyền TaskQuery; id trong query được gắn vào việc mới.
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { CrmTask } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { crmApi, useCrmMutation, useCrmSettings, useTasks, type TaskQuery } from '../crm-api'
import { dateVi, nowIso, today } from '../lib/format'
import { Empty, useConfirm } from '../ui/common'
import { errMsg } from './util'

export function TaskList({ query, canAdd = true, showContact = false }: { query: TaskQuery; canAdd?: boolean; showContact?: boolean }) {
  const { settings } = useCrmSettings()
  const list = useTasks({ scope: 'all', ...query })
  const [title, setTitle] = useState('')
  const [due, setDue] = useState(() => today())
  const confirm = useConfirm()
  const add = useCrmMutation(crmApi.createTask, { success: 'Đã thêm việc.' })
  const upd = useCrmMutation(crmApi.updateTask)
  const del = useCrmMutation(crmApi.deleteTask)

  const submit = () => {
    if (!title.trim()) return toast.error('Nhập tên việc.')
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
          <Input className="min-w-40 flex-1" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} placeholder="Việc cần làm, VD: gọi lại báo giá" />
          <Input className="w-36" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          <Button size="sm" className="h-9" disabled={add.isPending} onClick={submit}>
            Thêm
          </Button>
        </div>
      )}
      {list.isLoading ? (
        <p className="text-sm text-muted-foreground">Đang tải…</p>
      ) : list.isError ? (
        <p className="text-sm text-destructive">Không tải được việc: {errMsg(list.error)}</p>
      ) : !items.length ? (
        <Empty>Chưa có việc nào.</Empty>
      ) : (
        <ul className="divide-y rounded-lg border">
          {items.map((t) => (
            <TaskRow
              key={t.id}
              t={t}
              overdue={!t.doneAt && !!t.dueAt && t.dueAt.slice(0, 10) < t0}
              showContact={showContact}
              onToggle={() => upd.mutate([t.id, { doneAt: t.doneAt ? null : nowIso() }])}
              onDue={(v) => upd.mutate([t.id, { dueAt: v }])}
              onDelete={async () => {
                if (await confirm.ask({ title: 'Xoá việc này?', description: t.title, danger: true, confirmText: 'Xoá' })) del.mutate([t.id])
              }}
            />
          ))}
        </ul>
      )}
      {confirm.dialog}
    </div>
  )
}

function TaskRow({ t, overdue, showContact, onToggle, onDue, onDelete }: { t: CrmTask; overdue: boolean; showContact: boolean; onToggle: () => void; onDue: (v: string) => void; onDelete: () => void }) {
  return (
    <li className="flex items-center gap-2 px-2.5 py-1.5 text-sm">
      <Checkbox checked={!!t.doneAt} onCheckedChange={onToggle} aria-label="Xong" />
      <div className="min-w-0 flex-1">
        <p className={cn('truncate', t.doneAt && 'text-muted-foreground line-through')}>{t.title}</p>
        {showContact && t.contactName && <p className="text-[11px] text-muted-foreground">{t.contactName}</p>}
      </div>
      {t.doneAt ? (
        <span className="text-xs text-muted-foreground">{dateVi(t.dueAt)}</span>
      ) : (
        <input
          type="date"
          value={t.dueAt.slice(0, 10)}
          onChange={(e) => e.target.value && onDue(e.target.value)}
          className={cn('w-32 rounded border bg-transparent px-1.5 py-0.5 text-xs', overdue && 'border-destructive/50 font-medium text-destructive')}
          title={overdue ? 'Quá hạn' : 'Hạn'}
        />
      )}
      <Button variant="ghost" size="icon-xs" aria-label="Xoá" onClick={onDelete}>
        <Trash2 />
      </Button>
    </li>
  )
}
