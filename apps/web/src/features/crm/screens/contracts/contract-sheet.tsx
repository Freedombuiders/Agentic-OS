// Sheet chi tiết / tạo hợp đồng + bảng đợt thanh toán sửa được.
import { useState } from 'react'
import { Link } from 'react-router'
import { Plus, Trash2 } from 'lucide-react'
import { CRM_CONTRACT_STATUSES, CRM_CONTRACT_STATUS_LABEL, type CrmContract, type CrmContractInput, type CrmContractStatus, type CrmPaymentInput } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { crmApi, useCrmMutation, useCrmSettings, useDeals } from '../../crm-api'
import { addDays, dateVi, money, today } from '../../lib/format'
import { Callout, useConfirm } from '../../ui/common'
import { crmHref } from '../../routes'
import { CompanyPick, ContactPick, MoneyField, OwnerInput } from '../pipeline/pickers'

const F = ({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) => (
  <div className={`space-y-1 ${className ?? ''}`}>
    <Label className="text-xs">{label}</Label>
    {children}
  </div>
)

export function ContractSheet({ open, contract, onClose, onCreated }: { open: boolean; contract: CrmContract | null; onClose: () => void; onCreated: (c: CrmContract) => void }) {
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        {open && <Body key={contract?.id ?? 'new'} contract={contract} onClose={onClose} onCreated={onCreated} />}
      </SheetContent>
    </Sheet>
  )
}

type Row = CrmPaymentInput & { key: string }
let seq = 0
const toRows = (c: CrmContract | null): Row[] => (c?.payments ?? []).map((p) => ({ ...p, key: `p${p.id}` }))

