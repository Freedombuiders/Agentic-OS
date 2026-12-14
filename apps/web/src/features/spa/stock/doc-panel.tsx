// Lenxy SMP — panel lập phiếu nhập kho, điền sẵn các mã đang âm.
import { useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import type { SpaStock, SpaStockDocInput, SpaWarehouse } from '@aios/shared'
import { spaStockI18n } from '@/i18n/spa-stock'
import { SpaButton, SpaPanel, qtyFmt, spaFieldClass } from '../finance/parts'
import { useSpaCreateStockDoc } from './api'

interface Line {
  key: string
  product_id: string
  label: string
  unit: string
  qty: string
  unit_cost: string
  /** Số cần bù để tồn về 0; chỉ có ở dòng sinh từ mã đang âm. */
  need: number | null
}

const lineOf = (row: SpaStock, need: number | null): Line => ({
  key: `${row.warehouse_id}:${row.product_id}`,
  product_id: row.product_id,
  label: `${row.product_code ? `${row.product_code} · ` : ''}${row.product_name ?? row.product_id}`,
  unit: row.base_unit ?? 'cai',
  qty: need === null ? '' : String(need),
  unit_cost: row.cost_price === null ? '' : String(row.cost_price),
  need,
})

/**
 * Mở ra là đã có sẵn việc để làm: mọi mã đang âm cùng số lượng cần bù về 0.
 * Người dùng chỉ phải sửa giá nhập rồi bấm lưu.
 */
export function SpaReceiptPanel({
  stock,
  warehouses,
  warehouseId,
  onClose,
}: {
  stock: SpaStock[]
  warehouses: SpaWarehouse[]
  warehouseId: string
  onClose: () => void
}) {
  const t = spaStockI18n.useT()
  const negatives = stock.filter((s) => s.state === 'am' && (!warehouseId || s.warehouse_id === warehouseId))
  const [wh, setWh] = useState(warehouseId || warehouses[0]?.id || '')
  const [partner, setPartner] = useState('')
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<Line[]>(() => negatives.map((r) => lineOf(r, Math.abs(r.qty))))
  const [error, setError] = useState<string | null>(null)

  const create = useSpaCreateStockDoc()
  const patch = (key: string, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)))
  const remove = (key: string) => setLines((ls) => ls.filter((l) => l.key !== key))

  const addable = stock.filter((s) => !lines.some((l) => l.product_id === s.product_id))

  function submit(post: boolean) {
    const payload: SpaStockDocInput['lines'] = []
    for (const l of lines) {
      const qty = Number(l.qty)
      if (!l.product_id || !Number.isFinite(qty) || qty === 0) continue
      const cost = Number(l.unit_cost)
      payload.push({ product_id: l.product_id, qty, unit: l.unit, unit_cost: Number.isFinite(cost) && l.unit_cost !== '' ? Math.round(cost) : null })
    }
    if (!payload.length || !wh) {
      setError(t('doc.noLines'))
      return
    }
    setError(null)
    create.mutate(
      { kind: 'nhap', warehouse_id: wh, partner: partner || null, note: note || null, post, lines: payload },
      { onSuccess: onClose, onError: (e) => setError(e instanceof Error ? e.message : t('state.saveFailed')) },
    )
  }

  return (
    <SpaPanel
      title={t('doc.title')}
      desc={t('doc.desc')}
      action={
        <button type="button" onClick={onClose} aria-label={t('doc.close')} className="rounded p-1" style={{ color: 'var(--spa-fg-muted)' }}>
          <X className="size-4" aria-hidden />
        </button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs" style={{ color: 'var(--spa-fg-label)' }}>
          {t('filter.warehouse')}
          <select className={`${spaFieldClass} mt-1`} value={wh} onChange={(e) => setWh(e.target.value)}>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </select>
        </label>
        <label className="text-xs" style={{ color: 'var(--spa-fg-label)' }}>
          {t('doc.partner')}
          <input className={`${spaFieldClass} mt-1`} value={partner} onChange={(e) => setPartner(e.target.value)} />
        </label>
        <label className="text-xs" style={{ color: 'var(--spa-fg-label)' }}>
          {t('doc.note')}
          <input className={`${spaFieldClass} mt-1`} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>

      {lines.length === 0 ? (
        <p className="mt-3 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{t('doc.emptyNegative')}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {lines.map((l) => (
            <li key={l.key} className="grid items-end gap-2 rounded-md border p-2 sm:grid-cols-[1fr_6rem_5rem_9rem_2rem]" style={{ borderColor: 'var(--spa-border-sub)' }}>
              <div>
                <div className="text-sm" style={{ color: 'var(--spa-fg)' }}>{l.label}</div>
                {l.need !== null ? (
                  <div className="text-xs" style={{ color: 'var(--spa-danger)' }}>{t('doc.need', { qty: qtyFmt(l.need) })}</div>
                ) : null}
              </div>
              <label className="text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                {t('doc.lineQty')}
                <input className={`${spaFieldClass} mt-1 spa-num`} inputMode="decimal" value={l.qty} onChange={(e) => patch(l.key, { qty: e.target.value })} />
              </label>
              <label className="text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                {t('doc.lineUnit')}
                <input className={`${spaFieldClass} mt-1`} value={l.unit} onChange={(e) => patch(l.key, { unit: e.target.value })} />
              </label>
              <label className="text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                {t('doc.lineCost')}
                <input className={`${spaFieldClass} mt-1 spa-num`} inputMode="numeric" value={l.unit_cost} onChange={(e) => patch(l.key, { unit_cost: e.target.value })} />
              </label>
              <button type="button" onClick={() => remove(l.key)} aria-label={t('doc.removeLine')} className="mb-1 rounded p-1" style={{ color: 'var(--spa-fg-muted)' }}>
                <Trash2 className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {addable.length > 0 ? (
        <label className="mt-3 flex items-center gap-2 text-xs" style={{ color: 'var(--spa-fg-label)' }}>
          <Plus className="size-3.5" aria-hidden />
          {t('doc.addLine')}
          <select
            className={`${spaFieldClass} max-w-xs`}
            value=""
            onChange={(e) => {
              const row = addable.find((s) => s.product_id === e.target.value)
              if (row) setLines((ls) => [...ls, lineOf(row, null)])
            }}
          >
            <option value="">{t('doc.pickProduct')}</option>
            {addable.map((s) => (
              <option key={s.product_id} value={s.product_id}>
                {s.product_code ? `${s.product_code} · ` : ''}
                {s.product_name ?? s.product_id}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {error ? <p className="mt-3 text-xs" style={{ color: 'var(--spa-danger)' }}>{error}</p> : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <SpaButton onClick={() => submit(true)} disabled={create.isPending}>{t('doc.savePost')}</SpaButton>
        <SpaButton tone="ghost" onClick={() => submit(false)} disabled={create.isPending}>{t('doc.saveDraft')}</SpaButton>
      </div>
    </SpaPanel>
  )
}
