import { todayVn } from './appointment/util'
import { QuickFilter } from '@/components/quick-filter'
// Lenxy SMP — màn Thu chi (docs/06-ui-screens.md, artboard ThuChi).
// Dòng tiền của kỳ đọc thành MỘT CÂU thay vì bốn ô rời: người xem cần hiểu quan hệ
// đầu kỳ + thu − chi = cuối kỳ, chỉ số dư cuối kỳ mới là con số cần nhớ.
import { useMemo, useState } from 'react'
import { MinusCircle, PlusCircle, TriangleAlert } from 'lucide-react'
import type { SpaCashEntry, SpaCashKind } from '@aios/shared'
import { spaFinanceI18n } from '@/i18n/spa-finance'
import { SpaShell } from './spa-shell'
import { SpaButton, SpaEmptyBlock, SpaErrorBlock, SpaPanel, SpaRange, SpaTableSkeleton, dmy, monthStart, spaFieldClass, vnd } from './finance/parts'
import { useSpaCash } from './finance/api'
import { SpaCashForm } from './finance/cash-form'
import { cn } from '@/lib/utils'

const th = 'px-3 py-2 text-left text-xs font-medium'
const td = 'px-3 py-2 text-sm'

function methodLabel(key: string) {
  const id = `pm.${key}`
  return id in spaFinanceI18n.messages ? spaFinanceI18n.t(id as keyof typeof spaFinanceI18n.messages) : key
}

