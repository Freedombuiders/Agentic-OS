// Contracts tab & thanh toán: danh sách hợp đồng + công nợ.
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { CRM_CONTRACT_SUB_ALIASES, useAliasedParam } from '@/lib/tab-alias'
import { Plus, Search } from 'lucide-react'
import { CRM_CONTRACT_STATUSES, type CrmContract, type CrmContractStatus } from '@aios/shared'
import { useLocale } from '@/lib/i18n'
import { crmI18n } from '@/i18n/crm'
import { contractStatusLabel } from '../../lib/labels'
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
  const t = crmI18n.useT()
  const locale = useLocale()
  const [params, setParams] = useSearchParams()
  const subRaw = useAliasedParam('sub', CRM_CONTRACT_SUB_ALIASES)
  const sub = subRaw === 'receivables' ? 'receivables' : 'contracts'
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
          <Stat label={t('contracts.stat.signed')} value={money(signed, '0 ₫', locale)} />
          <Stat label={t('contracts.stat.collected')} value={money(paid, '0 ₫', locale)} tone="good" />
          <Stat label={t('contracts.stat.outstanding')} value={money(receivable, '0 ₫', locale)} tone={receivable > 0 ? 'warn' : undefined} />
          <Stat label={t('contracts.stat.overdue')} value={overdueCount} tone={overdueCount > 0 ? 'bad' : undefined} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tabs value={sub} onValueChange={(v) => setParam('sub', v === 'receivables' ? v : null)}>
            <TabsList>
              <TabsTrigger value="contracts">{t('contracts.tab.contracts')}</TabsTrigger>
              <TabsTrigger value="receivables">{t('contracts.tab.receivables')}</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button onClick={() => setCreating(true)}><Plus className="size-4" /> {t('contracts.addBtn')}</Button>
        </div>
      </div>

      {sub === 'receivables' ? (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
          <DebtsPane />
        </div>
      ) : (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <div className="relative min-w-40 flex-1 sm:max-w-xs">
              <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input className="pl-8" placeholder={t('contracts.searchPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('contracts.allStatuses')}</SelectItem>
                {CRM_CONTRACT_STATUSES.map((s) => <SelectItem key={s} value={s}>{contractStatusLabel(s, locale)}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button variant={overdue ? 'secondary' : 'outline'} onClick={() => setOverdue((v) => !v)}>{t('contracts.hasOverdue')}</Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
            {list.isLoading ? (
              <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
            ) : items.length === 0 ? (
              <Empty action={<Button size="sm" onClick={() => setCreating(true)}>{t('contracts.addContract')}</Button>}>{t('contracts.empty')}</Empty>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('contracts.col.code')}</TableHead><TableHead>{t('field.title')}</TableHead><TableHead>{t('pipeline.col.contactCompany')}</TableHead><TableHead>{t('contracts.col.signed')}</TableHead>
                      <TableHead className="text-right">{t('field.value')}</TableHead><TableHead className="text-right">{t('contracts.col.collected')}</TableHead><TableHead className="text-right">{t('contracts.col.remaining')}</TableHead><TableHead>{t('field.status')}</TableHead>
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
  const t = crmI18n.useT()
  const locale = useLocale()
  return (
    <TableRow className="cursor-pointer" onClick={onOpen}>
      <TableCell className="font-mono text-xs">{c.code}</TableCell>
      <TableCell className="font-medium">{c.title}</TableCell>
      <TableCell>{[c.contactName, c.companyName].filter(Boolean).join(' · ')}</TableCell>
      <TableCell>{dateVi(c.signedAt, locale)}</TableCell>
      <TableCell className="text-right tabular-nums">{money(c.valueVnd, '—', locale)}</TableCell>
      <TableCell className="text-right tabular-nums">{money(c.paidVnd, '0 ₫', locale)}</TableCell>
      <TableCell className={cn('text-right tabular-nums', c.overduePayments > 0 && 'font-medium text-destructive')}>
        {money(c.remainingVnd, '—', locale)}
        {c.overduePayments > 0 && (
          <span className="block text-[11px]">
            {t(c.overduePayments === 1 ? 'linked.overdueOne' : 'linked.overdueMany', { count: c.overduePayments })}
          </span>
        )}
      </TableCell>
      <TableCell><Badge variant={TONE[c.status]}>{contractStatusLabel(c.status, locale)}</Badge></TableCell>
    </TableRow>
  )
}
