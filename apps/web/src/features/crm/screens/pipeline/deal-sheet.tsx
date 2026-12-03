// Sheet chi tiết cơ hội: sửa trường, đổi giai đoạn, việc cần làm, dòng thời gian, xoá mềm.
import { useState } from 'react'
import { Link } from 'react-router'
import { Check, Trash2 } from 'lucide-react'
import { CRM_ACTIVITY_LABEL, type CrmActivityType, type CrmDeal, type CrmDealInput } from '@aios/shared'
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
  const { settings } = useCrmSettings()
  const [f, setF] = useState<CrmDealInput>({})
  const [contactName, setContactName] = useState(deal.contactName ?? '')
  const [companyName, setCompanyName] = useState(deal.companyName ?? '')
  const dirty = Object.keys(f).length > 0
  const set = (p: CrmDealInput) => setF((x) => ({ ...x, ...p }))
  const v = { ...deal, ...f }
  const save = useCrmMutation(crmApi.updateDeal, { success: 'Đã lưu' })
  const del = useCrmMutation(crmApi.deleteDeal, { success: 'Đã xoá cơ hội' })
  const { ask, dialog } = useConfirm()

  return (
    <>
      <SheetHeader>
        <SheetTitle className="pr-6">{deal.title}</SheetTitle>
        <SheetDescription className="flex flex-wrap items-center gap-2 text-xs">
          <span>Tạo {dateVi(deal.createdAt)}</span>
          {deal.contactId && <Link className="text-primary underline" to={crmHref('khach-hang', { id: deal.contactId })}>Mở khách {deal.contactName}</Link>}
        </SheetDescription>
      </SheetHeader>
      <div className="grid gap-3 px-4 pb-6 sm:grid-cols-2">
        <F label="Giai đoạn" className="sm:col-span-2"><StageSelect value={deal.stage} stages={settings.stages} onChange={(s) => onStageChange(deal, s)} /></F>
        <F label="Tiêu đề" className="sm:col-span-2"><Input value={v.title} onChange={(e) => set({ title: e.target.value })} /></F>
        <F label="Khách"><ContactPick id={v.contactId} name={contactName} onChange={(id, n) => { set({ contactId: id }); setContactName(n) }} /></F>
        <F label="Công ty"><CompanyPick id={v.companyId} name={companyName} onChange={(id, n) => { set({ companyId: id }); setCompanyName(n) }} /></F>
        <F label="Giá trị"><MoneyField value={v.valueVnd} onChange={(x) => set({ valueVnd: x })} /></F>
        <F label="Ngày dự kiến chốt"><Input type="date" value={v.expectedClose} onChange={(e) => set({ expectedClose: e.target.value })} /></F>
        <F label="Sản phẩm"><ProductInput value={v.product} onChange={(x) => set({ product: x })} /></F>
        <F label="Nguồn">
          <Input value={v.source} list="crm-source-list2" onChange={(e) => set({ source: e.target.value })} />
          <datalist id="crm-source-list2">{settings.sources.map((s) => <option key={s} value={s} />)}</datalist>
        </F>
        <F label="Người phụ trách"><OwnerInput value={v.owner} onChange={(x) => set({ owner: x })} /></F>
        {settings.stages.find((s) => s.id === deal.stage)?.kind === 'lost' && (
          <F label="Lý do thua"><Input value={v.lostReason} onChange={(e) => set({ lostReason: e.target.value })} /></F>
        )}
        <F label="Ghi chú" className="sm:col-span-2"><Textarea rows={3} value={v.notes} onChange={(e) => set({ notes: e.target.value })} /></F>
        <div className="flex justify-between sm:col-span-2">
          <Button
            variant="ghost"
            className="text-destructive"
            onClick={async () => {
              if (await ask({ title: 'Xoá cơ hội này?', description: `"${deal.title}" sẽ được chuyển vào thùng rác (xoá mềm).`, confirmText: 'Xoá', danger: true })) del.mutate([deal.id], { onSuccess: onClose })
            }}
          >
            <Trash2 className="size-4" /> Xoá
          </Button>
          <Button disabled={!dirty || !v.title.trim() || save.isPending} onClick={() => save.mutate([deal.id, f], { onSuccess: () => setF({}) })}>Lưu thay đổi</Button>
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
  const { settings } = useCrmSettings()
  const q = useTasks({ dealId: deal.id, scope: 'all' })
  const [title, setTitle] = useState('')
  const [due, setDue] = useState(today())
  const add = useCrmMutation(crmApi.createTask)
  const upd = useCrmMutation(crmApi.updateTask)
  const tasks = q.data ?? []
  return (
    <div className="space-y-2">
      <h4 className="text-sm font-medium">Việc cần làm</h4>
      <form
        className="flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault()
          if (!title.trim()) return
          add.mutate([{ title: title.trim(), dueAt: due, dealId: deal.id, contactId: deal.contactId, companyId: deal.companyId, owner: deal.owner || settings.userName }], { onSuccess: () => setTitle('') })
        }}
      >
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Việc cần làm…" />
        <Input type="date" className="w-36 shrink-0" value={due} onChange={(e) => setDue(e.target.value)} />
        <Button type="submit" size="sm" disabled={!title.trim()}>Thêm</Button>
      </form>
      {tasks.length === 0 && <p className="text-xs text-muted-foreground">Chưa có việc nào.</p>}
      {tasks.map((t) => {
        const late = !t.doneAt && t.dueAt && t.dueAt.slice(0, 10) < today()
        return (
          <div key={t.id} className="flex items-center gap-2 text-sm">
            <Button size="icon" variant={t.doneAt ? 'default' : 'outline'} className="size-6 shrink-0" onClick={() => upd.mutate([t.id, { doneAt: t.doneAt ? null : nowIso() }])} aria-label="Xong">
              {t.doneAt && <Check className="size-3.5" />}
            </Button>
            <span className={t.doneAt ? 'text-muted-foreground line-through' : ''}>{t.title}</span>
            <span className={`ml-auto shrink-0 text-xs ${late ? 'font-medium text-destructive' : 'text-muted-foreground'}`}>{dateVi(t.dueAt)}</span>
          </div>
        )
      })}
    </div>
  )
}

