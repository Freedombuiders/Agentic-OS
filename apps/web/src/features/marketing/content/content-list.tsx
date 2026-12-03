import { useEffect, useState } from 'react'
import { Loader2, Search } from 'lucide-react'
import { CONTENT_STATUS_LABELS, CONTENT_STATUSES, type ContentItem, type ContentStatus, type ContentTaxonomy } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ErrorCard } from '../mkt-common'
import { fmtEr, fmtInt, fmtShort, label, useContentList, useMcpLink, useTaxonomy } from './content-api'
import { useMcpConnect } from './use-mcp-connect'
import { ContentSheet } from './content-sheet'

const ALL = '__all'
const STATUS_TONE: Record<ContentStatus, 'default' | 'secondary' | 'outline'> = {
  draft: 'outline', ready: 'secondary', scheduled: 'secondary', published: 'default', discarded: 'outline',
}

function resultText(c: ContentItem): string {
  if (c.status === 'discarded') return '—'
  if (!c.result || c.result.reach == null && c.result.er == null) return c.status === 'published' ? 'Chưa đo' : 'Chưa đăng'
  return `${fmtInt(c.result.reach)} reach · ER ${fmtEr(c.result.er)}${c.result.moc ? ` (${c.result.moc})` : ''}`
}

function useDebounced(v: string, ms = 350) {
  const [d, setD] = useState(v)
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t) }, [v, ms])
  return d
}

const opts = (m: Record<string, string> | undefined) => Object.entries(m ?? {})

function Empty() {
  const link = useMcpLink()
  const { connect, pending } = useMcpConnect()
  return (
    <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
      <p>Chưa có nội dung nào. Bot GenBot tạo nội dung qua công cụ <code>content_create</code> của MCP, kèm hook và loại kịch bản.</p>
      {link.data && !link.data.registered && (
        <Button className="mt-3 h-9" disabled={pending} onClick={connect}>{pending && <Loader2 className="animate-spin" />}Kết nối GenBot</Button>
      )}
    </div>
  )
}

function Badges({ c }: { c: ContentItem }) {
  return (
    <>
      <Badge variant={STATUS_TONE[c.status]}>{CONTENT_STATUS_LABELS[c.status]}</Badge>
      {c.unknownCodes.length > 0 && (
        <Badge variant="outline" className="border-amber-500/60 text-amber-700 dark:text-amber-400" title={`Mã lạ: ${c.unknownCodes.join(', ')}`}>Mã lạ</Badge>
      )}
    </>
  )
}

export function ContentListTab() {
  const [status, setStatus] = useState(ALL)
  const [scriptType, setScriptType] = useState(ALL)
  const [hookType, setHookType] = useState(ALL)
  const [text, setText] = useState('')
  const q = useDebounced(text.trim())
  const [openId, setOpenId] = useState<string | null>(null)
  const tax = useTaxonomy()
  const t: ContentTaxonomy | undefined = tax.data
  const list = useContentList({
    status: status === ALL ? undefined : status, scriptType: scriptType === ALL ? undefined : scriptType,
    hookType: hookType === ALL ? undefined : hookType, q: q || undefined, limit: 100,
  })
  const items = list.data ?? []
  const open = items.find((i) => i.id === openId) ?? null
  const sel = (v: string, set: (s: string) => void, name: string, all: string, o: [string, string][]) => (
    <Select value={v} onValueChange={set}>
      <SelectTrigger className="h-9 w-full sm:w-44" aria-label={name}><SelectValue placeholder={name} /></SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{all}</SelectItem>
        {o.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
      </SelectContent>
    </Select>
  )

  return (
    <div className="space-y-3 pb-6">
      <div className="flex flex-wrap gap-2">
        {sel(status, setStatus, 'Trạng thái', 'Mọi trạng thái', CONTENT_STATUSES.map((s) => [s, CONTENT_STATUS_LABELS[s]]))}
        {sel(scriptType, setScriptType, 'Loại kịch bản', 'Mọi loại kịch bản', opts(t?.scriptTypes))}
        {sel(hookType, setHookType, 'Kiểu hook', 'Mọi kiểu hook', opts(t?.hookTypes))}
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input className="h-9 pl-8" value={text} onChange={(e) => setText(e.target.value)} placeholder="Tìm tiêu đề, hook" aria-label="Tìm nội dung" />
        </div>
      </div>

      {list.isPending ? <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        : list.isError ? <ErrorCard error={list.error} onRetry={() => void list.refetch()} />
        : !items.length ? (text || status !== ALL || scriptType !== ALL || hookType !== ALL
          ? <p className="py-8 text-center text-sm text-muted-foreground">Không có nội dung khớp bộ lọc.</p> : <Empty />)
        : (
          <>
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tiêu đề</TableHead><TableHead>Trạng thái</TableHead><TableHead>Loại kịch bản</TableHead><TableHead>Kiểu hook</TableHead>
                    <TableHead>Trụ cột</TableHead><TableHead>Kênh</TableHead><TableHead>Tạo bởi</TableHead><TableHead>Ngày</TableHead><TableHead>Kết quả</TableHead>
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
                      <TableCell>{label(t?.scriptTypes, c.intent.scriptType)}</TableCell>
                      <TableCell>{label(t?.hookTypes, c.intent.hookType)}</TableCell>
                      <TableCell>{c.intent.pillar ? label(t?.pillars, String(c.intent.pillar)) : '—'}</TableCell>
                      <TableCell className="max-w-32 truncate">{c.channels.join(', ') || '—'}</TableCell>
                      <TableCell>{c.createdBy.replace(/^bot:/, 'Bot ')}</TableCell>
                      <TableCell className="whitespace-nowrap">{fmtShort(c.publishedAt ?? c.createdAt)}</TableCell>
                      <TableCell className="whitespace-nowrap">{resultText(c)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="space-y-2 md:hidden">
              {items.map((c) => (
                <button key={c.id} type="button" onClick={() => setOpenId(c.id)} className="w-full space-y-1.5 rounded-md border p-3 text-left">
                  <p className="font-medium">{c.title}</p>
                  {c.intent.hook && <p className="truncate text-xs text-muted-foreground">{c.intent.hook}</p>}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <Badges c={c} />
                    <span>{label(t?.scriptTypes, c.intent.scriptType)}</span>
                    <span>{fmtShort(c.publishedAt ?? c.createdAt)}</span>
                  </div>
                  <p className="text-xs">{resultText(c)}</p>
                </button>
              ))}
            </div>
          </>
        )}
      <ContentSheet item={open} taxonomy={t} onClose={() => setOpenId(null)} />
    </div>
  )
}
