import { useSearchParams } from 'react-router'
import { Page, PageTitle } from '@/components/page-header'
import { dailyOpsI18n } from '@/i18n/daily-ops'
import { cn } from '@/lib/utils'
import { BlockersTab } from './blockers-tab'
import { CalendarTab } from './calendar-tab'
import { SettingsTab } from './settings-tab'
import { StaffTab } from './staff-tab'
import { TodayTab } from './today-tab'
import { WeekTab } from './week-tab'

const TABS = ['today', 'week', 'calendar', 'blockers', 'staff', 'settings'] as const
type Tab = (typeof TABS)[number]

/** Daily Ops: nhân sự check-in/check-out qua bot Telegram; quản lý xem tiến độ, kết quả, nghẽn và cấu hình ở đây. */
export function DailyOpsPage() {
  const t = dailyOpsI18n.useT()
  const [sp, setSp] = useSearchParams()
  const tab: Tab = TABS.includes(sp.get('tab') as Tab) ? (sp.get('tab') as Tab) : 'today'
  return (
    <Page>
      <PageTitle
        title={t('hub.title')}
        description={t('hub.description')}
        actions={
          <div role="tablist" className="inline-flex max-w-full overflow-x-auto rounded-[9px] border bg-muted p-[2px]">
            {TABS.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={id === tab}
                onClick={() => setSp(id === 'today' ? {} : { tab: id })}
                className={cn('h-[26px] rounded-[6px] px-2.5 text-[12px] font-medium whitespace-nowrap transition-colors', id === tab ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground')}
              >
                {t(`tab.${id}`)}
              </button>
            ))}
          </div>
        }
      />
      {tab === 'today' ? <TodayTab /> : null}
      {tab === 'week' ? <WeekTab /> : null}
      {tab === 'calendar' ? <CalendarTab /> : null}
      {tab === 'blockers' ? <BlockersTab /> : null}
      {tab === 'staff' ? <StaffTab /> : null}
      {tab === 'settings' ? <SettingsTab /> : null}
    </Page>
  )
}
