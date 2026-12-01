import { useSearchParams } from 'react-router'
import { PageHeader } from '@/components/page-header'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ChatPanel } from './chat-panel'
import { ConversationList } from './conversation-list'
import { CustomerProfile } from './customer-profile'
import { ZaloStatusBanner } from './zalo-status-banner'
import { useState } from 'react'
import { BotsTab } from './bots-tab'
import { AccountsTab } from './accounts-tab'
import { RulesTab } from './rules-tab'
import { ActivityTab } from './activity-tab'

const TABS = ['inbox', 'bots', 'accounts', 'rules', 'activity'] as const
type TabKey = (typeof TABS)[number]

function Inbox() {
  const [selectedId, setSelectedId] = useState<number | null>(null)
  // Mobile: có chọn thì hiện chat, không thì hiện danh sách. Desktop: luôn hiện cả 3 cột.
  return (
    <div className="overflow-hidden rounded-lg border">
      <ZaloStatusBanner />
      <div className="grid h-[calc(100svh-19rem)] min-h-96 grid-cols-1 lg:grid-cols-[20rem_1fr_18rem]">
        <div className={`min-h-0 border-r ${selectedId != null ? 'hidden lg:block' : ''}`}>
          <ConversationList selectedId={selectedId} onSelect={setSelectedId} />
        </div>
        <div className={`min-h-0 ${selectedId != null ? '' : 'hidden lg:block'}`}>
          <ChatPanel conversationId={selectedId} onBack={() => setSelectedId(null)} />
        </div>
        <div className="hidden min-h-0 border-l lg:block">
          <CustomerProfile conversationId={selectedId} />
        </div>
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
    <>
      <PageHeader title="Chăm sóc Zalo" description="Hộp thư Zalo: bot soạn nháp, bạn duyệt rồi mới gửi." />
      <Tabs value={tab} onValueChange={change} className="flex min-h-0 flex-1 flex-col gap-4 p-6">
        <TabsList className="self-start">
          <TabsTrigger value="inbox">Hộp thư</TabsTrigger>
          <TabsTrigger value="bots">Bot & phân công</TabsTrigger>
          <TabsTrigger value="accounts">Nick Zalo</TabsTrigger>
          <TabsTrigger value="rules">Quy tắc</TabsTrigger>
          <TabsTrigger value="activity">Nhật ký</TabsTrigger>
        </TabsList>
        <TabsContent value="inbox" className="min-h-0 flex-1"><Inbox /></TabsContent>
        <TabsContent value="bots"><BotsTab /></TabsContent>
        <TabsContent value="accounts"><AccountsTab /></TabsContent>
        <TabsContent value="rules"><RulesTab /></TabsContent>
        <TabsContent value="activity"><ActivityTab /></TabsContent>
      </Tabs>
    </>
  )
}
