import { useState } from 'react'
import { Plus, Search, Trash2, Upload } from 'lucide-react'
import { type KtCategory, type KtDirection, type KtTransactionInput } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { keToanI18n } from '@/i18n/ke-toan'
import { useLocale } from '@/lib/i18n'
import { useKtLabels } from './labels'
import { errMsg, useAddTransaction, useDeleteTransaction, usePatchTransaction, useKtTransactions } from './ke-toan-api'
import { dmy, numFmt, vndFull, vndShort } from './format'
import { BlockSkeleton, Chip, EmptyState, Panel } from './parts'
import { ImportDialog, ImportHistory } from './import-flow'

const PAGE = 50

function CategorySelect({ value, onChange, direction, id }: { value: string; onChange: (v: KtCategory) => void; direction?: KtDirection; id?: string }) {
  const labels = useKtLabels()
  const opts = labels.categories.filter((c) => !direction || c.direction === direction || c.direction === 'both')
  return (
    <Select value={value} onValueChange={(v) => onChange(v as KtCategory)}>
      <SelectTrigger id={id} size="sm" className="h-8 w-full min-w-36"><SelectValue /></SelectTrigger>
      <SelectContent>{opts.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}</SelectContent>
    </Select>
  )
}

const today = () => new Date().toISOString().slice(0, 10)
const EMPTY: KtTransactionInput = { date: today(), direction: 'chi', amountVnd: 0, category: 'chi-khac', counterparty: '', description: '', docNo: '', account: '' }

function AddDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = keToanI18n.useT()
  const add = useAddTransaction()
  const [f, setF] = useState<KtTransactionInput>(EMPTY)
  const set = <K extends keyof KtTransactionInput>(k: K, v: KtTransactionInput[K]) => setF((p) => ({ ...p, [k]: v }))
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('ledger.addDialogTitle')}</DialogTitle>
          <DialogDescription>{t('ledger.addDialogDesc')}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1.5"><Label htmlFor="tx-date">{t('ledger.field.date')}</Label><Input id="tx-date" type="date" value={f.date} onChange={(e) => set('date', e.target.value)} /></div>
          <div className="grid gap-1.5">
            <Label htmlFor="tx-dir">{t('ledger.field.type')}</Label>
            <Select value={f.direction} onValueChange={(v) => setF((p) => ({ ...p, direction: v as KtDirection, category: v === 'thu' ? 'doanh-thu' : 'chi-khac' }))}>
              <SelectTrigger id="tx-dir"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="thu">{t('ledger.field.income')}</SelectItem><SelectItem value="chi">{t('ledger.field.expense')}</SelectItem></SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5"><Label htmlFor="tx-amt">{t('ledger.field.amount')}</Label><Input id="tx-amt" inputMode="numeric" value={f.amountVnd ? String(f.amountVnd) : ''} onChange={(e) => set('amountVnd', Number(e.target.value.replace(/\D/g, '')) || 0)} placeholder="0" /></div>
          <div className="grid gap-1.5"><Label htmlFor="tx-cat">{t('ledger.field.category')}</Label><CategorySelect id="tx-cat" value={f.category} direction={f.direction} onChange={(v) => set('category', v)} /></div>
          <div className="col-span-2 grid gap-1.5"><Label htmlFor="tx-cp">{t('ledger.field.counterparty')}</Label><Input id="tx-cp" value={f.counterparty} onChange={(e) => set('counterparty', e.target.value)} /></div>
          <div className="col-span-2 grid gap-1.5"><Label htmlFor="tx-desc">{t('ledger.field.description')}</Label><Input id="tx-desc" value={f.description} onChange={(e) => set('description', e.target.value)} /></div>
          <div className="grid gap-1.5"><Label htmlFor="tx-doc">{t('ledger.field.docNo')}</Label><Input id="tx-doc" value={f.docNo} onChange={(e) => set('docNo', e.target.value)} /></div>
          <div className="grid gap-1.5"><Label htmlFor="tx-acc">{t('ledger.field.account')}</Label><Input id="tx-acc" value={f.account} onChange={(e) => set('account', e.target.value)} placeholder={t('ledger.field.accountPlaceholder')} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('ledger.cancel')}</Button>
          <Button disabled={!f.date || f.amountVnd <= 0 || add.isPending} onClick={() => add.mutate(f, { onSuccess: () => { setF({ ...EMPTY, date: f.date }); onClose() } })}>{t('ledger.add')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function LedgerTab() {
  const t = keToanI18n.useT()
  const locale = useLocale()
  const labels = useKtLabels()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [direction, setDirection] = useState<'all' | KtDirection>('all')
  const [category, setCategory] = useState<'all' | KtCategory>('all')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(0)
  const [adding, setAdding] = useState(false)
  const [importing, setImporting] = useState(false)
  const list = useKtTransactions({ from: from || undefined, to: to || undefined, direction: direction === 'all' ? undefined : direction, category: category === 'all' ? undefined : category, q: q || undefined, limit: PAGE, offset: page * PAGE })
  const patch = usePatchTransaction()
  const del = useDeleteTransaction()
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { setPage(0); fn(v) }
  const d = list.data
  const pages = d ? Math.ceil(d.total / PAGE) : 0

  return (
    <div className="grid w-full gap-4">
      <Panel
        title={t('ledger.title')}
        hint={t('ledger.hint')}
        action={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setImporting(true)}><Upload className="size-4" /> {t('ledger.importFile')}</Button>
            <Button size="sm" onClick={() => setAdding(true)}><Plus className="size-4" /> {t('ledger.addEntry')}</Button>
          </div>
        }
      >
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
          <div className="grid gap-1"><Label htmlFor="lf-from" className="text-xs">{t('ledger.filter.from')}</Label><Input id="lf-from" type="date" value={from} onChange={(e) => reset(setFrom)(e.target.value)} /></div>
          <div className="grid gap-1"><Label htmlFor="lf-to" className="text-xs">{t('ledger.filter.to')}</Label><Input id="lf-to" type="date" value={to} onChange={(e) => reset(setTo)(e.target.value)} /></div>
          <div className="grid gap-1">
            <Label htmlFor="lf-dir" className="text-xs">{t('ledger.field.type')}</Label>
            <Select value={direction} onValueChange={(v) => reset(setDirection)(v as 'all' | KtDirection)}>
              <SelectTrigger id="lf-dir"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">{t('ledger.filter.all')}</SelectItem><SelectItem value="thu">{t('ledger.field.income')}</SelectItem><SelectItem value="chi">{t('ledger.field.expense')}</SelectItem></SelectContent>
            </Select>
          </div>
          <div className="grid gap-1">
            <Label htmlFor="lf-cat" className="text-xs">{t('ledger.field.category')}</Label>
            <Select value={category} onValueChange={(v) => reset(setCategory)(v as 'all' | KtCategory)}>
              <SelectTrigger id="lf-cat"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">{t('ledger.filter.all')}</SelectItem>{labels.categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="relative grid gap-1 sm:col-span-2">
            <Label htmlFor="lf-q" className="text-xs">{t('ledger.filter.search')}</Label>
            <Search className="pointer-events-none absolute bottom-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input id="lf-q" className="pl-8" placeholder={t('ledger.filter.searchPlaceholder')} value={q} onChange={(e) => reset(setQ)(e.target.value)} />
          </div>
        </div>

        {d ? (
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <span>{t('ledger.totalIncome')} <b className="text-emerald-600 tabular-nums dark:text-emerald-400">{vndShort(d.sumThuVnd, locale)}</b></span>
            <span>{t('ledger.totalExpenses')} <b className="text-rose-600 tabular-nums dark:text-rose-400">{vndShort(d.sumChiVnd, locale)}</b></span>
            <span className="text-muted-foreground">{t('ledger.entriesCount', { count: numFmt(d.total, 0, locale) })}</span>
          </div>
        ) : null}

        {list.isLoading ? (
          <BlockSkeleton className="h-64" />
        ) : list.isError ? (
          <EmptyState title={t('ledger.loadError')} body={errMsg(list.error)} />
        ) : !d?.items.length ? (
          <EmptyState title={t('ledger.emptyTitle')} body={t('ledger.emptyBody')} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('ledger.col.date')}</TableHead><TableHead>{t('ledger.col.description')}</TableHead><TableHead className="text-right">{t('ledger.col.amount')}</TableHead><TableHead>{t('ledger.col.category')}</TableHead><TableHead>{t('ledger.col.source')}</TableHead><TableHead><span className="sr-only">{t('ledger.col.delete')}</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="whitespace-nowrap text-xs tabular-nums">{dmy(item.date, locale)}</TableCell>
                    <TableCell className="max-w-72">
                      <p className="truncate text-sm">{item.description || item.counterparty || '—'}</p>
                      <p className="truncate text-xs text-muted-foreground">{[item.counterparty, item.docNo, item.account && t('ledger.acctPrefix', { account: item.account })].filter(Boolean).join(' · ')}</p>
                    </TableCell>
                    <TableCell className={`whitespace-nowrap text-right font-medium tabular-nums ${item.direction === 'thu' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`} title={vndFull(item.amountVnd, locale)}>
                      {item.direction === 'thu' ? '+' : '-'}{vndFull(item.amountVnd, locale)}
                    </TableCell>
                    <TableCell className="min-w-44"><CategorySelect value={item.category} direction={item.direction} onChange={(c) => patch.mutate({ id: item.id, patch: { category: c } })} /></TableCell>
                    <TableCell>
                      <Chip className="bg-muted">{labels.txSource[item.source]}</Chip>
                      {item.crmPaymentId ? <Chip className="ml-1 bg-sky-500/12 text-sky-700 dark:text-sky-300">{t('ledger.crmMatched')}</Chip> : null}
                    </TableCell>
                    <TableCell>
                      <Button size="icon" variant="ghost" className="size-8 text-muted-foreground hover:text-destructive" aria-label={t('ledger.deleteAria', { category: labels.category[item.category], date: dmy(item.date, locale) })} disabled={del.isPending} onClick={() => confirm(t('ledger.deleteConfirm')) && del.mutate(item.id)}><Trash2 className="size-4" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {pages > 1 ? (
          <div className="flex items-center justify-end gap-2 text-xs">
            <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>{t('ledger.prev')}</Button>
            <span className="tabular-nums">{page + 1} / {pages}</span>
            <Button size="sm" variant="outline" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>{t('ledger.next')}</Button>
          </div>
        ) : null}
      </Panel>
      <ImportHistory />
      <AddDialog open={adding} onClose={() => setAdding(false)} />
      <ImportDialog open={importing} onClose={() => setImporting(false)} />
    </div>
  )
}
