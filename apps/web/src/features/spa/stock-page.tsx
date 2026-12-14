// Lenxy SMP — màn Kho (docs/06-ui-screens.md, artboard Kho-TonKho).
// Cột đầu của bảng là "Còn lại" kèm tình trạng, vì câu hỏi đầu tiên của người đứng kho
// luôn là "còn bao nhiêu", không phải "mã gì".
import { useMemo, useState } from 'react'
import { AlertTriangle, Boxes, FilePlus2, PackageX, Wallet } from 'lucide-react'
import type { SpaStockDoc } from '@aios/shared'
import { spaStockI18n } from '@/i18n/spa-stock'
import { SpaShell } from './spa-shell'
import {
  SpaButton,
  SpaEmptyBlock,
  SpaErrorBlock,
  SpaPanel,
  SpaStat,
  SpaTableSkeleton,
  dmy,
  qtyFmt,
  spaFieldClass,
  vnd,
} from './finance/parts'
import { useSpaPostStockDoc, useSpaStock, useSpaStockDocs, useSpaVoidStockDoc } from './stock/api'
import { SpaStockTable } from './stock/parts'
import { SpaReceiptPanel } from './stock/doc-panel'
import { cn } from '@/lib/utils'

export function SpaStockPage() {
  const t = spaStockI18n.useT()
  const [warehouseId, setWarehouseId] = useState('')
  const [negativeOnly, setNegativeOnly] = useState(false)
  const [q, setQ] = useState('')
  const [panelOpen, setPanelOpen] = useState(false)

  const filters = useMemo(() => ({ warehouse_id: warehouseId || undefined, negative_only: negativeOnly, q: q.trim() || undefined }), [warehouseId, negativeOnly, q])
  const stock = useSpaStock(filters)
  // Danh sách đầy đủ (không lọc) để panel phiếu nhập biết hết các mã đang âm.
  const full = useSpaStock(useMemo(() => ({ warehouse_id: warehouseId || undefined }), [warehouseId]))
  const docs = useSpaStockDocs(warehouseId || undefined)

  const data = stock.data
  const summary = data?.summary
  const filtering = negativeOnly || q.trim().length > 0

  return (
    <SpaShell title={t('page.title')}>
      <p className="-mt-2 mb-4 text-sm" style={{ color: 'var(--spa-fg-muted)' }}>{t('page.desc')}</p>

      {/* Dải tổng quan: ba con số người đứng kho cần biết trước khi nhìn bảng. */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SpaStat label={t('sum.products')} value={summary ? qtyFmt(summary.product_count, 0) : '—'} icon={<Boxes className="size-3.5" aria-hidden />} />
        <SpaStat
          label={t('sum.negative')}
          value={summary ? qtyFmt(summary.negative_count, 0) : '—'}
          tone={summary && summary.negative_count > 0 ? 'danger' : 'ok'}
          icon={<PackageX className="size-3.5" aria-hidden />}
          hint={summary ? (summary.negative_count > 0 ? t('sum.negativeHint', { qty: qtyFmt(Math.abs(summary.negative_qty)) }) : t('sum.negativeNone')) : undefined}
        />
        <SpaStat label={t('sum.empty')} value={summary ? qtyFmt(summary.zero_count, 0) : '—'} tone="muted" />
        {/* Thiếu giá nhập thì nói thẳng "chưa tính được" kèm lý do — không in số 0. */}
        <SpaStat
          label={t('sum.value')}
          value={summary ? (summary.value === null ? t('sum.valueUnknown') : vnd(summary.value)) : '—'}
          tone={summary && summary.value === null ? 'muted' : 'gold'}
          icon={<Wallet className="size-3.5" aria-hidden />}
          hint={summary?.value === null ? (summary.missing_cost_count > 0 ? t('sum.valueWhy', { n: summary.missing_cost_count }) : (summary.value_note ?? undefined)) : undefined}
        />
      </div>

      {/* Bộ lọc + hành động chính */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <select className={cn(spaFieldClass, 'w-48')} value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} aria-label={t('filter.warehouse')}>
          <option value="">{t('filter.allWarehouses')}</option>
          {(data?.warehouses ?? []).map((w) => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </select>
        <input className={cn(spaFieldClass, 'w-56')} placeholder={t('filter.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('filter.search')} />
        <label className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--spa-fg-body)' }}>
          <input type="checkbox" checked={negativeOnly} onChange={(e) => setNegativeOnly(e.target.checked)} />
          {t('filter.negativeOnly')}
        </label>
        <div className="ms-auto">
          <SpaButton onClick={() => setPanelOpen((v) => !v)}>
            <FilePlus2 className="size-3.5" aria-hidden /> {t('doc.new')}
          </SpaButton>
        </div>
      </div>

      {panelOpen ? (
        <div className="mt-4">
          <SpaReceiptPanel
            stock={full.data?.items ?? data?.items ?? []}
            warehouses={data?.warehouses ?? full.data?.warehouses ?? []}
            warehouseId={warehouseId}
            onClose={() => setPanelOpen(false)}
          />
        </div>
      ) : null}

      <div className="mt-4">
        {stock.isError ? (
          <SpaErrorBlock title={t('state.errorTitle')} message={stock.error instanceof Error ? stock.error.message : undefined} onRetry={() => void stock.refetch()} />
        ) : stock.isPending ? (
          <SpaTableSkeleton rows={6} cols={6} />
        ) : (data?.items.length ?? 0) === 0 ? (
          filtering ? (
            <SpaEmptyBlock
              title={t('state.emptyFilterTitle')}
              body={t('state.emptyFilterBody')}
              action={
                <SpaButton
                  tone="ghost"
                  onClick={() => {
                    setNegativeOnly(false)
                    setQ('')
                  }}
                >
                  {t('filter.clear')}
                </SpaButton>
              }
            />
          ) : (
            <SpaEmptyBlock title={t('state.emptyTitle')} body={t('state.emptyBody')} action={<SpaButton onClick={() => setPanelOpen(true)}>{t('doc.new')}</SpaButton>} />
          )
        ) : (
          <SpaStockTable items={data?.items ?? []} />
        )}
      </div>

      <div className="mt-4">
        <SpaRecentDocs docs={docs.data ?? []} loading={docs.isPending} />
      </div>
    </SpaShell>
  )
}

/** Phiếu gần đây: phiếu nháp chưa ghi sổ là việc còn dang dở nên để thấy ngay. */
function SpaRecentDocs({ docs, loading }: { docs: SpaStockDoc[]; loading: boolean }) {
  const t = spaStockI18n.useT()
  const post = useSpaPostStockDoc(t('doc.savedPosted'))
  const void_ = useSpaVoidStockDoc()

  return (
    <SpaPanel title={t('docs.title')}>
      {loading ? (
        <SpaTableSkeleton rows={3} cols={4} />
      ) : docs.length === 0 ? (
        <p className="text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{t('docs.empty')}</p>
      ) : (
        <ul className="divide-y" style={{ borderColor: 'var(--spa-border-sub)' }}>
          {docs.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="spa-num text-sm font-medium" style={{ color: 'var(--spa-fg)' }}>{d.code}</span>
              <span className="text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{t(`docs.kind.${d.kind}`)}</span>
              <span className="text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{dmy(d.created_at)}</span>
              <span
                className="text-xs font-medium"
                style={{ color: d.status === 'posted' ? 'var(--spa-ok)' : d.status === 'draft' ? 'var(--spa-warn)' : 'var(--spa-fg-muted)' }}
              >
                {d.status === 'posted' ? t('docs.posted') : d.status === 'draft' ? t('docs.draft') : t('docs.void.state')}
              </span>
              {d.status === 'draft' ? (
                <span className="inline-flex items-center gap-1 text-xs" style={{ color: 'var(--spa-warn)' }}>
                  <AlertTriangle className="size-3.5" aria-hidden />
                </span>
              ) : null}
              <span className="ms-auto flex gap-2">
                {d.status === 'draft' ? (
                  <SpaButton onClick={() => post.mutate(d.id)} disabled={post.isPending}>{t('docs.post')}</SpaButton>
                ) : null}
                {d.status !== 'void' ? (
                  <SpaButton
                    tone="ghost"
                    onClick={() => {
                      if (window.confirm(t('docs.voidConfirm'))) void_.mutate({ id: d.id })
                    }}
                    disabled={void_.isPending}
                  >
                    {t('docs.void')}
                  </SpaButton>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
    </SpaPanel>
  )
}
