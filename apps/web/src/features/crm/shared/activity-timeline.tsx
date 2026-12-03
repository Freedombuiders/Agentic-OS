// Timeline hoạt động + ô ghi nhanh. Truyền id gắn vào (contactId/companyId/dealId/contractId).
import { useState } from 'react'
import { FileText, Mail, MessageSquare, Pencil, Phone, Settings2, Trash2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { CRM_ACTIVITY_TYPES, type CrmActivity, type CrmActivityType } from '@aios/shared'
import { useLocale } from '@/lib/i18n'
import { crmI18n } from '@/i18n/crm'
import { activityLabel } from '../lib/labels'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { crmApi, useActivities, useCrmMutation, useCrmSettings, type ActivityQuery } from '../crm-api'
import { dateTimeVi } from '../lib/format'
import { Empty, useConfirm } from '../ui/common'
import { OptionSelect } from './fields'
import { errMsg, fromLocalInput, toLocalInput } from './util'

const ICON: Record<CrmActivityType, typeof FileText> = {
  'ghi-chu': FileText,
  'goi-dien': Phone,
  'tin-nhan': MessageSquare,
  email: Mail,
  'gap-mat': Users,
  'he-thong': Settings2,
}
const MANUAL = CRM_ACTIVITY_TYPES.filter((t) => t !== 'he-thong')

export interface ActivityTimelineProps {
  contactId?: number
  companyId?: number
  dealId?: number
  contractId?: number
  /** Custom lọc thêm (loại, limit…). */
  query?: Omit<ActivityQuery, 'contactId' | 'companyId' | 'dealId' | 'contractId'>
  /** false = chỉ xem, không ghi nhanh. */
  canAdd?: boolean
}

export function ActivityTimeline({ contactId, companyId, dealId, contractId, query, canAdd = true }: ActivityTimelineProps) {
  const t = crmI18n.useT()
  const locale = useLocale()
  const { settings } = useCrmSettings()
  const q: ActivityQuery = { contactId, companyId, dealId, contractId, limit: 100, ...query }
  const list = useActivities(q)
  const [type, setType] = useState<CrmActivityType>('ghi-chu')
  const [body, setBody] = useState('')
  const [at, setAt] = useState(() => toLocalInput(null))
  const [editing, setEditing] = useState<number | null>(null)
  const confirm = useConfirm()
  const add = useCrmMutation(crmApi.createActivity, { success: t('timeline.logged') })
  const upd = useCrmMutation(crmApi.updateActivity, { success: t('timeline.updated') })
  const del = useCrmMutation(crmApi.deleteActivity)
  const typeOpts = MANUAL.map((item) => ({ value: item, label: activityLabel(item, locale) }))

  const submit = () => {
    if (!body.trim()) return toast.error(t('timeline.enterNote'))
    add.mutate([{ type, body: body.trim(), at: fromLocalInput(at), by: settings.userName, contactId: contactId ?? null, companyId: companyId ?? null, dealId: dealId ?? null, contractId: contractId ?? null }], {
      onSuccess: () => {
        setBody('')
        setAt(toLocalInput(null))
      },
    })
  }

  return (
    <div className="space-y-3">
      {canAdd && (
        <div className="space-y-2 rounded-lg border p-2.5">
          <div className="grid gap-2 sm:grid-cols-[150px_1fr]">
            <OptionSelect value={type} onChange={(v) => setType(v as CrmActivityType)} options={typeOpts} />
            <Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
          </div>
          <Textarea rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t('timeline.placeholder')} />
          <div className="flex justify-end">
            <Button size="sm" disabled={add.isPending} onClick={submit}>
              {t('timeline.log')}
            </Button>
          </div>
        </div>
      )}
      {list.isLoading ? (
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      ) : list.isError ? (
        <p className="text-sm text-destructive">{t('timeline.loadError', { error: errMsg(list.error) })}</p>
      ) : !list.data?.length ? (
        <Empty>{t('timeline.empty')}</Empty>
      ) : (
        <ul className="space-y-2">
          {list.data.map((a) =>
            editing === a.id ? (
              <EditRow key={a.id} a={a} onCancel={() => setEditing(null)} onSave={(patch) => upd.mutate([a.id, patch], { onSuccess: () => setEditing(null) })} />
            ) : (
              <Row
                key={a.id}
                a={a}
                onEdit={() => setEditing(a.id)}
                onDelete={async () => {
                  if (await confirm.ask({ title: t('timeline.deleteTitle'), danger: true, confirmText: t('common.delete') })) del.mutate([a.id])
                }}
              />
            ),
          )}
        </ul>
      )}
      {confirm.dialog}
    </div>
  )
}

function Row({ a, onEdit, onDelete }: { a: CrmActivity; onEdit: () => void; onDelete: () => void }) {
  const t = crmI18n.useT()
  const locale = useLocale()
  const Icon = ICON[a.type] ?? FileText
  return (
    <li className="flex gap-2.5 text-sm">
      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-muted-foreground">
          {activityLabel(a.type, locale)} · {dateTimeVi(a.at, locale)}
          {a.by && ` · ${a.by}`}
          {a.contactName && ` · ${a.contactName}`}
        </p>
        <p className="whitespace-pre-wrap break-words">{a.body}</p>
      </div>
      {a.type !== 'he-thong' && (
        <div className="flex shrink-0 gap-0.5">
          <Button variant="ghost" size="icon-xs" aria-label={t('common.edit')} onClick={onEdit}>
            <Pencil />
          </Button>
          <Button variant="ghost" size="icon-xs" aria-label={t('common.delete')} onClick={onDelete}>
            <Trash2 />
          </Button>
        </div>
      )}
    </li>
  )
}

function EditRow({ a, onCancel, onSave }: { a: CrmActivity; onCancel: () => void; onSave: (p: { type: CrmActivityType; body: string; at: string }) => void }) {
  const t = crmI18n.useT()
  const locale = useLocale()
  const [type, setType] = useState(a.type)
  const [body, setBody] = useState(a.body)
  const [at, setAt] = useState(toLocalInput(a.at))
  const typeOpts = MANUAL.map((item) => ({ value: item, label: activityLabel(item, locale) }))
  return (
    <li className="space-y-2 rounded-lg border p-2.5">
      <div className="grid gap-2 sm:grid-cols-[150px_1fr]">
        <OptionSelect value={type} onChange={(v) => setType(v as CrmActivityType)} options={typeOpts} />
        <Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
      </div>
      <Textarea rows={2} value={body} onChange={(e) => setBody(e.target.value)} />
      <div className="flex justify-end gap-1.5">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button size="sm" disabled={!body.trim()} onClick={() => onSave({ type, body: body.trim(), at: fromLocalInput(at) })}>
          {t('common.save')}
        </Button>
      </div>
    </li>
  )
}