function Body({ contract, onClose, onCreated }: { contract: CrmContract | null; onClose: () => void; onCreated: (c: CrmContract) => void }) {
  const { settings } = useCrmSettings()
  const isNew = !contract
  const [f, setF] = useState<CrmContractInput>(() =>
    contract
      ? { code: contract.code, title: contract.title, contactId: contract.contactId, companyId: contract.companyId, dealId: contract.dealId, seller: contract.seller, signedAt: contract.signedAt, startAt: contract.startAt, endAt: contract.endAt, valueVnd: contract.valueVnd, discountVnd: contract.discountVnd, status: contract.status, notes: contract.notes }
      : { code: '', title: '', contactId: null, companyId: null, dealId: null, seller: settings.userName, signedAt: today(), startAt: '', endAt: '', valueVnd: null, discountVnd: 0, status: 'da-ky', notes: '' },
  )
  const [rows, setRows] = useState<Row[]>(() => toRows(contract))
  const [contactName, setContactName] = useState(contract?.contactName ?? '')
  const [companyName, setCompanyName] = useState(contract?.companyName ?? '')
  const [dirty, setDirty] = useState(isNew)
  const [splitN, setSplitN] = useState('3')
  const { ask, dialog } = useConfirm()
  const dealsQ = useDeals({ status: 'all' })
  const create = useCrmMutation(crmApi.createContract, { success: 'Đã tạo hợp đồng' })
  const update = useCrmMutation(crmApi.updateContract, { success: 'Đã lưu hợp đồng' })
  const del = useCrmMutation(crmApi.deleteContract, { success: 'Đã xoá hợp đồng' })
  const pay = useCrmMutation(crmApi.payPayment, { success: 'Đã ghi nhận thu' })
  const unpay = useCrmMutation(crmApi.unpayPayment, { success: 'Đã bỏ ghi nhận' })

  const set = (p: CrmContractInput) => { setF((x) => ({ ...x, ...p })); setDirty(true) }
  const setRow = (key: string, p: Partial<CrmPaymentInput>) => { setRows((r) => r.map((x) => (x.key === key ? { ...x, ...p } : x))); setDirty(true) }
  const target = (f.valueVnd ?? 0) - (f.discountVnd ?? 0)
  const sum = rows.reduce((s, r) => s + (r.amountVnd ?? 0), 0)
  const mismatch = rows.length > 0 && f.valueVnd != null && sum !== target

  const addRow = () => { setRows((r) => [...r, { key: `n${++seq}`, label: `Đợt ${r.length + 1}`, dueDate: today(), amountVnd: Math.max(0, target - sum), paidAt: null, paidVnd: null, note: '' }]); setDirty(true) }
  const split = () => {
    const n = Math.max(1, Math.min(60, Math.floor(Number(splitN)) || 0))
    if (!n || target <= 0) return
    const start = f.signedAt || today()
    // Giữ lại đợt đã thu; chia phần còn lại.
    const paid = rows.filter((r) => r.paidAt)
    const rest = target - paid.reduce((s, r) => s + (r.amountVnd ?? 0), 0)
    const cnt = Math.max(1, n - paid.length)
    const each = Math.floor(rest / cnt)
    const fresh: Row[] = Array.from({ length: cnt }, (_, i) => ({
      key: `n${++seq}`, label: `Đợt ${paid.length + i + 1}`, dueDate: addDays(start, 30 * (paid.length + i)),
      amountVnd: i === cnt - 1 ? rest - each * (cnt - 1) : each, paidAt: null, paidVnd: null, note: '',
    }))
    setRows([...paid, ...fresh])
    setDirty(true)
  }

  const submit = () => {
    const payments = rows.map(({ key: _k, ...p }) => p)
    const body: CrmContractInput = { ...f, title: f.title?.trim(), payments }
    if (isNew) create.mutate([body], { onSuccess: onCreated })
    else update.mutate([contract.id, body], { onSuccess: (c) => { setDirty(false); setRows(toRows(c)) } })
  }
  const stat = f.status as CrmContractStatus

  return (
    <>
      <SheetHeader>
        <SheetTitle className="pr-6">{isNew ? 'Hợp đồng mới' : `${contract.code} — ${contract.title}`}</SheetTitle>
        <SheetDescription className="flex flex-wrap gap-3 text-xs">
          {!isNew && <span>Đã thu {money(contract.paidVnd, '0 ₫')} · Còn lại {money(contract.remainingVnd, '—')}</span>}
          {contract?.contactId && <Link className="text-primary underline" to={crmHref('khach-hang', { id: contract.contactId })}>Mở khách {contract.contactName}</Link>}
          {contract?.dealId && <Link className="text-primary underline" to={crmHref('pipeline', { id: contract.dealId })}>Mở cơ hội</Link>}
        </SheetDescription>
      </SheetHeader>
      <div className="grid gap-3 px-4 pb-6 sm:grid-cols-2">
        <F label="Mã (trống = tự sinh)"><Input value={f.code ?? ''} onChange={(e) => set({ code: e.target.value })} placeholder="HD-2026-0001" /></F>
        <F label="Trạng thái">
          <Select value={stat} onValueChange={(v) => set({ status: v as CrmContractStatus })}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{CRM_CONTRACT_STATUSES.map((s) => <SelectItem key={s} value={s}>{CRM_CONTRACT_STATUS_LABEL[s]}</SelectItem>)}</SelectContent>
          </Select>
        </F>
        <F label="Tiêu đề *" className="sm:col-span-2"><Input value={f.title ?? ''} onChange={(e) => set({ title: e.target.value })} /></F>
        <F label="Khách"><ContactPick id={f.contactId ?? null} name={contactName} onChange={(id, n) => { set({ contactId: id }); setContactName(n) }} /></F>
        <F label="Công ty"><CompanyPick id={f.companyId ?? null} name={companyName} onChange={(id, n) => { set({ companyId: id }); setCompanyName(n) }} /></F>
        <F label="Cơ hội">
          <Select value={f.dealId ? String(f.dealId) : 'none'} onValueChange={(v) => set({ dealId: v === 'none' ? null : Number(v) })}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Không gắn</SelectItem>
              {(dealsQ.data?.items ?? []).map((d) => <SelectItem key={d.id} value={String(d.id)}>{d.title}</SelectItem>)}
            </SelectContent>
          </Select>
        </F>
        <F label="Bên bán"><OwnerInput value={f.seller ?? ''} onChange={(v) => set({ seller: v })} /></F>
        <F label="Ngày ký"><Input type="date" value={f.signedAt ?? ''} onChange={(e) => set({ signedAt: e.target.value })} /></F>
        <div className="grid grid-cols-2 gap-3">
          <F label="Bắt đầu"><Input type="date" value={f.startAt ?? ''} onChange={(e) => set({ startAt: e.target.value })} /></F>
          <F label="Kết thúc"><Input type="date" value={f.endAt ?? ''} onChange={(e) => set({ endAt: e.target.value })} /></F>
        </div>
        <F label="Giá trị"><MoneyField value={f.valueVnd ?? null} onChange={(v) => set({ valueVnd: v })} /></F>
        <F label="Giảm trừ"><MoneyField value={f.discountVnd ?? 0} onChange={(v) => set({ discountVnd: v ?? 0 })} placeholder="0" /></F>
        <F label="Ghi chú" className="sm:col-span-2"><Textarea rows={2} value={f.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} /></F>

        <div className="space-y-2 border-t pt-3 sm:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-medium">Đợt thanh toán</h4>
            <div className="flex flex-wrap items-center gap-1.5">
              <Input className="h-8 w-14" inputMode="numeric" value={splitN} onChange={(e) => setSplitN(e.target.value)} aria-label="Số đợt" />
              <Button size="sm" variant="outline" onClick={split} disabled={target <= 0}>Chia đều {splitN || 'N'} đợt</Button>
              <Button size="sm" variant="outline" onClick={addRow}><Plus className="size-3.5" /> Thêm đợt</Button>
            </div>
          </div>
          {mismatch && <Callout tone="warn">Tổng các đợt {money(sum)} khác giá trị − giảm trừ {money(target)} (chênh {money(sum - target)}).</Callout>}
          {rows.length === 0 && <p className="text-xs text-muted-foreground">Chưa có đợt nào. Bấm "Chia đều" hoặc "Thêm đợt".</p>}
          {rows.map((r) => {
            const late = !r.paidAt && !!r.dueDate && r.dueDate < today()
            return (
              <div key={r.key} className="space-y-1.5 rounded-md border p-2">
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-[1fr_9rem_9rem_auto]">
                  <Input value={r.label ?? ''} onChange={(e) => setRow(r.key, { label: e.target.value })} placeholder="Tên đợt" className="col-span-2 sm:col-span-1" />
                  <Input type="date" value={r.dueDate ?? ''} onChange={(e) => setRow(r.key, { dueDate: e.target.value })} aria-invalid={late} className={late ? 'border-destructive' : ''} />
                  <MoneyField value={r.amountVnd ?? null} onChange={(v) => setRow(r.key, { amountVnd: v ?? 0 })} />
                  <Button size="icon" variant="ghost" className="justify-self-end" onClick={() => { setRows((x) => x.filter((y) => y.key !== r.key)); setDirty(true) }} aria-label="Xoá đợt"><Trash2 className="size-4" /></Button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {r.paidAt ? (
                    <>
                      <span className="text-emerald-600 dark:text-emerald-400">Đã thu {money(r.paidVnd ?? r.amountVnd)} ngày {dateVi(r.paidAt)}</span>
                      {r.id && <Button size="sm" variant="ghost" className="h-6 px-2" disabled={dirty || unpay.isPending} onClick={() => unpay.mutate([r.id!], { onSuccess: (c) => { setRows(toRows(c)) } })}>Bỏ ghi nhận</Button>}
                    </>
                  ) : (
                    <>
                      <span className={late ? 'font-medium text-destructive' : 'text-muted-foreground'}>{late ? 'Quá hạn · chưa thu' : 'Chưa thu'}</span>
                      {r.id && <Button size="sm" variant="outline" className="h-6 px-2" disabled={dirty || pay.isPending} title={dirty ? 'Lưu hợp đồng trước' : undefined} onClick={() => pay.mutate([r.id!, { paidAt: today() }], { onSuccess: (c) => setRows(toRows(c)) })}>Đã thu</Button>}
                      {!r.id && <span className="text-muted-foreground">(lưu để ghi nhận thu)</span>}
                    </>
                  )}
                </div>
              </div>
            )
          })}
          {rows.length > 0 && <p className="text-right text-xs tabular-nums text-muted-foreground">Tổng đợt: {money(sum, '0 ₫')}</p>}
        </div>

        <div className="flex justify-between sm:col-span-2">
          {!isNew ? (
            <Button variant="ghost" className="text-destructive" onClick={async () => { if (await ask({ title: 'Xoá hợp đồng này?', description: `${contract.code} sẽ được chuyển vào thùng rác (xoá mềm).`, confirmText: 'Xoá', danger: true })) del.mutate([contract.id], { onSuccess: onClose }) }}>
              <Trash2 className="size-4" /> Xoá
            </Button>
          ) : <span />}
          <Button disabled={!f.title?.trim() || !dirty || (create.isPending || update.isPending)} onClick={submit}>{isNew ? 'Tạo hợp đồng' : 'Lưu thay đổi'}</Button>
        </div>
      </div>
      {dialog}
    </>
  )
}
