// Khối "Commission nhân viên": 4 vai trò, 2 chế độ chung, luôn hiện số tiền phòng khám còn lại.
import { useMemo } from 'react'
import type { SpaCommissionBasis, SpaCommissionRuleInput, SpaStaffRole } from '@aios/shared'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { spaCatalogI18n } from '@/i18n/spa-catalog'
import { SpaCard, spaFieldStyle, spaMoney } from './ui'

const { useT } = spaCatalogI18n

/** Đúng 4 vai trò nhận hoa hồng theo 02-data-model.md mục 2.8. */
export const SPA_COMMISSION_ROLES: SpaStaffRole[] = ['ke_toan', 'ktv', 'marketing', 'tu_van']

export interface SpaCommissionDraft {
  basis: SpaCommissionBasis
  /** Theo vai trò: tiền tour (đồng) khi basis = tien_tour, hoặc % khi basis = phan_tram. */
  values: Record<SpaStaffRole, number>
}

export const emptyCommissionDraft = (): SpaCommissionDraft => ({
  basis: 'tien_tour',
  values: { ke_toan: 0, ktv: 0, marketing: 0, tu_van: 0 },
})

/** Dữ liệu server → bản nháp của form. Chế độ chung lấy theo dòng đầu tiên có cấu hình. */
export function commissionToDraft(rules: SpaCommissionRuleInput[] | undefined): SpaCommissionDraft {
  const draft = emptyCommissionDraft()
  if (!rules?.length) return draft
  draft.basis = rules[0]!.basis
  for (const r of rules) {
    draft.values[r.role] = draft.basis === 'tien_tour' ? (r.amount ?? 0) : (r.rate ?? 0)
  }
  return draft
}

/** Bản nháp → body của PUT /services/:id/commission. Vai trò để 0 thì bỏ hẳn. */
export function draftToCommission(d: SpaCommissionDraft): SpaCommissionRuleInput[] {
  return SPA_COMMISSION_ROLES.filter((role) => (d.values[role] ?? 0) > 0).map((role) =>
    d.basis === 'tien_tour'
      ? { role, basis: 'tien_tour' as const, amount: Math.round(d.values[role]) }
      : { role, basis: 'phan_tram' as const, rate: d.values[role] },
  )
}

/** Tổng hoa hồng cho một lượt bán ở mức giá đang đặt. */
export function commissionTotal(d: SpaCommissionDraft, price: number): number {
  return SPA_COMMISSION_ROLES.reduce((sum, role) => {
    const v = d.values[role] ?? 0
    return sum + (d.basis === 'tien_tour' ? Math.round(v) : Math.round((price * v) / 100))
  }, 0)
}

export function SpaCommissionBlock({
  draft,
  price,
  onChange,
}: {
  draft: SpaCommissionDraft
  price: number
  onChange: (next: SpaCommissionDraft) => void
}) {
  const t = useT()
  const total = useMemo(() => commissionTotal(draft, price), [draft, price])
  const left = price - total
  const over = total > price && price > 0

  const setValue = (role: SpaStaffRole, raw: string) => {
    const n = Number(raw.replace(/[^\d.]/g, ''))
    const values = { ...draft.values }
    values[role] = Number.isFinite(n) ? n : 0
    onChange({ ...draft, values })
  }

  return (
    <SpaCard>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-medium" style={{ color: 'var(--spa-fg)' }}>
            {t('comm.title')}
          </p>
          <p className="mt-1 max-w-md text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
            {t('comm.desc')}
          </p>
        </div>
        <div>
          <Label className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
            {t('comm.basis')}
          </Label>
          <ToggleGroup
            type="single"
            variant="outline"
            value={draft.basis}
            onValueChange={(v) => v && onChange({ ...draft, basis: v as SpaCommissionBasis })}
          >
            <ToggleGroupItem value="tien_tour">{t('comm.basis.tien_tour')}</ToggleGroupItem>
            <ToggleGroupItem value="phan_tram">{t('comm.basis.phan_tram')}</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {SPA_COMMISSION_ROLES.map((role) => {
          const v = draft.values[role] ?? 0
          const money = draft.basis === 'tien_tour' ? Math.round(v) : Math.round((price * v) / 100)
          return (
            <div key={role}>
              <Label htmlFor={`comm-${role}`} className="mb-1 block text-xs" style={{ color: 'var(--spa-fg-label)' }}>
                {t(`comm.role.${role}` as 'comm.role.ktv')}
              </Label>
              <Input
                id={`comm-${role}`}
                inputMode="decimal"
                className="spa-num"
                style={spaFieldStyle}
                value={v === 0 ? '' : String(v)}
                placeholder="0"
                onChange={(e) => setValue(role, e.target.value)}
                aria-describedby={`comm-${role}-hint`}
              />
              <p id={`comm-${role}-hint`} className="mt-1 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
                {draft.basis === 'tien_tour' ? t('comm.amount') : `${t('comm.rate')} · ${spaMoney(money)}`}
              </p>
            </div>
          )
        })}
      </div>

      <div
        className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2"
        style={{ background: 'var(--spa-surface-2)' }}
      >
        <span className="text-sm" style={{ color: 'var(--spa-fg-muted)' }}>
          {t('comm.totalOut')}: <strong className="spa-num">{spaMoney(total)}</strong> · {t('comm.onPrice', { price: spaMoney(price) })}
        </span>
        <span className="text-sm" style={{ color: over ? 'var(--spa-danger)' : 'var(--spa-fg)' }}>
          {t('comm.clinicLeft')}: <strong className="spa-num">{spaMoney(left)}</strong>
        </span>
      </div>
      {over ? (
        <p className="mt-2 text-xs" style={{ color: 'var(--spa-danger)' }} role="alert">
          {t('comm.overflow')}
        </p>
      ) : null}
    </SpaCard>
  )
}
