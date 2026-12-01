import { useNavigate } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Callout, Empty, Section, Stat } from '../../ui/common'
import { useGrowthDb } from '../../growth-api'
import { buildTodos, type TodoItem } from '../../domain/crm'
import { dateVi, today } from '../../lib/format'
import { growthHref } from '../../routes'

const KIND: Record<TodoItem['kind'], string> = { research: '📞 Hẹn liên hệ', consultation: '🗓 Tư vấn', offer: '📄 Đề xuất', installment: '💰 Thu phí' }

export function TodoPane({ onOpenSub }: { onOpenSub: (sub: string, id: string) => void }) {
  const db = useGrowthDb()!
  const navigate = useNavigate()
  const items = buildTodos({ research: db.list('researchProfile'), consultations: db.list('consultation'), offers: db.list('offer'), contracts: db.list('contract'), leads: db.list('lead'), customers: db.list('customer') })
  const late = items.filter((i) => i.tone === 'late').length
  const go = (i: TodoItem) => {
    if (i.open.tab === 'crm') onOpenSub(i.open.params.sub ?? 'kanban', i.open.params.id ?? '')
    else navigate(growthHref(i.open.tab, i.open.params))
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Việc hôm nay + quá hạn" value={items.length} />
        <Stat label="Quá hạn" value={late} tone={late ? 'bad' : 'good'} />
        <Stat label="Hôm nay" value={items.length - late} hint={dateVi(today())} />
      </div>
      <Section title="Cần làm hôm nay" description="Hẹn liên hệ hồ sơ Bước 0, lịch tư vấn, đề xuất đã gửi ≥ 3 ngày chưa phản hồi, đợt thanh toán tới hạn chưa thu.">
        {items.length === 0 ? (
          <Empty>Không có việc nào tới hạn. Đặt “Hẹn liên hệ lần sau” ở hồ sơ Bước 0 hoặc đặt lịch tư vấn cho lead.</Empty>
        ) : (
          <ul className="divide-y">
            {items.map((i) => (
              <li key={`${i.kind}:${i.id}`}>
                <button type="button" onClick={() => go(i)} className="flex w-full flex-wrap items-center gap-2 py-2 text-left text-sm hover:bg-muted/50">
                  <span className="w-28 shrink-0 text-xs">{KIND[i.kind]}</span>
                  <b className="min-w-0 flex-1">{i.title}</b>
                  <span className="text-xs text-muted-foreground">{i.detail}</span>
                  <Badge variant={i.tone === 'late' ? 'destructive' : 'secondary'}>{i.tone === 'late' ? `quá hạn ${dateVi(i.date)}` : 'hôm nay'}</Badge>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Callout tone="info">Lead và khách không có ô “hẹn liên hệ” riêng (giống plugin), nên việc của họ lấy từ lịch tư vấn, đề xuất và lịch thanh toán.</Callout>
    </div>
  )
}
