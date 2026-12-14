// Màn "Thẻ & liệu trình" — danh sách thẻ.
// Màn này trả lời đúng một câu hỏi: spa đang nợ khách bao nhiêu tiền dịch vụ và nợ bao lâu rồi.
// Vì vậy cột đầu là tiền chưa trả + số ngày treo, và bảng xếp theo rủi ro chứ không theo ngày tạo.
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Search } from 'lucide-react'
import type { SpaCard, SpaCardListQuery, SpaCardStatus } from '@aios/shared'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/lib/api'
import { spaCardI18n } from '@/i18n/spa-card'
import { SpaShell } from './spa-shell'
import { useSpaCards, useSpaUnusedValue } from './card/api'
import { dateVi, money, moneyShort, num } from './card/format'
import {
  SpaCardStatusPill,
  SpaEmpty,
  SpaErrorState,
  SpaPanel,
  SpaSessionBar,
  SpaStat,
  SpaTableSkeleton,
  SpaTd,
  SpaTh,
} from './card/ui'

type Remaining = 'all' | 'con' | 'het'

/** Cột nào mọi dòng cùng một giá trị thì bỏ hẳn — cột đó không nói thêm điều gì. */
function varies<T>(rows: T[], read: (r: T) => string): boolean {
  if (rows.length < 2) return rows.length === 1
  const first = read(rows[0]!)
  return rows.some((r) => read(r) !== first)
}

