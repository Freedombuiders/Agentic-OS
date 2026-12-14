// Giỏ hàng của màn POS: sửa số lượng, giảm giá và KTV cho từng dòng.
import { Minus, Plus, Trash2 } from 'lucide-react'
import type { SpaOrderLineKind } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { spaOrderI18n } from '@/i18n/spa-order'
import { EmptyState, SPA } from './parts'
import { parseMoney, vnd } from './format'

export interface CartLine {
  /** Khoá cục bộ trên màn hình, không phải id trong cơ sở dữ liệu. */
  key: string
  kind: SpaOrderLineKind
  refId?: string
  name: string
  unit_price: number
  qty: number
  discount: number
  staff_id?: string
  card_item_id?: string
}

export interface StaffOption {
  id: string
  name: string
}

export function Cart({
  lines,
  amounts,
  staff,
  onChange,
  onRemove,
}: {
  lines: CartLine[]
  amounts: number[]
  staff: StaffOption[]
  onChange: (key: string, patch: Partial<CartLine>) => void
  onRemove: (key: string) => void
}) {
  const t = spaOrderI18n.useT()
  if (lines.length === 0) return <EmptyState title={t('pos.cart.empty')} />

  return (
    <ul className="space-y-2">
      {lines.map((l, i) => (
        <li key={l.key} className="rounded-lg border p-2.5" style={{ borderColor: SPA.border, background: SPA.surface2 }}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium" style={{ color: SPA.fg }}>{l.name}</p>
              <p className="text-xs" style={{ color: SPA.muted }}>
                {t(`kind.${l.kind}` as never)} · {vnd(l.unit_price)}
              </p>
            </div>
            <div className="text-right">
              <p className="spa-num text-sm font-semibold" style={{ color: SPA.gold, fontVariantNumeric: 'tabular-nums' }}>
                {vnd(amounts[i] ?? 0)}
              </p>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={t('pos.cart.remove')}
                onClick={() => onRemove(l.key)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          </div>

          {l.kind === 'tru_buoi' ? null : (
            <div className="mt-2 grid grid-cols-[auto_1fr] items-center gap-2">
              <div className="flex items-center gap-1">
                <Button type="button" size="sm" variant="outline" aria-label="-" onClick={() => onChange(l.key, { qty: Math.max(1, l.qty - 1) })}>
                  <Minus className="size-3" />
                </Button>
                <Input
                  className="h-8 w-14 text-center"
                  inputMode="decimal"
                  aria-label={t('pos.cart.qty')}
                  value={l.qty}
                  onChange={(e) => {
                    const n = Number(e.target.value.replace(',', '.'))
                    onChange(l.key, { qty: Number.isFinite(n) && n > 0 ? n : 1 })
                  }}
                />
                <Button type="button" size="sm" variant="outline" aria-label="+" onClick={() => onChange(l.key, { qty: l.qty + 1 })}>
                  <Plus className="size-3" />
                </Button>
              </div>
              <Input
                className="h-8"
                inputMode="numeric"
                placeholder={t('pos.cart.discount')}
                aria-label={t('pos.cart.discount')}
                value={l.discount || ''}
                onChange={(e) => onChange(l.key, { discount: parseMoney(e.target.value) })}
              />
            </div>
          )}

          {staff.length > 0 ? (
            <select
              className="mt-2 h-8 w-full rounded-md border bg-transparent px-2 text-xs"
              style={{ borderColor: SPA.border, color: SPA.body }}
              aria-label={t('common.staff')}
              value={l.staff_id ?? ''}
              onChange={(e) => onChange(l.key, { staff_id: e.target.value || undefined })}
            >
              <option value="">{t('common.staff')} — {t('common.none')}</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
