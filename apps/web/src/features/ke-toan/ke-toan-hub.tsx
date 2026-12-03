import { Outlet, useLocation, useNavigate } from 'react-router'
import { Page, PageTitle } from '@/components/page-header'
import { keToanI18n } from '@/i18n/ke-toan'
import { cn } from '@/lib/utils'
import { KE_TOAN_TABS } from './routes'

export function KeToanHub() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const t = keToanI18n.useT()
  const current = KE_TOAN_TABS.find((tab) => pathname.startsWith(tab.path))?.id ?? 'tong-quan'
  return (
    <Page>
      <PageTitle
        title={t('hub.title')}
        description={t('hub.description')}
        actions={
          <div role="tablist" className="inline-flex max-w-full overflow-x-auto rounded-[9px] border bg-muted p-[2px]">
            {KE_TOAN_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={tab.id === current}
                onClick={() => navigate(tab.path)}
                className={cn('h-[26px] rounded-[6px] px-2.5 text-[12px] font-medium whitespace-nowrap transition-colors', tab.id === current ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground')}
              >
                {t(tab.labelKey)}
              </button>
            ))}
          </div>
        }
      />
      <Outlet />
    </Page>
  )
}
