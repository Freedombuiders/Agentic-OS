import { QuickFilter } from '@/components/quick-filter'
// Tab "Company": danh sách + chi tiết (id=).
import { useDeferredValue, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react'
import { crmI18n } from '@/i18n/crm'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { crmApi, useCompanies, useCrmMutation, useCrmSettings } from '../../crm-api'
import { OwnerPicker } from '../../shared'
import { Empty, SplitView } from '../../ui/common'
import { CompanyDetail } from './company-detail'

const PAGE = 30

export function CompaniesScreen() {
  const t = crmI18n.useT()
  const [params, setParams] = useSearchParams()
  const id = Number(params.get('id')) || null
  const { settings } = useCrmSettings()
  const [q, setQ] = useState('')
  const [owner, setOwner] = useState('')
  const [tag, setTag] = useState('')
  const [deleted, setDeleted] = useState(false)
  const [page, setPage] = useState(0)
  const [adding, setAdding] = useState(false)
  const dq = useDeferredValue(q.trim())
  const list = useCompanies({ q: dq || undefined, owner: owner || undefined, tag: tag || undefined, deleted: deleted || undefined, limit: PAGE, offset: page * PAGE })
  const total = list.data?.total ?? 0
  const open = (cid: number | null) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (cid) n.set('id', String(cid))
      else n.delete('id')
      return n
    })
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setPage(0)
  }
  const owners = [...new Set([settings.userName, ...settings.owners].filter(Boolean))]
  const compact = !!id

  const listPane = (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="shrink-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-48 flex-1">
            <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input className="pl-8" placeholder={t('companies.searchPlaceholder')} value={q} onChange={(e) => reset(setQ)(e.target.value)} />
          </div>
          <Button onClick={() => setAdding(true)}>
            <Plus /> {t('companies.add')}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <QuickFilter compact value={owner} onChange={reset(setOwner)} emptyLabel={t('contacts.allOwners')} options={owners.map((s) => ({ value: s, label: s }))} />
          <QuickFilter compact value={tag} onChange={reset(setTag)} emptyLabel={t('contacts.allTags')} options={settings.tags.map((s) => ({ value: s, label: s }))} />
          <QuickFilter compact value={deleted ? 'deleted' : ''} onChange={(v) => reset(setDeleted)(v === 'deleted')} emptyLabel={t('common.active')} options={[{ value: 'deleted', label: t('common.deleted') }]} />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
        {list.isLoading ? (
          <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
        ) : list.isError ? (
          <Empty>{t('companies.loadError', { error: list.error instanceof Error ? list.error.message : t('common.unknownError') })}</Empty>
        ) : !list.data?.items.length ? (
          <Empty>{deleted ? t('companies.emptyDeleted') : dq || owner || tag ? t('companies.emptyFiltered') : t('companies.empty')}</Empty>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('field.company')}</TableHead>
                  {!compact && <TableHead>{t('field.taxIdShort')}</TableHead>}
                  {!compact && <TableHead>{t('field.industry')}</TableHead>}
                  {!compact && <TableHead>{t('field.size')}</TableHead>}
                  <TableHead className="text-right">{t('companies.col.contacts')}</TableHead>
                  {!compact && <TableHead>{t('field.ownerShort')}</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.data.items.map((c) => (
                  <TableRow key={c.id} onClick={() => open(c.id)} data-state={c.id === id ? 'selected' : undefined} className="cursor-pointer">
                    <TableCell>
                      <p className="font-medium">{c.name}</p>
                      {c.tags.length > 0 && (
                        <div className="mt-0.5 flex flex-wrap gap-1">
                          {c.tags.slice(0, 3).map((tg) => (
                            <Badge key={tg} variant="outline">
                              {tg}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </TableCell>
                    {!compact && <TableCell>{c.taxCode}</TableCell>}
                    {!compact && <TableCell>{c.industry}</TableCell>}
                    {!compact && <TableCell>{c.size}</TableCell>}
                    <TableCell className="text-right tabular-nums">{c.contactCount ?? 0}</TableCell>
                    {!compact && <TableCell>{c.owner}</TableCell>}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
      {total > PAGE && (
        <div className="flex shrink-0 items-center justify-between pb-3 text-xs text-muted-foreground">
          <span>{t('companies.pagination', { from: page * PAGE + 1, to: Math.min(total, (page + 1) * PAGE), total })}</span>
          <div className="flex gap-1">
            <Button variant="outline" size="icon-sm" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label={t('common.prevPage')}>
              <ChevronLeft />
            </Button>
            <Button variant="outline" size="icon-sm" disabled={(page + 1) * PAGE >= total} onClick={() => setPage(page + 1)} aria-label={t('common.nextPage')}>
              <ChevronRight />
            </Button>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <>
      <SplitView list={listPane} detail={id ? <CompanyDetail key={id} id={id} onOpen={open} /> : undefined} />
      <AddCompany open={adding} onOpenChange={setAdding} onCreated={open} />
    </>
  )
}

function AddCompany({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (id: number) => void }) {
  const t = crmI18n.useT()
  const { settings } = useCrmSettings()
  const [f, setF] = useState({ name: '', taxCode: '', industry: '', size: '', phone: '', owner: settings.userName })
  const create = useCrmMutation(crmApi.createCompany, { success: t('companies.added') })
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }))
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('companies.add')}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs">{t('field.companyNameRequired')}</Label>
            <Input autoFocus value={f.name} onChange={(e) => set('name', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">{t('field.taxId')}</Label>
            <Input value={f.taxCode} onChange={(e) => set('taxCode', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">{t('field.phone')}</Label>
            <Input value={f.phone} onChange={(e) => set('phone', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">{t('field.industry')}</Label>
            <Input value={f.industry} onChange={(e) => set('industry', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">{t('field.size')}</Label>
            <Input value={f.size} onChange={(e) => set('size', e.target.value)} placeholder={t('companies.sizePlaceholder')} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs">{t('field.owner')}</Label>
            <OwnerPicker value={f.owner} onChange={(v) => set('owner', v)} placeholder="" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            disabled={!f.name.trim() || create.isPending}
            onClick={() =>
              create.mutate([{ ...f, name: f.name.trim() }], {
                onSuccess: (c) => {
                  setF({ name: '', taxCode: '', industry: '', size: '', phone: '', owner: settings.userName })
                  onOpenChange(false)
                  onCreated(c.id)
                },
              })
            }
          >
            {t('companies.add')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
