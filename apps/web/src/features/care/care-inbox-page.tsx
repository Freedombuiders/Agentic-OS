import { useSearchParams } from 'react-router'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ChatPanel } from './chat-panel'
import { ConversationList } from './conversation-list'
import { CustomerProfile } from './customer-profile'
import { InboxAlerts } from './inbox-alerts'
import { useState } from 'react'
import { BotsTab } from './bots-tab'
import { SimulateTab } from './simulate-tab'
import { AccountsTab } from './accounts-tab'
import { RulesTab } from './rules-tab'
import { ActivityTab } from './activity-tab'

const TABS = ['inbox', 'bots', 'simulate', 'accounts', 'rules', 'activity'] as const
type TabKey = (typeof TABS)[number]

function Inbox() {
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [infoOpen, setInfoOpen] = useState(true)
  const [account, setAccount] = useState<string | null>(null)
  // Mobile: có chọn thì hiện chat, không thì hiện danh sách. Desktop: danh sách + chat (+ cột thông tin bật/tắt được).
  return (
    <div className="flex h-full min-h-[28rem] flex-col overflow-hidden rounded-lg border bg-background">
      <InboxAlerts />
      <div
        className={`grid min-h-0 flex-1 grid-cols-1 ${infoOpen && selectedId != null ? 'lg:grid-cols-[21rem_minmax(0,1fr)_19rem]' : 'lg:grid-cols-[21rem_minmax(0,1fr)]'}`}
      >
        <div className={`min-h-0 border-r ${selectedId != null ? 'hidden lg:block' : ''}`}>
          <ConversationList account={account} onAccountChange={(id) => { setAccount(id); setSelectedId(null) }} selectedId={selectedId} onSelect={setSelectedId} />
        </div>
        <div className={`min-h-0 ${selectedId != null ? '' : 'hidden lg:block'}`}>
          <ChatPanel conversationId={selectedId} onBack={() => setSelectedId(null)} infoOpen={infoOpen} onToggleInfo={() => setInfoOpen((v) => !v)} />
        </div>
        {infoOpen && selectedId != null ? (
          <div className="hidden min-h-0 border-l lg:block">
            <CustomerProfile conversationId={selectedId} />
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function CareInboxPage() {
  // Tab nằm trên URL (?tab=bots): chia sẻ được link, nút Back chạy đúng. Mặc định là Hộp thư.
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: TabKey = (TABS as readonly string[]).includes(raw ?? '') ? (raw as TabKey) : 'inbox'
  const change = (v: string) => setParams(v === 'inbox' ? {} : { tab: v })
  return (
    <Tabs value={tab} onValueChange={change} className="flex min-h-0 flex-1 flex-col gap-3 p-4 lg:px-6">
      <TabsList className="self-start">
        <TabsTrigger value="inbox">Hộp thư</TabsTrigger>
        <TabsTrigger value="bots">Bot & phân công</TabsTrigger>
        <TabsTrigger value="simulate">Giả lập</TabsTrigger>
        <TabsTrigger value="accounts">Nick Zalo</TabsTrigger>
        <TabsTrigger value="rules">Quy tắc</TabsTrigger>
        <TabsTrigger value="activity">Nhật ký</TabsTrigger>
      </TabsList>
      <TabsContent value="inbox" className="min-h-0 flex-1"><Inbox /></TabsContent>
      <TabsContent value="bots"><BotsTab /></TabsContent>
      <TabsContent value="simulate"><SimulateTab /></TabsContent>
      <TabsContent value="accounts"><AccountsTab /></TabsContent>
      <TabsContent value="rules"><RulesTab /></TabsContent>
      <TabsContent value="activity"><ActivityTab /></TabsContent>
    </Tabs>
  )
}
