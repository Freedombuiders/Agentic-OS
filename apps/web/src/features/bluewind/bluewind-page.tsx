// Phòng Bluewind: content tự động cho thương hiệu giày Bluewind (Shopee + Facebook). 3 tab theo ?tab=
// products (khoá sản phẩm) · videos (video quảng cáo 8 bước) · team (đội bot GenBot).
import { useCallback } from 'react'
import { useSearchParams } from 'react-router'
import { Page, PageTitle } from '@/components/page-header'
import { bluewindI18n } from '@/i18n/bluewind'
import { cn } from '@/lib/utils'
import { ProductsTab } from './products-tab'
import { TeamTab } from './team-tab'
import { VideosTab } from './videos-tab'

export const BLUEWIND_TABS = ['products', 'videos', 'team'] as const
export type BluewindTab = (typeof BLUEWIND_TABS)[number]

function useBluewindTab() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: BluewindTab = raw && (BLUEWIND_TABS as readonly string[]).includes(raw) ? (raw as BluewindTab) : 'products'
  const goTab = useCallback((next: BluewindTab) => setParams(next === 'products' ? {} : { tab: next }, { replace: true }), [setParams])
  return { tab, goTab }
}

export function BluewindPage() {
  const t = bluewindI18n.useT()
  const { tab, goTab } = useBluewindTab()
  const TABS: { id: BluewindTab; label: string }[] = [
    { id: 'products', label: t('tab.products') },
    { id: 'videos', label: t('tab.videos') },
    { id: 'team', label: t('tab.team') },
  ]
  return (
    <Page>
      <PageTitle
        title={t('page.title')}
        description={t('page.desc')}
        actions={
          <div className="flex w-fit gap-0.5 rounded-[9px] border bg-muted p-[2px]">
            {TABS.map((item) => (
              <button key={item.id} type="button" onClick={() => goTab(item.id)}
                className={cn('h-[26px] rounded-[6px] px-3 text-[12px] font-medium text-muted-foreground', tab === item.id && 'bg-card text-foreground shadow-xs')}>
                {item.label}
              </button>
            ))}
          </div>
        }
      />
      {tab === 'products' ? <ProductsTab /> : null}
      {tab === 'videos' ? <VideosTab /> : null}
      {tab === 'team' ? <TeamTab /> : null}
    </Page>
  )
}
