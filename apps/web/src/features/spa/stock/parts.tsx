// Lenxy SMP — mảnh dựng riêng của màn kho: ô tình trạng tồn và bảng tồn kho.
import { AlertTriangle, CircleSlash, PackageCheck } from 'lucide-react'
import type { SpaStock, SpaStockState } from '@aios/shared'
import { spaStockI18n } from '@/i18n/spa-stock'
import { qtyFmt, vnd } from '../finance/parts'
import { SpaThumbEditor } from '../catalog/image-gallery'

const STATE_STYLE: Record<SpaStockState, { color: string; Icon: typeof AlertTriangle }> = {
  am: { color: 'var(--spa-danger)', Icon: AlertTriangle },
  het: { color: 'var(--spa-warn)', Icon: CircleSlash },
  binh_thuong: { color: 'var(--spa-ok)', Icon: PackageCheck },
}

/** Tình trạng tồn: luôn có cả chữ lẫn hình, không dựa vào màu để phân biệt. */
export function SpaStockStateTag({ state }: { state: SpaStockState }) {
  const t = spaStockI18n.useT()
  const { color, Icon } = STATE_STYLE[state]
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color }}>
      <Icon className="size-3.5" aria-hidden />
      {t(`state.${state}`)}
    </span>
  )
}

/** "−8,00 Chai (−800,00 Mililit)" — đúng cách đọc của báo cáo cũ. */
export function stockQtyLabel(row: Pick<SpaStock, 'qty' | 'qty_sub' | 'base_unit' | 'sub_unit'>): string {
  const base = `${qtyFmt(row.qty)}${row.base_unit ? ` ${row.base_unit}` : ''}`
  return row.qty_sub !== null && row.sub_unit ? `${base} (${qtyFmt(row.qty_sub)} ${row.sub_unit})` : base
}

const th = 'px-3 py-2 text-left text-xs font-medium'
const td = 'px-3 py-2 text-sm align-top'

/** Bảng tồn kho. Cột đầu là "Còn lại" kèm tình trạng, theo docs/06-ui-screens.md màn Kho-TonKho. */
export function SpaStockTable({ items }: { items: SpaStock[] }) {
  const t = spaStockI18n.useT()
  return (
    <div className="overflow-x-auto rounded-[var(--spa-radius)] border" style={{ borderColor: 'var(--spa-border)' }}>
      <table className="w-full border-collapse">
        <thead>
          <tr style={{ background: 'var(--spa-surface-2)', color: 'var(--spa-fg-label)' }}>
            <th className={th} scope="col">{t('col.left')}</th>
            <th className={th} scope="col">{t('col.product')}</th>
            <th className={th} scope="col">{t('col.warehouse')}</th>
            <th className={`${th} text-right`} scope="col">{t('col.opening')}</th>
            <th className={`${th} text-right`} scope="col">{t('col.cost')}</th>
            <th className={`${th} text-right`} scope="col">{t('col.value')}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((r) => (
            <tr key={`${r.warehouse_id}:${r.product_id}`} className="border-t" style={{ borderColor: 'var(--spa-border-sub)' }}>
              <td className={td}>
                <div className="spa-num font-semibold" style={{ color: r.state === 'am' ? 'var(--spa-danger)' : 'var(--spa-fg)' }}>
                  {stockQtyLabel(r)}
                </div>
                <SpaStockStateTag state={r.state} />
              </td>
              <td className={td}>
                <div className="flex items-center gap-2.5">
                  <SpaThumbEditor kind="product" id={r.product_id} name={r.product_name ?? r.product_id} url={r.cover_url} />
                  <div className="min-w-0">
                    <div style={{ color: 'var(--spa-fg)' }}>{r.product_name ?? r.product_id}</div>
                    <div className="text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{r.product_code ?? '—'}</div>
                  </div>
                </div>
              </td>
              <td className={td} style={{ color: 'var(--spa-fg-body)' }}>{r.warehouse_name ?? '—'}</td>
              <td className={`${td} spa-num text-right`} style={{ color: 'var(--spa-fg-body)' }}>{qtyFmt(r.opening_qty)}</td>
              <td className={`${td} spa-num text-right`} style={{ color: r.cost_price === null ? 'var(--spa-fg-muted)' : 'var(--spa-fg-body)' }}>
                {r.cost_price === null ? t('cell.noCost') : vnd(r.cost_price)}
              </td>
              <td className={`${td} spa-num text-right`} style={{ color: r.value === null ? 'var(--spa-fg-muted)' : 'var(--spa-fg-body)' }}>
                {r.value === null ? '—' : vnd(r.value)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
