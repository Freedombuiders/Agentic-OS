import { useSearchParams } from 'react-router'
import { MARKETING_CONTENT_TAB_ALIASES, useAliasedParam } from '@/lib/tab-alias'
import { Page, PageTitle } from '@/components/page-header'
import { cn } from '@/lib/utils'
import { marketingI18n } from '@/i18n/marketing'
import { ContentListTab } from './content/content-list'
import { LearningsTab } from './content/learnings-tab'
import { McpNotice, McpStatusControl } from './content/mcp-status'

const TABS = [{ id: 'library', labelKey: 'content.tab.library' }, { id: 'learn', labelKey: 'content.tab.learn' }] as const
type Tab = (typeof TABS)[number]['id']

export function ContentPage() {
  const t = marketingI18n.useT()
  const [, setParams] = useSearchParams()
  const raw = useAliasedParam('tab', MARKETING_CONTENT_TAB_ALIASES)
  const tab: Tab = TABS.some((item) => item.id === raw) ? (raw as Tab) : 'library'
  const go = (next: Tab) => setParams((p) => { const n = new URLSearchParams(p); if (next === 'library') n.delete('tab'); else n.set('tab', next); return n }, { replace: true })
  return (
    <Page>
      <PageTitle
        title={t('content.title')}
        description={t('content.description')}
        actions={
          <>
            <div role="tablist" className="flex w-fit gap-[2px] rounded-[9px] border bg-muted p-[2px]">
              {TABS.map((item) => (
                <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => go(item.id)}
                  className={cn('inline-flex h-[26px] items-center rounded-[6px] px-2.5 text-[12px] font-medium', tab === item.id ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground')}>{t(item.labelKey)}</button>
              ))}
            </div>
            <McpStatusControl />
          </>
        }
      />
      <McpNotice />
      {tab === 'library' ? <ContentListTab /> : <LearningsTab />}
    </Page>
  )
}
