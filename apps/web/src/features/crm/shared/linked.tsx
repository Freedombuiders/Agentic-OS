// Khối liên kết dùng ở hồ sơ khách/công ty: danh sách cơ hội, hợp đồng, tạo nhanh cơ hội.
import { useState } from 'react'
import { Link } from 'react-router'
import { CRM_CONTRACT_STATUS_LABEL, type CrmContract, type CrmDeal } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { crmApi, useCrmMutation, useCrmSettings } from '../crm-api'
import { crmHref } from '../routes'
import { dateVi, money } from '../lib/format'
import { MoneyInput } from './fields'

export function DealList({ deals }: { deals: CrmDeal[] }) {
  const { settings } = useCrmSettings()
  if (!deals.length) return <p className="text-sm text-muted-foreground">Chưa có cơ hội.</p>
  return (
    <ul className="divide-y rounded-lg border text-sm">
      {deals.map((d) => (
        <li key={d.id}>
          <Link to={crmHref('pipeline', { id: d.id })} className="flex items-center justify-between gap-2 px-2.5 py-1.5 hover:bg-muted/50">
            <span className="min-w-0">
              <span className="block truncate">{d.title}</span>
              <span className="text-[11px] text-muted-foreground">
                {settings.stages.find((s) => s.id === d.stage)?.label ?? d.stage}
                {d.expectedClose && ` · dự kiến ${dateVi(d.expectedClose)}`}
              </span>
            </span>
            <span className="shrink-0 tabular-nums">{money(d.valueVnd, '—')}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function ContractList({ contracts }: { contracts: CrmContract[] }) {
  if (!contracts.length) return <p className="text-sm text-muted-foreground">Chưa có hợp đồng.</p>
  return (
    <ul className="divide-y rounded-lg border text-sm">
      {contracts.map((c) => (
        <li key={c.id}>
          <Link to={crmHref('hop-dong', { id: c.id })} className="block px-2.5 py-1.5 hover:bg-muted/50">
            <span className="flex items-center justify-between gap-2">
              <span className="truncate">
                {c.code} · {c.title}
              </span>
              <span className="shrink-0 tabular-nums">{money(c.valueVnd, '—')}</span>
            </span>
            <span className="text-[11px] text-muted-foreground">
              {CRM_CONTRACT_STATUS_LABEL[c.status]} · đã thu {money(c.paidVnd)} · còn lại {money(c.remainingVnd, '—')}
              {c.overduePayments > 0 && <span className="text-destructive"> · {c.overduePayments} đợt quá hạn</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Tạo nhanh cơ hội cho khách/công ty: tên + giá trị. */
export function QuickDealForm({ contactId, companyId, owner, onDone }: { contactId?: number | null; companyId?: number | null; owner?: string; onDone: () => void }) {
  const { settings } = useCrmSettings()
  const [title, setTitle] = useState('')
  const [value, setValue] = useState<number | null>(null)
  const create = useCrmMutation(crmApi.createDeal, { success: 'Đã tạo cơ hội.' })
  const stage = settings.stages.find((s) => s.kind === 'open')?.id
  return (
    <div className="flex flex-wrap items-start gap-1.5 rounded-lg border p-2">
      <Input className="min-w-40 flex-1" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tên cơ hội" />
      <MoneyInput className="w-36" value={value} onChange={setValue} />
      <Button size="sm" className="h-9" disabled={!title.trim() || create.isPending} onClick={() => create.mutate([{ title: title.trim(), valueVnd: value, stage, contactId: contactId ?? null, companyId: companyId ?? null, owner: owner || settings.userName }], { onSuccess: onDone })}>
        Tạo
      </Button>
      <Button size="sm" variant="ghost" className="h-9" onClick={onDone}>
        Huỷ
      </Button>
    </div>
  )
}
