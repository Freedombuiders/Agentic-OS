// Tab "Khách hàng": danh sách + hồ sơ 360° (id=) trong SplitView.
import { useDeferredValue, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react'
import { CRM_LIFECYCLES } from '@aios/shared'
import { useLocale } from '@/lib/i18n'
import { crmI18n } from '@/i18n/crm'
import { lifecycleLabel, sourceLabel } from '../../lib/labels'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { useContacts, useCrmSettings, type ContactQuery } from '../../crm-api'
import { dateVi, dateTimeVi, money, today } from '../../lib/format'
import { ContactCreateDialog, LifecycleBadge, OptionSelect } from '../../shared'
import { Empty, SplitView } from '../../ui/common'
import { ContactDetail } from './contact-detail'

const PAGE = 30

export function ContactsScreen() {
  const t = crmI18n.useT()
  const locale = useLocale()
  const [params, setParams] = useSearchParams()
  const id = Number(params.get('id')) || null
  const { settings } = useCrmSettings()
  const [q, setQ] = useState('')
  const [lifecycle, setLifecycle] = useState(() => params.get('lifecycle') ?? '')
  const [source, setSource] = useState(() => params.get('source') ?? '')
  const [pancake, setPancake] = useState(false)
  const [owner, setOwner] = useState(() => params.get('owner') ?? '')
  const [tag, setTag] = useState(() => params.get('tag') ?? '')
  const [sort, setSort] = useState<NonNullable<ContactQuery['sort']>>('updated')
  const [page, setPage] = useState(0)
  const [adding, setAdding] = useState(false)
  const dq = useDeferredValue(q.trim())

  const sorts = [
    { value: 'updated', label: t('contacts.sort.updated') },
    { value: 'lastActivity', label: t('contacts.sort.lastActivity') },
    { value: 'created', label: t('contacts.sort.created') },
    { value: 'name', label: t('contacts.sort.name') },
  ]

  const deleted = lifecycle === 'deleted'
  const list = useContacts({ q: dq || undefined, lifecycle: deleted ? undefined : lifecycle || undefined, deleted: deleted || undefined, source: source || undefined, pancake, owner: owner || undefined, tag: tag || undefined, sort, limit: PAGE, offset: page * PAGE })
  const total = list.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE))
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
  const t0 = today()

  const listPane = (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="shrink-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-48 flex-1">
            <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input className="pl-8" placeholder={t('contacts.searchPlaceholder')} value={q} onChange={(e) => reset(setQ)(e.target.value)} />
          </div>
          <Button variant={pancake ? 'secondary' : 'outline'} aria-pressed={pancake} title={t('pk.filter')} onClick={() => reset(setPancake)(!pancake)}>
            {pancake && '✓ '}Pancake
          </Button>
          <Button onClick={() => setAdding(true)}>
            <Plus /> {t('contacts.add')}
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
          <OptionSelect
            value={lifecycle}
            onChange={reset(setLifecycle)}
            emptyLabel={t('contacts.allLifecycles')}
            options={[...CRM_LIFECYCLES.map((l) => ({ value: l, label: lifecycleLabel(l, locale) })), { value: 'deleted', label: t('common.deleted') }]}
          />
          <OptionSelect
            value={source}
            onChange={reset(setSource)}
            emptyLabel={t('contacts.allSources')}
            options={[...new Set([...settings.sources, 'Pancake'])].map((s) => ({ value: s, label: sourceLabel(s, locale) }))}
          />
          <OptionSelect value={owner} onChange={reset(setOwner)} emptyLabel={t('contacts.allOwners')} options={owners.map((s) => ({ value: s, label: s }))} />
          <OptionSelect value={tag} onChange={reset(setTag)} emptyLabel={t('contacts.allTags')} options={settings.tags.map((s) => ({ value: s, label: s }))} />
          <OptionSelect value={sort} onChange={(v) => setSort(v as typeof sort)} options={sorts} />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
        {list.isLoading ? (
          <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
        ) : list.isError ? (
          <Empty>{t('contacts.loadError', { error: list.error instanceof Error ? list.error.message : t('common.unknownError') })}</Empty>
        ) : !list.data?.items.length ? (
          <Empty action={!deleted && !dq && !pancake ? <Button size="sm" onClick={() => setAdding(true)}>{t('contacts.addFirst')}</Button> : undefined}>
            {deleted ? t('contacts.emptyDeleted') : dq || lifecycle || source || owner || tag || pancake ? t('contacts.emptyFiltered') : t('contacts.empty')}
          </Empty>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('field.contact')}</TableHead>
                  {!compact && <TableHead>{t('field.phoneShort')}</TableHead>}
                  <TableHead>{t('field.lifecycle')}</TableHead>
                  {!compact && <TableHead>{t('field.sourceShort')}</TableHead>}
                  {!compact && <TableHead>{t('field.ownerShort')}</TableHead>}
                  {!compact && <TableHead>{t('field.tags')}</TableHead>}
                  {!compact && <TableHead>{t('contacts.col.lastActivity')}</TableHead>}
                  <TableHead>{t('contacts.col.nextTask')}</TableHead>
                  {!compact && <TableHead className="text-right">{t('contacts.col.contractValue')}</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.data.items.map((c) => {
                  const overdue = !!c.nextTaskDue && c.nextTaskDue.slice(0, 10) < t0
                  return (
                    <TableRow key={c.id} onClick={() => open(c.id)} data-state={c.id === id ? 'selected' : undefined} className="cursor-pointer">
                      <TableCell>
                        <p className="font-medium">{c.name}</p>
                        {(c.companyName || c.position) && <p className="text-xs text-muted-foreground">{[c.position, c.companyName].filter(Boolean).join(' · ')}</p>}
                      </TableCell>
                      {!compact && <TableCell className="whitespace-nowrap">{c.phone}</TableCell>}
                      <TableCell>
                        <LifecycleBadge lifecycle={c.lifecycle} />
                      </TableCell>
                      {!compact && <TableCell>{sourceLabel(c.source, locale)}</TableCell>}
                      {!compact && <TableCell>{c.owner}</TableCell>}
                      {!compact && (
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {c.tags.slice(0, 3).map((tg) => (
                              <Badge key={tg} variant="outline">
                                {tg}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                      )}
                      {!compact && <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{dateTimeVi(c.lastActivityAt, locale)}</TableCell>}
                      <TableCell className={cn('whitespace-nowrap text-xs', overdue && 'font-medium text-destructive')}>{c.nextTaskDue ? dateVi(c.nextTaskDue, locale) : ''}</TableCell>
                      {!compact && <TableCell className="text-right tabular-nums">{c.contractValue ? money(c.contractValue, undefined, locale) : ''}</TableCell>}
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {total > PAGE && (
        <div className="flex shrink-0 items-center justify-between pb-3 text-xs text-muted-foreground">
          <span>{t('contacts.pagination', { from: page * PAGE + 1, to: Math.min(total, (page + 1) * PAGE), total })}</span>
          <div className="flex gap-1">
            <Button variant="outline" size="icon-sm" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label={t('common.prevPage')}>
              <ChevronLeft />
            </Button>
            <Button variant="outline" size="icon-sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)} aria-label={t('common.nextPage')}>
              <ChevronRight />
            </Button>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <>
      <SplitView list={listPane} detail={id ? <ContactDetail key={id} id={id} onOpen={open} /> : undefined} />
      <ContactCreateDialog open={adding} onOpenChange={setAdding} onCreated={open} />
    </>
  )
}
