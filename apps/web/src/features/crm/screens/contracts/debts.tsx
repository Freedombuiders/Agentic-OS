// Tab con "Công nợ": các đợt chưa thu sắp theo hạn.
import { Link } from 'react-router'
import type { CrmContract, CrmPayment } from '@aios/shared'
import { useLocale } from '@/lib/i18n'
import { crmI18n } from '@/i18n/crm'
import { Button } from '@/components/ui/button'
import { crmApi, useContracts, useCrmMutation } from '../../crm-api'
import { addDays, dateVi, money, today } from '../../lib/format'
import { crmHref } from '../../routes'
import { Empty, Section } from '../../ui/common'

type Item = { p: CrmPayment; c: CrmContract }

export function DebtsPane() {
  const tr = crmI18n.useT()
  const locale = useLocale()
  const q = useContracts({})
  const pay = useCrmMutation(crmApi.payPayment, { success: tr('contracts.paymentRecorded') })
  const items: Item[] = (q.data?.items ?? [])
    .filter((c) => c.status !== 'huy' && c.status !== 'nhap')
    .flatMap((c) => c.payments.filter((p) => !p.paidAt).map((p) => ({ p, c })))
    .sort((a, b) => a.p.dueDate.localeCompare(b.p.dueDate))
  const t = today()
  const soon = addDays(t, 7)
  const groups: { key: string; title: string; tone: string; list: Item[] }[] = [
    { key: 'overdue', title: tr('tasks.overdue'), tone: 'text-destructive', list: items.filter((i) => i.p.dueDate && i.p.dueDate < t) },
    { key: 'week', title: tr('tasks.next7Days'), tone: 'text-amber-600 dark:text-amber-400', list: items.filter((i) => i.p.dueDate >= t && i.p.dueDate <= soon) },
    { key: 'later', title: tr('tasks.later'), tone: '', list: items.filter((i) => !i.p.dueDate || i.p.dueDate > soon) },
  ]
  if (q.isLoading) return <p className="text-sm text-muted-foreground">{tr('common.loading')}</p>
  if (!items.length) return <Empty>{tr('contracts.debtsEmpty')}</Empty>
  return (
    <div className="space-y-3">
      {groups.filter((g) => g.list.length).map((g) => (
        <Section key={g.key} title={<span className={g.tone}>{g.title} ({g.list.length}) · {money(g.list.reduce((s, i) => s + i.p.amountVnd, 0), undefined, locale)}</span>}>
          <ul className="divide-y">
            {g.list.map(({ p, c }) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                <span className={`w-28 shrink-0 tabular-nums ${g.tone}`}>{dateVi(p.dueDate, locale) || tr('tasks.noDueDate')}</span>
                <div className="min-w-0 flex-1">
                  <Link className="font-medium hover:underline" to={crmHref('contracts', { id: c.id })}>{c.code}</Link>
                  <span className="text-muted-foreground"> · {p.label} · {c.contactName || c.companyName || c.title}</span>
                </div>
                <span className="font-medium tabular-nums">{money(p.amountVnd, undefined, locale)}</span>
                <Button size="sm" variant="outline" disabled={pay.isPending} onClick={() => pay.mutate([p.id, { paidAt: t }])}>{tr('contracts.markCollected')}</Button>
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </div>
  )
}
