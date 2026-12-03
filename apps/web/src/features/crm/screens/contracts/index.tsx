// Tab Hợp đồng & thanh toán: danh sách hợp đồng + công nợ.
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Plus, Search } from 'lucide-react'
import { CRM_CONTRACT_STATUSES, CRM_CONTRACT_STATUS_LABEL, type CrmContract, type CrmContractStatus } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { useContracts } from '../../crm-api'
import { dateVi, money } from '../../lib/format'
import { Empty, Stat } from '../../ui/common'
import { ContractSheet } from './contract-sheet'
import { DebtsPane } from './debts'

const TONE: Record<CrmContractStatus, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  nhap: 'outline', 'da-ky': 'default', 'dang-thuc-hien': 'secondary', 'hoan-thanh': 'secondary', huy: 'destructive',
}

export function ContractsScreen() {
  const [params, setParams] = useSearchParams()
  const sub = params.get('sub') === 'cong-no' ? 'cong-no' : 'hop-dong'
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [overdue, setOverdue] = useState(false)
  const [creating, setCreating] = useState(false)
  const list = useContracts({ q: q.trim() || undefined, status: status === 'all' ? undefined : status, overdue })
  const all = useContracts({})
  const items = list.data?.items ?? []

  const counted = (all.data?.items ?? []).filter((c) => c.status !== 'huy' && c.status !== 'nhap')
  const signed = counted.reduce((s, c) => s + Math.max(0, (c.valueVnd ?? 0) - c.discountVnd), 0)
  const paid = counted.reduce((s, c) => s + c.paidVnd, 0)
  const receivable = counted.reduce((s, c) => s + Math.max(0, c.remainingVnd ?? 0), 0)
  const overdueCount = counted.reduce((s, c) => s + c.overduePayments, 0)

  const openId = Number(params.get('id')) || null
  const opened = (all.data?.items ?? []).find((c) => c.id === openId) ?? items.find((c) => c.id === openId) ?? null
  const setParam = (k: string, v: string | null) =>
    setParams((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n })

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="shrink-0 space-y-3">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Stat label="Tổng giá trị đã ký" value={money(signed, '0 ₫')} />
          <Stat label="Đã thu" value={money(paid, '0 ₫')} tone="good" />
          <Stat label="Còn phải thu" value={money(receivable, '0 ₫')} tone={receivable > 0 ? 'warn' : undefined} />
          <Stat label="Đợt quá hạn" value={overdueCount} tone={overdueCount > 0 ? 'bad' : undefined} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tabs value={sub} onValueChange={(v) => setParam('sub', v === 'cong-no' ? v : null)}>
            <TabsList>
              <TabsTrigger value="hop-dong">Hợp đồng</TabsTrigger>
              <TabsTrigger value="cong-no">Công nợ</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button onClick={() => setCreating(true)}><Plus className="size-4" /> Hợp đồng</Button>
        </div>
      </div>

      {sub === 'cong-no' ? (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
          <DebtsPane />
        </div>
      ) : (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <div className="relative min-w-40 flex-1 sm:max-w-xs">
              <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input className="pl-8" placeholder="Tìm mã, tiêu đề, khách…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Mọi trạng thái</SelectItem>
                {CRM_CONTRACT_STATUSES.map((s) => <SelectItem key={s} value={s}>{CRM_CONTRACT_STATUS_LABEL[s]}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button variant={overdue ? 'secondary' : 'outline'} onClick={() => setOverdue((v) => !v)}>Có đợt quá hạn</Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
            {list.isLoading ? (
              <p className="text-sm text-muted-foreground">Đang tải…</p>
            ) : items.length === 0 ? (
              <Empty action={<Button size="sm" onClick={() => setCreating(true)}>Thêm hợp đồng</Button>}>Chưa có hợp đồng nào khớp.</Empty>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Mã</TableHead><TableHead>Tiêu đề</TableHead><TableHead>Khách / công ty</TableHead><TableHead>Ngày ký</TableHead>
                      <TableHead className="text-right">Giá trị</TableHead><TableHead className="text-right">Đã thu</TableHead><TableHead className="text-right">Còn lại</TableHead><TableHead>Trạng thái</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((c) => <Row key={c.id} c={c} onOpen={() => setParam('id', String(c.id))} />)}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </>
      )}

      <ContractSheet
        open={creating || !!opened}
        contract={creating ? null : opened}
        onClose={() => { setCreating(false); setParam('id', null) }}
        onCreated={(c) => { setCreating(false); setParam('id', String(c.id)) }}
      />
    </div>
  )
}

function Row({ c, onOpen }: { c: CrmContract; onOpen: () => void }) {
  return (
    <TableRow className="cursor-pointer" onClick={onOpen}>
      <TableCell className="font-mono text-xs">{c.code}</TableCell>
      <TableCell className="font-medium">{c.title}</TableCell>
      <TableCell>{[c.contactName, c.companyName].filter(Boolean).join(' · ')}</TableCell>
      <TableCell>{dateVi(c.signedAt)}</TableCell>
      <TableCell className="text-right tabular-nums">{money(c.valueVnd, '—')}</TableCell>
      <TableCell className="text-right tabular-nums">{money(c.paidVnd, '0 ₫')}</TableCell>
      <TableCell className={cn('text-right tabular-nums', c.overduePayments > 0 && 'font-medium text-destructive')}>
        {money(c.remainingVnd, '—')}
        {c.overduePayments > 0 && <span className="block text-[11px]">{c.overduePayments} đợt quá hạn</span>}
      </TableCell>
      <TableCell><Badge variant={TONE[c.status]}>{CRM_CONTRACT_STATUS_LABEL[c.status]}</Badge></TableCell>
    </TableRow>
  )
}
