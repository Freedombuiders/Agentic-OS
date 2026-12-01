import { useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { useGrowthActions, useGrowthDb, useRecordEditor } from '../../growth-api'
import { Callout, DEMO_LABEL, Empty, SaveIndicator, Section, SplitView, Stat, useConfirm } from '../../ui/common'
import { FieldForm, FieldInput } from '../../ui/field-form'
import { CONTRACT_FIELDS } from '../../domain/customers-fields'
import { CONTRACT_STATUS, REVENUE_BASIS, contractFinance, customerLabel, newInstallment, type Installment } from '../../domain/customers'
import { dateVi, money, pct, uid } from '../../lib/format'

const MONEY_FIELD = { key: 'v', label: '', type: 'money' as const }

export function ContractsPane({ selected, focusCustomer, onOpen }: { selected: string; focusCustomer: string; onOpen: (id: string) => void }) {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const [cus, setCus] = useState(focusCustomer)
  const basis = db.settings.defaultRevenueBasis
  const contracts = db.list('contract')
  const create = async () => {
    const r = await act.create('contract', { customerId: cus }, { summary: 'Thêm hợp đồng nháp' })
    toast.success('Đã tạo hợp đồng nháp')
    onOpen(r.id)
  }
  const cur = db.get('contract', selected)
  return (
    <SplitView
      list={
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Select value={cus || '_'} onValueChange={(v) => setCus(v === '_' ? '' : v)}>
              <SelectTrigger size="sm" className="h-8 min-w-48 flex-1 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_">— Khách cho hợp đồng mới —</SelectItem>
                {db.list('customer').map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {customerLabel(c)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="sm" disabled={!cus} onClick={() => void create()}>
              <Plus /> Hợp đồng
            </Button>
          </div>
          {contracts.length === 0 ? (
            <Empty>Chưa có hợp đồng tư vấn. Thêm từ hồ sơ khách, khi chốt ở CRM, hoặc nhập Excel.</Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Hợp đồng</TableHead>
                  <TableHead>Ngày ký</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead className="text-right">Phí đã ký</TableHead>
                  <TableHead>Dữ liệu</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contracts.map((c) => {
                  const miss = contractFinance(c, basis).missing
                  return (
                    <TableRow key={c.id} className={cn('cursor-pointer', selected === c.id && 'bg-muted')} onClick={() => onOpen(c.id)}>
                      <TableCell>
                        <code className="text-xs">{c.id}</code>
                        <div className="text-xs text-muted-foreground">{customerLabel(db.get('customer', c.customerId), c.customerId)}</div>
                        {(c.sellerEntity || c.serviceType) && <div className="text-[11px] text-muted-foreground">{[c.sellerEntity, c.serviceType].filter(Boolean).join(' · ')}</div>}
                      </TableCell>
                      <TableCell className="text-xs">{dateVi(c.contractDate) || <Badge variant="outline">thiếu</Badge>}</TableCell>
                      <TableCell className="text-xs">{CONTRACT_STATUS[c.contractStatus] ?? c.contractStatus}</TableCell>
                      <TableCell className="text-right text-xs tabular-nums">{money(c.signedDesignFee)}</TableCell>
                      <TableCell>{miss.length ? <Badge variant="outline" title={miss.map((m) => m.label).join(', ')}>thiếu {miss.length}</Badge> : <Badge variant="secondary">đủ</Badge>}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </div>
      }
      detail={selected && cur ? <ContractDetail key={selected} id={selected} onClose={() => onOpen('')} /> : undefined}
    />
  )
}

function ContractDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const ed = useRecordEditor('contract', id)
  const { ask, dialog } = useConfirm()
  const r = ed.record
  if (!r) return null
  const basis = db.settings.defaultRevenueBasis
  const a = contractFinance(r, basis)
  const inst = (r.installments ?? []) as Installment[]
  const setInst = (x: Installment[]) => ed.set({ installments: x })
  const upd = (i: number, p: Partial<Installment>) => setInst(inst.map((x, j) => (j === i ? { ...x, ...p } : x)))
  const remove = async () => {
    const reason = await ask<string>({ title: 'Chuyển hợp đồng vào thùng rác?', input: { label: 'Lý do' }, danger: true, confirmText: 'Xoá mềm' })
    if (reason === null) return
    await ed.flush()
    await act.softDelete('contract', r.id, typeof reason === 'string' ? reason : '')
    toast.success('Đã chuyển vào thùng rác')
    onClose()
  }
  const miss = (v: number | null) => (v === null ? 'warn' : undefined)
  return (
    <div className="space-y-4">
      {dialog}
      {r.isDemo && <Callout tone="warn">{DEMO_LABEL}</Callout>}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">
            Hợp đồng <code className="text-sm">{r.id}</code> — {customerLabel(db.get('customer', r.customerId), r.customerId)}
          </h2>
          <SaveIndicator state={ed.state} onResolve={ed.resolve} />
        </div>
        <div className="flex gap-1.5">
          <Button size="sm" variant="destructive" onClick={() => void remove()}>
            <Trash2 /> Xoá…
          </Button>
          <Button size="sm" variant="ghost" onClick={onClose} aria-label="Đóng">
            <X />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label="Phí sau giảm trừ" value={money(a.signedNet)} tone={miss(a.signedNet)} />
        <Stat label="Doanh thu ghi nhận" value={money(a.recognized)} tone={miss(a.recognized)} />
        <Stat label="Tiền thực thu" value={money(a.collected)} hint={a.usesInstallments ? 'từ lịch thanh toán' : 'ô tổng'} tone={miss(a.collected)} />
        <Stat label="Công nợ" value={money(a.outstanding)} hint={a.collectionRate != null ? `tỷ lệ thu ${pct(a.collectionRate)}` : undefined} tone={miss(a.outstanding)} />
        <Stat label="Đóng góp trước thu hút" value={money(a.contributionBeforeAcq)} hint={`cơ sở: ${REVENUE_BASIS[basis] ?? basis}`} tone={miss(a.contributionBeforeAcq)} />
        <Stat label="Đóng góp sau thu hút" value={money(a.contributionAfterAcq)} tone={a.contributionAfterAcq === null ? 'warn' : a.contributionAfterAcq >= 0 ? 'good' : 'warn'} />
      </div>
      {a.missing.length > 0 && <Callout tone="warn">Thiếu dữ liệu: {a.missing.map((m) => m.label).join(', ')}. Hệ thống KHÔNG thay bằng 0 — không có khoản nào thì nhập 0.</Callout>}
      <Callout tone="info">
        <b>Đóng góp trước thu hút</b> = doanh thu (theo cơ sở đo đã chọn ở Cài đặt) − chi phí tư vấn – triển khai trực tiếp − chi phí phục vụ bổ sung. <b>Sau thu hút</b> = trước thu hút − chi phí Marketing − chi phí Sales phân bổ.
      </Callout>
      <Section title="Thông tin hợp đồng">
        <FieldForm kind="contract" record={r} fields={CONTRACT_FIELDS} onChange={ed.set} disabled={ed.readOnly} />
      </Section>
      <Section
        title={`Lịch thanh toán (${inst.length} đợt)`}
        actions={
          <Button size="xs" variant="outline" onClick={() => setInst([...inst, newInstallment(inst.length + 1, uid('inst'))])}>
            <Plus /> Đợt
          </Button>
        }
      >
        <p className="mb-2 text-xs text-muted-foreground">Có lịch thanh toán thì “Tiền đến hạn / thực thu” và KPI theo kỳ tính theo ngày ở đây; ô tổng trên hợp đồng bị bỏ qua.</p>
        {inst.length > 0 && (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Đợt</TableHead>
                  <TableHead>Hạn</TableHead>
                  <TableHead>Phải thu</TableHead>
                  <TableHead>Ngày thu</TableHead>
                  <TableHead>Đã thu</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {inst.map((x, i) => (
                  <TableRow key={x.id}>
                    <TableCell>
                      <Input className="h-8 min-w-24" value={x.label} onChange={(e) => upd(i, { label: e.target.value })} />
                    </TableCell>
                    <TableCell>
                      <Input className="h-8" type="date" value={x.dueDate} onChange={(e) => upd(i, { dueDate: e.target.value })} />
                    </TableCell>
                    <TableCell className="min-w-32">
                      <FieldInput field={MONEY_FIELD} kind="contract" record={{ ...r, v: x.amountDue }} onChange={(_k, v) => upd(i, { amountDue: v as number | null })} />
                    </TableCell>
                    <TableCell>
                      <Input className="h-8" type="date" value={x.paidDate} onChange={(e) => upd(i, { paidDate: e.target.value })} />
                    </TableCell>
                    <TableCell className="min-w-32">
                      <FieldInput field={MONEY_FIELD} kind="contract" record={{ ...r, v: x.amountPaid }} onChange={(_k, v) => upd(i, { amountPaid: v as number | null })} />
                    </TableCell>
                    <TableCell>
                      <Button size="xs" variant="ghost" aria-label="Bỏ đợt" onClick={() => setInst(inst.filter((_, j) => j !== i))}>
                        <X />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Section>
    </div>
  )
}
