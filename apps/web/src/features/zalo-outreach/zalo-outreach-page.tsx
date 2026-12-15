import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { OUTREACH_TAB_ALIASES, useAliasedParam } from '@/lib/tab-alias'
import { Page, PageTitle } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useAccounts } from '@/features/care/care-api'
import { CONNECTION, nickName } from '@/features/care/nick-utils'
import { ZaloAvatar } from '@/features/care/zalo-avatar'
import { careI18n } from '@/i18n/care'
import { zaloOutreachI18n } from '@/i18n/zalo-outreach'
import { BroadcastsTab } from './broadcasts-tab'
import { CampaignsTab } from './campaigns-tab'
import { FriendsTab } from './friends-tab'
import { GroupsTab } from './groups-tab'
import { MembersTab, type CampaignPrefill } from './members-tab'
import { OUTREACH_TABS, type OutreachTab } from './routes'
import { EmptyState } from './shared-ui'

const DEFAULT_TAB: OutreachTab = 'groups'

/** Nội dung Broadcasts (nhóm, quét thành viên, gửi tin hàng loạt, chiến dịch 1-1, bạn bè) nhúng trong tab Zalo Care. */
export function ZaloOutreachPanel({ tabParam = 'sub' }: { tabParam?: string }) {
  const tr = zaloOutreachI18n.useT()
  const tc = careI18n.useT()
  const [params, setParams] = useSearchParams()
  const accounts = useAccounts()
  const [bcPrefill, setBcPrefill] = useState<string[] | null>(null)
  const [campPrefill, setCampPrefill] = useState<CampaignPrefill | null>(null)
  const clearBc = useCallback(() => setBcPrefill(null), [])
  const clearCamp = useCallback(() => setCampPrefill(null), [])

  const list = (accounts.data?.accounts ?? []).filter((a) => a.channel !== 'pancake') // page Pancake không gửi hàng loạt Zalo được
  const rawTab = useAliasedParam(tabParam, OUTREACH_TAB_ALIASES)
  const tab = (OUTREACH_TABS.find((t) => t.id === rawTab)?.id ?? DEFAULT_TAB) as OutreachTab
  const nickParam = params.get('nick')
  const nick = list.find((a) => a.id === nickParam) ?? list.find((a) => a.connection === 'connected') ?? list[0] ?? null

  // Nick lấy mặc định thì ghi lên URL để link chia sẻ được.
  useEffect(() => {
    if (nick && nick.id !== nickParam) {
      setParams((p) => {
        const n = new URLSearchParams(p)
        n.set('nick', nick.id)
        return n
      }, { replace: true })
    }
  }, [nick, nickParam, setParams])

  const go = useCallback(
    (t: OutreachTab) =>
      setParams((p) => {
        const n = new URLSearchParams(p)
        n.set(tabParam, t)
        return n
      }),
    [setParams, tabParam],
  )
  const pickNick = (id: string) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      n.set('nick', id)
      return n
    })

  if (!accounts.data) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }
  if (!nick) {
    return (
      <EmptyState title={tr('page.noAccountsTitle')} hint={tr('page.noAccountsHint')}>
        <Button size="sm" variant="outline" className="mt-2" onClick={() => setParams({ tab: 'accounts' })}>
          {tc('tab.accounts')}
        </Button>
      </EmptyState>
    )
  }
  const connected = nick.connection === 'connected'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label={tr('page.title')} className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-[10px] border bg-muted p-[3px]">
          {OUTREACH_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => go(t.id)}
              className={`shrink-0 rounded-[8px] px-3 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors ${tab === t.id ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {tr(t.labelKey)}
            </button>
          ))}
        </div>
        <Select value={nick.id} onValueChange={pickNick}>
          <SelectTrigger className="h-9 w-64 bg-card">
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
      </div>
      <div>
        {tab === 'groups' ? (
          <GroupsTab accountId={nick.id} connected={connected} onScanStarted={() => go('members')} onBroadcast={(ids) => { setBcPrefill(ids); go('broadcasts') }} />
        ) : null}
        {tab === 'members' ? (
          <MembersTab accountId={nick.id} connected={connected} onCampaign={(p) => { setCampPrefill(p); go('campaigns') }} />
        ) : null}
        {tab === 'broadcasts' ? (
          <BroadcastsTab accountId={nick.id} connected={connected} prefill={bcPrefill} onPrefillUsed={clearBc} />
        ) : null}
        {tab === 'campaigns' ? (
          <CampaignsTab accountId={nick.id} connected={connected} prefill={campPrefill} onPrefillUsed={clearCamp} />
        ) : null}
        {tab === 'friends' ? (
          <FriendsTab accountId={nick.id} connected={connected} />
        ) : null}
      </div>
    </div>
  )
}

export function ZaloOutreachPage() {
  const tr = zaloOutreachI18n.useT()
  return (
    <Page>
      <PageTitle
        title={tr('page.title')}
        description={tr('page.desc')}
      />
      <ZaloOutreachPanel tabParam="tab" />
    </Page>
  )
}
