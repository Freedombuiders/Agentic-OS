import { useSearchParams } from 'react-router'
import { PageTitle } from '@/components/page-header'
import { AccountStrip } from './account-strip'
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
import { ZaloOutreachPanel } from '@/features/zalo-outreach/zalo-outreach-page'
import { careI18n } from '@/i18n/care'

const TABS = ['inbox', 'broadcasts', 'bots', 'simulate', 'accounts', 'rules', 'activity'] as const
type TabKey = (typeof TABS)[number]

function Inbox() {
  // ?c=<id hội thoại>: mở thẳng một hội thoại (vd từ trang Nhóm & gửi hàng loạt).
  const [params] = useSearchParams()
  const [selectedId, setSelectedId] = useState<number | null>(() => {
    const c = Number(params.get('c'))
    return Number.isInteger(c) && c > 0 ? c : null
  })
  const [infoOpen, setInfoOpen] = useState(true)
  const [account, setAccount] = useState<string | null>(null)
  // Mobile: có chọn thì hiện chat, không thì hiện danh sách. Desktop: danh sách + chat (+ cột thông tin bật/tắt được).
  return (
    <div className="flex h-full min-h-[28rem] flex-col gap-2 md:min-h-0">
      <AccountStrip selectedAccount={account} onSelectAccount={(id) => { setAccount(id); setSelectedId(null) }} />
      <InboxAlerts />
      <div
        className={`grid min-h-0 flex-1 grid-cols-1 gap-2 ${infoOpen && selectedId != null ? 'lg:grid-cols-[19rem_minmax(0,1fr)_17.5rem]' : 'lg:grid-cols-[19rem_minmax(0,1fr)]'}`}
      >
        <div className={`min-h-0 overflow-hidden rounded-[12px] border bg-card shadow-xs ${selectedId != null ? 'hidden lg:block' : ''}`}>
          <ConversationList account={account} onAccountChange={(id) => { setAccount(id); setSelectedId(null) }} selectedId={selectedId} onSelect={setSelectedId} />
        </div>
        <div className={`min-h-0 overflow-hidden rounded-[12px] border bg-card shadow-xs ${selectedId != null ? '' : 'hidden lg:block'}`}>
          <ChatPanel conversationId={selectedId} onBack={() => setSelectedId(null)} infoOpen={infoOpen} onToggleInfo={() => setInfoOpen((v) => !v)} />
        </div>
        {infoOpen && selectedId != null ? (
          <div className="hidden min-h-0 overflow-hidden rounded-[12px] border bg-card shadow-xs lg:block">
            <CustomerProfile conversationId={selectedId} />
          </div>
        ) : null}
      </div>
    </div>
  )
}

const TAB_KEYS = {
  inbox: 'tab.inbox',
  broadcasts: 'tab.broadcasts',
  bots: 'tab.bots',
  simulate: 'tab.simulate',
  accounts: 'tab.accounts',
  rules: 'tab.rules',
  activity: 'tab.activity',
} as const satisfies Record<TabKey, keyof typeof careI18n.messages>

export function CareInboxPage() {
  const t = careI18n.useT()
  // Tab on the URL (?tab=bots): links are shareable, Back works. Default is Inbox.
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: TabKey = (TABS as readonly string[]).includes(raw ?? '') ? (raw as TabKey) : 'inbox'
  const change = (v: string) => setParams(v === 'inbox' ? {} : { tab: v })
  return (
    <Tabs value={tab} onValueChange={change} className="flex min-h-0 w-full flex-1 flex-col gap-2 px-3 pt-2.5 lg:px-5">
      <PageTitle
        title={t('page.title')}
        description={t('page.description')}
        actions={
          <TabsList className="h-auto flex-wrap rounded-[9px] border bg-muted p-[2px]">
            {TABS.map((k) => (
              <TabsTrigger key={k} value={k} className="h-[26px] rounded-[6px] px-2.5 text-[12px] data-[state=active]:bg-card data-[state=active]:shadow-xs">{t(TAB_KEYS[k])}</TabsTrigger>
            ))}
          </TabsList>
        }
      />
      <TabsContent value="inbox" className="mt-0 min-h-0 flex-1 pb-2.5"><Inbox /></TabsContent>
      <TabsContent value="broadcasts" className="mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4"><ZaloOutreachPanel tabParam="sub" /></TabsContent>
      <TabsContent value="bots" className="mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4"><BotsTab /></TabsContent>
      <TabsContent value="simulate" className="mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4"><SimulateTab /></TabsContent>
      <TabsContent value="accounts" className="mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4"><AccountsTab /></TabsContent>
      <TabsContent value="rules" className="mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4"><RulesTab /></TabsContent>
      <TabsContent value="activity" className="mt-0 flex min-h-0 flex-1 flex-col pb-2.5"><ActivityTab /></TabsContent>
    </Tabs>
  )
}
