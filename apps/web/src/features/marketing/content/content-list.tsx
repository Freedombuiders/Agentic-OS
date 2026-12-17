import { intlLocale } from '@/lib/i18n'
import { DateFilter, useDateFilter } from '@/components/date-filter'
import { QuickFilter } from '@/components/quick-filter'
import { useEffect, useState } from 'react'
import { Loader2, Search } from 'lucide-react'
import { CONTENT_STATUSES, type ContentItem, type ContentStatus, type ContentTaxonomy } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { marketingI18n } from '@/i18n/marketing'
import { ErrorCard } from '../mkt-common'
import { contentStatusLabel, fmtEr, fmtInt, fmtShort, label, useContentList, useMcpLink, useTaxonomy } from './content-api'
import { useMcpConnect } from './use-mcp-connect'
import { ContentSheet } from './content-sheet'

const ALL = '__all'
const STATUS_TONE: Record<ContentStatus, 'default' | 'secondary' | 'outline'> = {
  draft: 'outline', ready: 'secondary', scheduled: 'secondary', published: 'default', discarded: 'outline',
}

function resultText(c: ContentItem, t: ReturnType<typeof marketingI18n.useT>): string {
  if (c.status === 'discarded') return '—'
  if (!c.result || c.result.reach == null && c.result.er == null) return c.status === 'published' ? t('content.result.notMeasured') : t('content.result.notPublished')
  return `${t('content.result.summary', { reach: fmtInt(c.result.reach), er: fmtEr(c.result.er) })}${c.result.moc ? ` (${c.result.moc})` : ''}`
}

function useDebounced(v: string, ms = 350) {
  const [d, setD] = useState(v)
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t) }, [v, ms])
  return d
}

const opts = (m: Record<string, string> | undefined) => Object.entries(m ?? {})

function Empty() {
  const t = marketingI18n.useT()
  const link = useMcpLink()
  const { connect, pending } = useMcpConnect()
  return (
    <div className="rounded-[14px] border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
      <p>{t('content.emptyBefore')}<code>content_create</code>{t('content.emptyAfter')}</p>
      {link.data && !link.data.registered && (
        <Button className="mt-3 h-9" disabled={pending} onClick={connect}>{pending && <Loader2 className="animate-spin" />}{t('content.connectGenbot')}</Button>
      )}
    </div>
  )
}

function Badges({ c }: { c: ContentItem }) {
  const t = marketingI18n.useT()
  return (
    <>
      <Badge variant={STATUS_TONE[c.status]}>{contentStatusLabel(c.status)}</Badge>
      {c.unknownCodes.length > 0 && (
        <Badge variant="outline" className="border-warn-border bg-warn text-warn-foreground" title={t('content.unknownCodeTitle', { codes: c.unknownCodes.join(', ') })}>{t('content.unknownCodeBadge')}</Badge>
      )}
    </>
  )
}

