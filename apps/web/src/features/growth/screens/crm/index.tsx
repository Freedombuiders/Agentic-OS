// Pipeline CRM: Kanban lead, việc hôm nay, lịch tư vấn, đề xuất, số liệu phễu.
import { useSearchParams } from 'react-router'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useGrowthDb } from '../../growth-api'
import { ConsultPane } from './consult-pane'
import { FunnelPane } from './funnel-pane'
import { Kanban } from './kanban'
import { LeadDetail } from './lead-detail'
import { OfferPane } from './offer-pane'
import { TodoPane } from './todo-pane'
import { useCrm } from './use-crm'

const SUBS = [
  { id: 'kanban', label: 'Kanban lead' },
  { id: 'hom-nay', label: 'Cần làm hôm nay' },
  { id: 'tu-van', label: 'Lịch tư vấn' },
  { id: 'de-xuat', label: 'Đề xuất' },
  { id: 'phieu', label: 'Số liệu phễu' },
] as const

export function CrmScreen() {
  const db = useGrowthDb()
  const crm = useCrm()
  const [params, setParams] = useSearchParams()
  if (!db) return null
  const raw = params.get('sub')
  const sub = SUBS.some((s) => s.id === raw) ? raw! : 'kanban'
  const id = params.get('id') ?? ''
  const nav = (s: string, i = '') => {
    const next = new URLSearchParams(params)
    next.set('sub', s)
    if (i) next.set('id', i)
    else next.delete('id')
    setParams(next)
  }
  const setId = (i: string) => {
    const next = new URLSearchParams(params)
    if (i) next.set('id', i)
    else next.delete('id')
    setParams(next, { replace: true })
  }
  // id= dùng chung: lead ở Kanban, phiếu tư vấn/đề xuất ở tab tương ứng.
  const leadId = sub === 'kanban' && db.get('lead', id) ? id : ''
  return (
    <div className="space-y-4">
      {crm.dialogs}
      <Tabs value={sub} onValueChange={(v) => nav(v)}>
        <div className="overflow-x-auto">
          <TabsList>
            {SUBS.map((s) => (
              <TabsTrigger key={s.id} value={s.id} className="text-xs">
                {s.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>
      {sub === 'kanban' && <Kanban crm={crm} selected={leadId} onOpen={setId} />}
      {sub === 'hom-nay' && <TodoPane onOpenSub={(s, i) => (s === 'kanban' ? nav('kanban', i) : nav(s, i))} />}
      {sub === 'tu-van' && <ConsultPane crm={crm} selected={id} onOpen={setId} />}
      {sub === 'de-xuat' && <OfferPane crm={crm} selected={id} onOpen={setId} />}
      {sub === 'phieu' && <FunnelPane />}
      <Sheet open={!!leadId} onOpenChange={(o) => !o && setId('')}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>Lead</SheetTitle>
            <SheetDescription>Giai đoạn, điểm lead, thông tin — tự lưu vào vault.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">{leadId && <LeadDetail key={leadId} id={leadId} crm={crm} onClose={() => setId('')} onOpenSub={nav} />}</div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
