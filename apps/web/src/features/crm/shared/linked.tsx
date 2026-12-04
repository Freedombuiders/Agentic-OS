// Khối liên kết dùng ở hồ sơ khách/công ty: danh sách cơ hội, hợp đồng, tạo nhanh cơ hội.
import { useState } from 'react'
import { Link } from 'react-router'
import { type CrmContract, type CrmDeal } from '@aios/shared'
import { useLocale } from '@/lib/i18n'
import { crmI18n } from '@/i18n/crm'
import { contractStatusLabel, stageLabel } from '../lib/labels'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { crmApi, useCrmMutation, useCrmSettings } from '../crm-api'
import { crmHref } from '../routes'
import { dateVi, money } from '../lib/format'
import { MoneyInput } from './fields'

export function DealList({ deals }: { deals: CrmDeal[] }) {
  const t = crmI18n.useT()
  const locale = useLocale()
  const { settings } = useCrmSettings()
  if (!deals.length) return <p className="text-sm text-muted-foreground">{t('linked.noDeals')}</p>
  return (
    <ul className="divide-y rounded-lg border text-sm">
      {deals.map((d) => (
        <li key={d.id}>
          <Link to={crmHref('pipeline', { id: d.id })} className="flex items-center justify-between gap-2 px-2.5 py-1.5 hover:bg-muted/50">
            <span className="min-w-0">
              <span className="block truncate">{d.title}</span>
              <span className="text-[11px] text-muted-foreground">
                {stageLabel(settings.stages.find((s) => s.id === d.stage)?.label ?? d.stage, locale)}
                {d.expectedClose && ` · ${t('linked.expectedDate', { date: dateVi(d.expectedClose, locale) })}`}
              </span>
            </span>
            <span className="shrink-0 tabular-nums">{money(d.valueVnd, '—', locale)}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function ContractList({ contracts }: { contracts: CrmContract[] }) {
  const t = crmI18n.useT()
  const locale = useLocale()
  if (!contracts.length) return <p className="text-sm text-muted-foreground">{t('linked.noContracts')}</p>
  return (
    <ul className="divide-y rounded-lg border text-sm">
      {contracts.map((c) => (
        <li key={c.id}>
          <Link to={crmHref('contracts', { id: c.id })} className="block px-2.5 py-1.5 hover:bg-muted/50">
            <span className="flex items-center justify-between gap-2">
              <span className="truncate">
                {c.code} · {c.title}
              </span>
              <span className="shrink-0 tabular-nums">{money(c.valueVnd, '—', locale)}</span>
            </span>
            <span className="text-[11px] text-muted-foreground">
              {t('linked.contractSummary', {
                status: contractStatusLabel(c.status, locale),
                paid: money(c.paidVnd, undefined, locale),
                remaining: money(c.remainingVnd, '—', locale),
              })}
              {c.overduePayments > 0 && (
                <span className="text-destructive">
                  {' · '}
                  {t(c.overduePayments === 1 ? 'linked.overdueOne' : 'linked.overdueMany', { count: c.overduePayments })}
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Create nhanh cơ hội cho khách/công ty: tên + giá trị. */
export function QuickDealForm({ contactId, companyId, owner, onDone }: { contactId?: number | null; companyId?: number | null; owner?: string; onDone: () => void }) {
  const t = crmI18n.useT()
  const { settings } = useCrmSettings()
  const [title, setTitle] = useState('')
  const [value, setValue] = useState<number | null>(null)
  const create = useCrmMutation(crmApi.createDeal, { success: t('linked.dealCreated') })
  const stage = settings.stages.find((s) => s.kind === 'open')?.id
  return (
    <div className="flex flex-wrap items-start gap-1.5 rounded-lg border p-2">
      <Input className="min-w-40 flex-1" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('linked.dealNamePlaceholder')} />
      <MoneyInput className="w-36" value={value} onChange={setValue} />
      <Button size="sm" className="h-9" disabled={!title.trim() || create.isPending} onClick={() => create.mutate([{ title: title.trim(), valueVnd: value, stage, contactId: contactId ?? null, companyId: companyId ?? null, owner: owner || settings.userName }], { onSuccess: onDone })}>
        {t('common.create')}
      </Button>
      <Button size="sm" variant="ghost" className="h-9" onClick={onDone}>
        {t('common.cancel')}
      </Button>
    </div>
  )
}