export function ContentListTab() {
  const t = marketingI18n.useT()
  const [status, setStatus] = useState(ALL)
  const [scriptType, setScriptType] = useState(ALL)
  const [hookType, setHookType] = useState(ALL)
  const [text, setText] = useState('')
  const q = useDebounced(text.trim())
  const [openId, setOpenId] = useState<string | null>(null)
  const tax = useTaxonomy()
  const taxonomy: ContentTaxonomy | undefined = tax.data
  const dates = useDateFilter()
  const list = useContentList({
    from: dates.from, to: dates.to,
    status: status === ALL ? undefined : status, scriptType: scriptType === ALL ? undefined : scriptType,
    hookType: hookType === ALL ? undefined : hookType, q: q || undefined, limit: 100,
  })
  const items = list.data ?? []
  const open = items.find((i) => i.id === openId) ?? null
  const sel = (v: string, set: (s: string) => void, name: string, all: string, o: [string, string][], compact = true) => (
    <QuickFilter value={v} onChange={set} label={name} compact={compact}
      options={[{ value: ALL, label: all },
        ...o.map(([k, l]) => ({ value: k, label: l }))]} />
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {sel(status, setStatus, t('content.filter.status'), t('posts.allStatuses'), CONTENT_STATUSES.map((s) => [s, contentStatusLabel(s)]), false)}
        {sel(scriptType, setScriptType, t('content.filter.scriptType'), t('content.filter.allScriptTypes'), opts(taxonomy?.scriptTypes))}
        {sel(hookType, setHookType, t('content.filter.hookType'), t('content.filter.allHookTypes'), opts(taxonomy?.hookTypes))}
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input className="h-9 pl-8" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('content.searchPlaceholder')} aria-label={t('content.searchAria')} />
        </div>
      </div>

      <DateFilter label={intlLocale().startsWith('vi') ? 'Ngày đăng / hẹn đăng' : 'Published / scheduled'} range={dates.range} onChange={dates.setRange} />
      {list.isPending ? <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        : list.isError ? <ErrorCard error={list.error} onRetry={() => void list.refetch()} />
        : !items.length ? (dates.range.days || text || status !== ALL || scriptType !== ALL || hookType !== ALL
          ? <p className="py-8 text-center text-sm text-muted-foreground">{t('content.emptyFiltered')}</p> : <Empty />)
        : (
          <>
            <div className="hidden overflow-hidden rounded-[14px] border bg-card shadow-xs md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('content.col.title')}</TableHead><TableHead>{t('content.col.status')}</TableHead><TableHead>{t('content.col.scriptType')}</TableHead><TableHead>{t('content.col.hookType')}</TableHead>
                    <TableHead>{t('content.col.pillar')}</TableHead><TableHead>{t('content.col.channels')}</TableHead><TableHead>{t('content.col.createdBy')}</TableHead><TableHead>{t('content.col.date')}</TableHead><TableHead>{t('content.col.result')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((c) => (
                    <TableRow key={c.id} className="cursor-pointer" tabIndex={0} onClick={() => setOpenId(c.id)} onKeyDown={(e) => { if (e.key === 'Enter') setOpenId(c.id) }}>
                      <TableCell className="max-w-64">
                        <p className="truncate font-medium">{c.title}</p>
                        {c.intent.hook && <p className="truncate text-xs text-muted-foreground">{c.intent.hook}</p>}
                      </TableCell>
                      <TableCell><div className="flex flex-wrap gap-1"><Badges c={c} /></div></TableCell>
                      <TableCell>{label(taxonomy?.scriptTypes, c.intent.scriptType)}</TableCell>
                      <TableCell>{label(taxonomy?.hookTypes, c.intent.hookType)}</TableCell>
                      <TableCell>{c.intent.pillar ? label(taxonomy?.pillars, String(c.intent.pillar)) : '—'}</TableCell>
                      <TableCell className="max-w-32 truncate">{c.channels.join(', ') || '—'}</TableCell>
                      <TableCell>{c.createdBy.replace(/^bot:/, 'Bot ')}</TableCell>
                      <TableCell className="whitespace-nowrap">{fmtShort(c.publishedAt ?? c.scheduledAt ?? c.createdAt)}</TableCell>
                      <TableCell className="whitespace-nowrap">{resultText(c, t)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="space-y-2 md:hidden">
              {items.map((c) => (
                <button key={c.id} type="button" onClick={() => setOpenId(c.id)} className="w-full space-y-1.5 rounded-[14px] border bg-card p-3 text-left shadow-xs">
                  <p className="font-medium">{c.title}</p>
                  {c.intent.hook && <p className="truncate text-xs text-muted-foreground">{c.intent.hook}</p>}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <Badges c={c} />
                    <span>{label(taxonomy?.scriptTypes, c.intent.scriptType)}</span>
                    <span>{fmtShort(c.publishedAt ?? c.scheduledAt ?? c.createdAt)}</span>
                  </div>
                  <p className="text-xs">{resultText(c, t)}</p>
                </button>
              ))}
            </div>
          </>
        )}
      <ContentSheet item={open} taxonomy={taxonomy} onClose={() => setOpenId(null)} />
    </div>
  )
}