const NOTE_TYPES: CrmActivityType[] = ['ghi-chu', 'goi-dien', 'tin-nhan', 'email', 'gap-mat']

function DealTimeline({ deal }: { deal: CrmDeal }) {
  const { settings } = useCrmSettings()
  const q = useActivities({ dealId: deal.id, limit: 50 })
  const [type, setType] = useState<CrmActivityType>('ghi-chu')
  const [body, setBody] = useState('')
  const add = useCrmMutation(crmApi.createActivity)
  const items = q.data ?? []
  return (
    <div className="space-y-2">
      <h4 className="text-sm font-medium">Dòng thời gian</h4>
      <div className="flex gap-1.5">
        <Select value={type} onValueChange={(x) => setType(x as CrmActivityType)}>
          <SelectTrigger className="w-32 shrink-0"><SelectValue /></SelectTrigger>
          <SelectContent>{NOTE_TYPES.map((t) => <SelectItem key={t} value={t}>{CRM_ACTIVITY_LABEL[t]}</SelectItem>)}</SelectContent>
        </Select>
        <Input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Nội dung…" />
        <Button
          size="sm"
          disabled={!body.trim()}
          onClick={() => add.mutate([{ type, body: body.trim(), at: nowIso(), by: settings.userName, dealId: deal.id, contactId: deal.contactId, companyId: deal.companyId }], { onSuccess: () => setBody('') })}
        >
          Ghi
        </Button>
      </div>
      {items.length === 0 ? (
        <Empty>Chưa có hoạt động.</Empty>
      ) : (
        <ul className="space-y-2">
          {items.map((a) => (
            <li key={a.id} className="rounded-md border p-2 text-sm">
              <div className="mb-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                <Badge variant={a.type === 'he-thong' ? 'secondary' : 'outline'} className="text-[10px]">{CRM_ACTIVITY_LABEL[a.type]}</Badge>
                <span>{dateTimeVi(a.at)}</span>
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
