// B5 · Marketing & Sales (step4 của plugin) — trừ lead/tư vấn/đề xuất (tab Pipeline CRM): chọn WHO, hành trình, thông điệp, 10 chủ đề, kênh + sổ chi phí, phễu (tóm tắt), đo lường KPI.
import { useState } from 'react'
import { useGrowthDb } from '../../growth-api'
import { SimpleSelect, SubTabs, useSubTab } from '../features/parts'
import { ChannelTab, ContentTab, MessageTab } from './content'
import { KpiTab, LeadSummaryTab } from './kpi'
import { JourneyTab, NoCampaign, WhoPickTab } from './plan'

const ITEMS = [
  { value: 'who', label: '4.1 Chọn WHO' },
  { value: 'journey', label: '4.2 Hành trình mua' },
  { value: 'msg', label: '4.3 Thông điệp' },
  { value: 'content', label: '4.4 10 chủ đề' },
  { value: 'channel', label: '4.5 Hai kênh & chi phí' },
  { value: 'funnel', label: '4.6 Phễu lead' },
  { value: 'kpi', label: '4.10 Đo lường' },
]

export function MarketingScreen() {
  const db = useGrowthDb()!
  const [sub, setSub] = useSubTab('who', ITEMS.map((i) => i.value))
  const camps = db.list('campaign').sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const [cid, setCid] = useState(camps[0]?.id ?? '')
  const camp = camps.find((c) => c.id === cid) ?? camps[0]
  const needCamp = ['journey', 'msg', 'content', 'channel']
  return (
    <div className="space-y-4">
      <SubTabs value={sub} onChange={setSub} items={ITEMS} />
      {camps.length > 0 && sub !== 'who' && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          Chiến dịch:
          <SimpleSelect className="w-72" value={camp?.id ?? ''} onChange={setCid} options={camps.map((c) => ({ value: c.id, label: `${c.name} · ${c.whoSnapshot?.code ?? ''}` }))} />
        </div>
      )}
      {sub === 'who' && <WhoPickTab camp={camp} setCid={setCid} />}
      {needCamp.includes(sub) && !camp && <NoCampaign />}
      {sub === 'journey' && camp && <JourneyTab key={camp.id} camp={camp} />}
      {sub === 'msg' && camp && <MessageTab key={camp.id} camp={camp} />}
      {sub === 'content' && camp && <ContentTab key={camp.id} camp={camp} />}
      {sub === 'channel' && camp && <ChannelTab key={camp.id} camp={camp} />}
      {sub === 'funnel' && <LeadSummaryTab camp={camp} />}
      {sub === 'kpi' && <KpiTab key={camp?.id ?? ''} camp={camp} />}
    </div>
  )
}