export function SpaCardsPage() {
  const t = spaCardI18n.useT()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<SpaCardStatus | 'all'>('all')
  const [remaining, setRemaining] = useState<Remaining>('con')
  const [sort, setSort] = useState<NonNullable<SpaCardListQuery['sort']>>('risk')

  const query: SpaCardListQuery = useMemo(
    () => ({
      q: q.trim() || undefined,
      status: status === 'all' ? undefined : status,
      remaining: remaining === 'all' ? undefined : remaining,
      sort,
      size: 200,
    }),
    [q, status, remaining, sort],
  )

  const list = useSpaCards(query)
  const unused = useSpaUnusedValue()
  const rows = list.data?.items ?? []
  const filtered = q.trim() !== '' || status !== 'all' || remaining !== 'con'

  const showExpiry = varies(rows, (r) => r.expires_at ?? '')
  const showStatus = varies(rows, (r) => r.status)
  const cols = 4 + (showExpiry ? 1 : 0) + (showStatus ? 1 : 0)

  const oldest = useMemo(
    () =>
      rows
        .filter((r) => r.status === 'active' && (r.unused_value ?? 0) > 0)
        .reduce<SpaCard | null>((best, r) => (!best || (r.age_days ?? 0) > (best.age_days ?? 0) ? r : best), null),
    [rows],
  )

  const reset = () => {
    setQ('')
    setStatus('all')
    setRemaining('con')
    setSort('risk')
  }

  return (
    <SpaShell title={t('page.title')}>
      {/* Số chủ đạo: tiền đã thu mà chưa trả dịch vụ. Thẻ unlimited đứng riêng, không bị gộp vào. */}
      <div className="grid gap-3 sm:grid-cols-3">
        <SpaStat
          tone="lead"
          label={t('headline.unpaidService')}
          value={unused.isLoading ? '…' : moneyShort(unused.data?.total ?? 0)}
          hint={
            unused.data
              ? t('headline.unpaidServiceHint', {
                  cards: num(unused.data.card_count),
                  sessions: num(unused.data.session_count),
                })
              : undefined
          }
        />
        <SpaStat
          tone="warn"
          label={t('headline.oldest')}
          value={oldest ? money(oldest.unused_value ?? 0) : '—'}
          hint={oldest ? t('headline.oldestHint', { code: oldest.code, days: num(oldest.age_days ?? 0) }) : undefined}
        />
        <SpaStat
          label={t('headline.unlimited')}
          value={unused.data ? num(unused.data.unlimited.card_count) : '…'}
          hint={
            unused.data
              ? t('headline.unlimitedHint', {
                  count: num(unused.data.unlimited.card_count),
                  value: money(unused.data.unlimited.value),
                })
              : undefined
          }
        />
      </div>

      <div className="mt-4">
        <SpaPanel>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute top-2.5 left-2 size-3.5" style={{ color: 'var(--spa-fg-muted)' }} aria-hidden />
              <Input
                className="h-9 w-64 pl-7"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t('filter.search')}
                aria-label={t('filter.search')}
              />
            </div>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={remaining}
              onValueChange={(v) => v && setRemaining(v as Remaining)}
            >
              <ToggleGroupItem value="con">{t('filter.remainingOn')}</ToggleGroupItem>
              <ToggleGroupItem value="het">{t('filter.remainingOff')}</ToggleGroupItem>
              <ToggleGroupItem value="all">{t('filter.all')}</ToggleGroupItem>
            </ToggleGroup>
            <Select value={status} onValueChange={(v) => setStatus(v as SpaCardStatus | 'all')}>
              <SelectTrigger className="h-9 w-36" aria-label={t('col.status')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('filter.all')}</SelectItem>
                <SelectItem value="active">{t('status.active')}</SelectItem>
                <SelectItem value="done">{t('status.done')}</SelectItem>
                <SelectItem value="expired">{t('status.expired')}</SelectItem>
                <SelectItem value="revoked">{t('status.revoked')}</SelectItem>
              </SelectContent>
            </Select>
            <Select value={sort} onValueChange={(v) => setSort(v as NonNullable<SpaCardListQuery['sort']>)}>
              <SelectTrigger className="h-9 w-40" aria-label={t('filter.sortLabel')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="risk">{t('filter.sortRisk')}</SelectItem>
                <SelectItem value="age">{t('filter.sortAge')}</SelectItem>
                <SelectItem value="value">{t('filter.sortValue')}</SelectItem>
                <SelectItem value="created">{t('filter.sortCreated')}</SelectItem>
              </SelectContent>
            </Select>
            {filtered && (
              <Button size="sm" variant="ghost" onClick={reset}>{t('filter.clear')}</Button>
            )}
          </div>

          {list.isLoading ? (
            <SpaTableSkeleton rows={6} cols={cols} />
          ) : list.isError ? (
            <SpaErrorState
              title={t('state.errorTitle')}
              message={list.error instanceof ApiError ? list.error.message : String(list.error)}
              onRetry={() => void list.refetch()}
            />
          ) : rows.length === 0 ? (
            filtered ? (
              <SpaEmpty
                title={t('state.emptyFilterTitle')}
                body={t('state.emptyFilterBody')}
                action={<Button size="sm" variant="outline" onClick={reset}>{t('filter.clear')}</Button>}
              />
            ) : (
              <SpaEmpty title={t('state.emptyTitle')} body={t('state.emptyBody')} />
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    {/* Cột đầu tiên là câu hỏi chính của màn, không phải mã thẻ. */}
                    <SpaTh>{t('col.risk')}</SpaTh>
                    <SpaTh>{t('col.card')}</SpaTh>
                    <SpaTh>{t('col.customer')}</SpaTh>
                    <SpaTh>{t('col.progress')}</SpaTh>
                    <SpaTh>{t('col.lastUse')}</SpaTh>
                    {showExpiry && <SpaTh>{t('col.expires')}</SpaTh>}
                    {showStatus && <SpaTh>{t('col.status')}</SpaTh>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} style={{ borderTop: '1px solid var(--spa-border-sub)' }}>
                      <SpaTd>
                        <span className="spa-num block font-semibold" style={{ color: 'var(--spa-warn)' }}>
                          {r.unused_value === null ? t('cell.notConvertible') : money(r.unused_value ?? 0)}
                        </span>
                        <span className="spa-num text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
                          {t('cell.outstandingDays', { days: num(r.age_days ?? 0) })}
                        </span>
                      </SpaTd>
                      <SpaTd>
                        <Link to={`/spa/cards/${r.id}`} className="font-medium underline-offset-2 hover:underline" style={{ color: 'var(--spa-fg)' }}>
                          {r.code}
                        </Link>
                        <span className="block text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{r.package_name ?? '—'}</span>
                      </SpaTd>
                      <SpaTd>
                        <span style={{ color: 'var(--spa-fg)' }}>{r.customer_name ?? '—'}</span>
                        <span className="spa-num block text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{r.customer_phone ?? ''}</span>
                      </SpaTd>
                      <SpaTd>
                        <SpaSessionBar used={r.used_sessions ?? 0} total={r.total_sessions ?? 0} />
                      </SpaTd>
                      <SpaTd className="spa-num">
                        {r.days_since_last_use === null || r.days_since_last_use === undefined
                          ? t('cell.noSessionYet')
                          : r.days_since_last_use === 0
                            ? t('cell.today')
                            : t('cell.daysAgo', { days: num(r.days_since_last_use) })}
                      </SpaTd>
                      {showExpiry && (
                        <SpaTd className="spa-num">{r.expires_at ? dateVi(r.expires_at) : t('cell.noExpiry')}</SpaTd>
                      )}
                      {showStatus && (
                        <SpaTd><SpaCardStatusPill status={r.status} /></SpaTd>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SpaPanel>
      </div>
    </SpaShell>
  )
}
