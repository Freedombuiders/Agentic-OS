import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '@/components/page-header'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAccounts } from '@/features/care/care-api'
import { CONNECTION, nickName } from '@/features/care/nick-utils'
import { ZaloAvatar } from '@/features/care/zalo-avatar'
import { BroadcastsTab } from './broadcasts-tab'
import { CampaignsTab } from './campaigns-tab'
import { FriendsTab } from './friends-tab'
import { GroupsTab } from './groups-tab'
import { MembersTab, type CampaignPrefill } from './members-tab'
import { OUTREACH_TABS, type OutreachTab } from './routes'
import { EmptyState } from './shared-ui'

const DEFAULT_TAB: OutreachTab = 'nhom'

export function ZaloOutreachPage() {
  const [params, setParams] = useSearchParams()
  const accounts = useAccounts()
  const [bcPrefill, setBcPrefill] = useState<string[] | null>(null)
  const [campPrefill, setCampPrefill] = useState<CampaignPrefill | null>(null)
  const clearBc = useCallback(() => setBcPrefill(null), [])
  const clearCamp = useCallback(() => setCampPrefill(null), [])

  const list = accounts.data?.accounts ?? []
  const rawTab = params.get('tab')
  const tab = (OUTREACH_TABS.find((t) => t.id === rawTab)?.id ?? DEFAULT_TAB) as OutreachTab
  const nickParam = params.get('nick')
  const nick = list.find((a) => a.id === nickParam) ?? list.find((a) => a.connection === 'connected') ?? list[0] ?? null

  // Nick lấy mặc định thì ghi lên URL để link chia sẻ được.
  useEffect(() => {
    if (nick && nick.id !== nickParam) setParams((p) => { const n = new URLSearchParams(p); n.set('nick', nick.id); return n }, { replace: true })
  }, [nick, nickParam, setParams])

  const go = useCallback((t: OutreachTab) => setParams((p) => { const n = new URLSearchParams(p); n.set('tab', t); return n }), [setParams])
  const pickNick = (id: string) => setParams((p) => { const n = new URLSearchParams(p); n.set('nick', id); return n })

  if (!accounts.data) return <div className="space-y-3 p-4 lg:p-6"><Skeleton className="h-10 w-72" /><Skeleton className="h-64 w-full" /></div>
  if (!nick) {
    return (
      <div className="p-4 lg:p-6">
        <EmptyState title="Chưa có nick Zalo nào" hint="Thêm nick ở Chăm sóc khách, tab Nick Zalo, rồi quay lại đây." />
      </div>
    )
  }
  const connected = nick.connection === 'connected'

  return (
    <>
      <PageHeader
        description="Quét thành viên nhóm, gửi tin vào nhiều nhóm, nhắn 1-1 và kết bạn hàng loạt"
        actions={
          <Select value={nick.id} onValueChange={pickNick}>
            <SelectTrigger className="h-9 w-64">
              <SelectValue>
                <span className="flex items-center gap-2">
                  <ZaloAvatar src={nick.avatar} name={nickName(nick)} size={20} />
                  <span className="truncate">{nickName(nick)}</span>
                  <span className={`size-2 shrink-0 rounded-full ${CONNECTION[nick.connection].dot}`} />
                </span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {list.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  <span className="flex items-center gap-2">
                    <ZaloAvatar src={a.avatar} name={nickName(a)} size={20} />
                    {nickName(a)}
                    <span className={`size-2 rounded-full ${CONNECTION[a.connection].dot}`} />
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      <Tabs value={tab} onValueChange={(v) => go(v as OutreachTab)} className="flex min-h-0 flex-1 flex-col gap-3 px-4 pt-3 lg:px-6">
        <TabsList className="shrink-0 self-start">
          {OUTREACH_TABS.map((t) => <TabsTrigger key={t.id} value={t.id}>{t.label}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="nhom" className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
          <GroupsTab accountId={nick.id} connected={connected} onScanStarted={() => go('thanh-vien')} onBroadcast={(ids) => { setBcPrefill(ids); go('gui-nhom') }} />
        </TabsContent>
        <TabsContent value="thanh-vien" className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
          <MembersTab accountId={nick.id} connected={connected} onCampaign={(p) => { setCampPrefill(p); go('chien-dich') }} />
        </TabsContent>
        <TabsContent value="gui-nhom" className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
          <BroadcastsTab accountId={nick.id} connected={connected} prefill={bcPrefill} onPrefillUsed={clearBc} />
        </TabsContent>
        <TabsContent value="chien-dich" className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
          <CampaignsTab accountId={nick.id} connected={connected} prefill={campPrefill} onPrefillUsed={clearCamp} />
        </TabsContent>
        <TabsContent value="ban-be" className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
          <FriendsTab accountId={nick.id} connected={connected} />
        </TabsContent>
      </Tabs>
    </>
  )
}
