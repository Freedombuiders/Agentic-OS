import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { intlLocale, useLocale, type Locale } from '@/lib/i18n'
import { careI18n } from '@/i18n/care'
import { actionLabel, useActivity, type ActivityFilter } from './care-api'

const fmt = (at: string, locale: Locale) =>
  new Date(at.includes('T') ? at : at.replace(' ', 'T') + 'Z').toLocaleString(intlLocale(locale), { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })

export function ActivityTab() {
  const locale = useLocale()
  const t = careI18n.useT()
  const [filter, setFilter] = useState<ActivityFilter>('all')
  const q = useActivity(filter)
  const rows = q.data?.pages.flatMap((p) => p.activity) ?? []
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="w-48 shrink-0">
        <Select value={filter} onValueChange={(v) => setFilter(v as ActivityFilter)}>
          <SelectTrigger aria-label={t('activity.filterAria')}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('activity.allActions')}</SelectItem>
            {(['sent', 'draft', 'skip', 'handoff', 'error'] as const).map((k) => <SelectItem key={k} value={k}>{actionLabel(k, locale)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-6">
        {q.isLoading ? <p className="text-sm text-muted-foreground">{t('common.loading')}</p> : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('activity.empty')}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('activity.colTime')}</TableHead><TableHead>{t('activity.colAccount')}</TableHead><TableHead>{t('activity.colConversation')}</TableHead><TableHead>{t('activity.colBot')}</TableHead>
                <TableHead>{t('activity.colBotSource')}</TableHead><TableHead>{t('activity.colAction')}</TableHead><TableHead>{t('activity.colReason')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="whitespace-nowrap">{fmt(a.at, locale)}</TableCell>
                  <TableCell>{a.account ?? '—'}</TableCell>
                  <TableCell>{a.thread ?? '—'}</TableCell>
                  <TableCell>{a.botName ?? '—'}</TableCell>
                  <TableCell>{a.botSource ?? '—'}</TableCell>
                  <TableCell><Badge variant={a.action === 'error' ? 'destructive' : 'outline'}>{actionLabel(a.action, locale)}</Badge></TableCell>
                  <TableCell className="max-w-xs whitespace-normal">{a.reason || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {q.hasNextPage ? (
          <Button variant="outline" onClick={() => void q.fetchNextPage()} disabled={q.isFetchingNextPage}>{q.isFetchingNextPage ? t('common.loading') : t('activity.loadMore')}</Button>
        ) : null}
      </div>
    </div>
  )
}