export function SpaCashPage() {
  const t = spaFinanceI18n.useT()
  const [from, setFrom] = useState(monthStart())
  const [to, setTo] = useState(todayVn())
  const [kind, setKind] = useState<'' | SpaCashKind>('')
  const [categoryId, setCategoryId] = useState('')
  const [method, setMethod] = useState('')
  const [q, setQ] = useState('')
  const [form, setForm] = useState<SpaCashKind | null>(null)

  const filters = useMemo(
    () => ({ from, to, kind: kind || undefined, category_id: categoryId || undefined, method: method || undefined, q: q.trim() || undefined }),
    [from, to, kind, categoryId, method, q],
  )
  const cash = useSpaCash(filters)
  const data = cash.data
  const flow = data?.flow
  const filtering = !!(kind || categoryId || method || q.trim())

  return (
    <SpaShell title={t('cash.title')}>
      <p className="-mt-2 mb-4 text-sm" style={{ color: 'var(--spa-fg-muted)' }}>{t('cash.desc')}</p>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SpaRange
          from={from}
          to={to}
          onChange={(f, t2) => {
            setFrom(f)
            setTo(t2)
          }}
        />
        <div className="flex gap-2">
          <SpaButton onClick={() => setForm('thu')}>
            <PlusCircle className="size-3.5" aria-hidden /> {t('cash.newIncome')}
          </SpaButton>
          <SpaButton tone="ghost" onClick={() => setForm('chi')}>
            <MinusCircle className="size-3.5" aria-hidden /> {t('cash.newExpense')}
          </SpaButton>
        </div>
      </div>

      {/* Một câu dòng tiền; chỉ số dư cuối kỳ được nhấn. */}
      <div className="mt-4 rounded-[var(--spa-radius)] border p-4" style={{ background: 'var(--spa-surface)', borderColor: 'var(--spa-border)' }}>
        {flow ? (
          <>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--spa-fg-body)' }}>
              {t('cash.flowSentence', { opening: vnd(flow.opening), in: vnd(flow.in), out: vnd(flow.out) })}{' '}
              <strong className="spa-num text-2xl font-semibold align-middle" style={{ color: flow.closing < 0 ? 'var(--spa-danger)' : 'var(--spa-gold)' }}>
                {vnd(flow.closing)}
              </strong>
            </p>
            <p className="mt-1 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{t('cash.closing')}</p>
          </>
        ) : (
          <div className="h-10 animate-pulse rounded" style={{ background: 'var(--spa-surface-2)' }} />
        )}
      </div>

      {/* Kỳ không có phiếu chi: nói thẳng hệ quả, kèm lối đi tiếp. */}
      {data && data.expense_count === 0 ? (
        <div className="mt-4 rounded-[var(--spa-radius)] border p-4" style={{ borderColor: 'var(--spa-warn)', background: 'color-mix(in oklab, var(--spa-warn) 8%, transparent)' }}>
          <p className="flex items-center gap-2 text-sm font-medium" style={{ color: 'var(--spa-fg)' }}>
            <TriangleAlert className="size-4" aria-hidden style={{ color: 'var(--spa-warn)' }} />
            {t('cash.noExpenseTitle')}
          </p>
          <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--spa-fg-body)' }}>{t('cash.noExpenseBody')}</p>
          <div className="mt-3">
            <SpaButton onClick={() => setForm('chi')}>{t('cash.newExpense')}</SpaButton>
          </div>
        </div>
      ) : null}

      {form ? (
        <div className="mt-4">
          <SpaCashForm kind={form} categories={data?.categories ?? []} onClose={() => setForm(null)} />
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <QuickFilter label={t('cash.filter.kind')} emptyLabel={t('cash.filter.all')} value={kind} onChange={v => setKind(v as '' | SpaCashKind)}
          options={[{ value: 'thu', label: t('cash.filter.thu') }, { value: 'chi', label: t('cash.filter.chi') }]} />
        <QuickFilter compact label={t('cash.filter.category')} emptyLabel={t('cash.filter.allCategories')} value={categoryId} onChange={setCategoryId}
          options={(data?.categories ?? []).map(c => ({ value: c.id, label: c.name }))} />
        <QuickFilter label={t('cash.filter.method')} emptyLabel={t('cash.filter.allMethods')} value={method} onChange={setMethod}
          options={[...new Set([...Object.keys(data?.by_method ?? {}), method].filter(Boolean))].map(value => ({ value, label: methodLabel(value) }))} />
        <input className={cn(spaFieldClass, 'w-56')} placeholder={t('cash.filter.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('cash.filter.search')} />
      </div>

      <div className="mt-4">
        {cash.isError ? (
          <SpaErrorBlock title={t('common.errorTitle')} message={cash.error instanceof Error ? cash.error.message : undefined} onRetry={() => void cash.refetch()} />
        ) : cash.isPending ? (
          <SpaTableSkeleton rows={6} cols={6} />
        ) : (data?.items.length ?? 0) === 0 ? (
          filtering ? (
            <SpaEmptyBlock
              title={t('cash.empty.filtered')}
              body={t('cash.empty.filteredBody')}
              action={
                <SpaButton
                  tone="ghost"
                  onClick={() => {
                    setKind('')
                    setCategoryId('')
                    setMethod('')
                    setQ('')
                  }}
                >
                  {t('common.less')}
                </SpaButton>
              }
            />
          ) : (
            <SpaEmptyBlock title={t('cash.empty.title')} body={t('cash.empty.body')} action={<SpaButton onClick={() => setForm('chi')}>{t('cash.newExpense')}</SpaButton>} />
          )
        ) : (
          <SpaCashTable items={data?.items ?? []} />
        )}
      </div>
    </SpaShell>
  )
}

/** Bảng gọn: ngày · phiếu · loại · nội dung · hình thức · số tiền. */
function SpaCashTable({ items }: { items: SpaCashEntry[] }) {
  const t = spaFinanceI18n.useT()
  return (
    <SpaPanel>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr style={{ background: 'var(--spa-surface-2)', color: 'var(--spa-fg-label)' }}>
              <th className={th} scope="col">{t('cash.col.date')}</th>
              <th className={th} scope="col">{t('cash.col.code')}</th>
              <th className={th} scope="col">{t('cash.col.category')}</th>
              <th className={th} scope="col">{t('cash.col.reason')}</th>
              <th className={th} scope="col">{t('cash.col.method')}</th>
              <th className={`${th} text-right`} scope="col">{t('cash.col.amount')}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((e) => (
              <tr key={e.id} className="border-t" style={{ borderColor: 'var(--spa-border-sub)' }}>
                <td className={td} style={{ color: 'var(--spa-fg-body)' }}>{dmy(e.entry_at)}</td>
                <td className={`${td} spa-num`} style={{ color: 'var(--spa-fg-body)' }}>{e.code}</td>
                <td className={td} style={{ color: 'var(--spa-fg-body)' }}>{e.category_name ?? '—'}</td>
                <td className={td} style={{ color: 'var(--spa-fg-body)' }}>{e.reason ?? e.partner_name ?? '—'}</td>
                <td className={td} style={{ color: 'var(--spa-fg-muted)' }}>{methodLabel(e.method)}</td>
                <td className={`${td} spa-num text-right font-medium`} style={{ color: e.kind === 'chi' ? 'var(--spa-danger)' : 'var(--spa-ok)' }}>
                  {e.kind === 'chi' ? `−${vnd(e.amount)}` : `+${vnd(e.amount)}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SpaPanel>
  )
}
