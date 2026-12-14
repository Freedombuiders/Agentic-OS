// Lenxy SMP — form lập phiếu thu / phiếu chi.
import { useState } from 'react'
import { X } from 'lucide-react'
import type { SpaCashCategory, SpaCashKind } from '@aios/shared'
import { spaFinanceI18n } from '@/i18n/spa-finance'
import { SpaButton, SpaPanel, spaFieldClass, todayIso } from './parts'
import { useSpaCreateCash } from './api'

const METHODS = ['tien_mat', 'chuyen_khoan', 'the_atm', 'visa_master', 'momo', 'mpos', 'khac'] as const

export function SpaCashForm({ kind, categories, onClose }: { kind: SpaCashKind; categories: SpaCashCategory[]; onClose: () => void }) {
  const t = spaFinanceI18n.useT()
  const mine = categories.filter((c) => c.kind === kind)
  const [amount, setAmount] = useState('')
  const [categoryId, setCategoryId] = useState(mine[0]?.id ?? '')
  const [method, setMethod] = useState<string>('tien_mat')
  const [partner, setPartner] = useState('')
  const [reason, setReason] = useState('')
  const [date, setDate] = useState(todayIso())
  const [error, setError] = useState<string | null>(null)
  const create = useSpaCreateCash()

  function submit() {
    const value = Math.round(Number(amount.replace(/[^\d-]/g, '')))
    if (!Number.isFinite(value) || value <= 0) {
      setError(t('cash.form.amountRequired'))
      return
    }
    setError(null)
    create.mutate(
      {
        kind,
        amount: value,
        category_id: categoryId || null,
        method,
        partner_name: partner || null,
        reason: reason || null,
        entry_at: `${date}T12:00:00.000Z`,
      },
      { onSuccess: onClose, onError: (e) => setError(e instanceof Error ? e.message : null) },
    )
  }

  return (
    <SpaPanel
      title={kind === 'thu' ? t('cash.form.title.thu') : t('cash.form.title.chi')}
      action={
        <button type="button" onClick={onClose} aria-label={t('cash.form.cancel')} className="rounded p-1" style={{ color: 'var(--spa-fg-muted)' }}>
          <X className="size-4" aria-hidden />
        </button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs" style={{ color: 'var(--spa-fg-label)' }}>
          {t('cash.form.amount')}
          <input className={`${spaFieldClass} mt-1 spa-num`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </label>
        <label className="text-xs" style={{ color: 'var(--spa-fg-label)' }}>
          {t('cash.form.category')}
          <select className={`${spaFieldClass} mt-1`} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            {mine.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        <label className="text-xs" style={{ color: 'var(--spa-fg-label)' }}>
          {t('cash.form.method')}
          <select className={`${spaFieldClass} mt-1`} value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map((m) => (
              <option key={m} value={m}>{t(`pm.${m}`)}</option>
            ))}
          </select>
        </label>
        <label className="text-xs" style={{ color: 'var(--spa-fg-label)' }}>
          {t('cash.form.partner')}
          <input className={`${spaFieldClass} mt-1`} value={partner} onChange={(e) => setPartner(e.target.value)} />
        </label>
        <label className="text-xs sm:col-span-1" style={{ color: 'var(--spa-fg-label)' }}>
          {t('cash.form.reason')}
          <input className={`${spaFieldClass} mt-1`} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <label className="text-xs" style={{ color: 'var(--spa-fg-label)' }}>
          {t('cash.form.date')}
          <input type="date" className={`${spaFieldClass} mt-1`} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      {error ? <p className="mt-3 text-xs" style={{ color: 'var(--spa-danger)' }}>{error}</p> : null}
      <div className="mt-4 flex gap-2">
        <SpaButton onClick={submit} disabled={create.isPending}>{t('cash.form.save')}</SpaButton>
        <SpaButton tone="ghost" onClick={onClose}>{t('cash.form.cancel')}</SpaButton>
      </div>
    </SpaPanel>
  )
}
