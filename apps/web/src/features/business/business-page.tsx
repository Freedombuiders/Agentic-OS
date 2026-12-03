import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { ClipboardList, LayoutGrid } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { businessI18n } from '@/i18n/business'
import { cn } from '@/lib/utils'
import { BmcBotCard } from './bmc-bot-card'
import { BmcTab, type BmcView } from './bmc-tab'
import { VpcTab } from './vpc-tab'

const tabCls = 'h-[26px] rounded-[6px] px-2.5 text-[12px] data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs'

export function BusinessPage({ embedded = false }: { embedded?: boolean }) {
  const t = businessI18n.useT()
  const [tab, setTab] = useState<'bmc' | 'vpc'>('bmc')
  const [params, setParams] = useSearchParams()
  const view: BmcView = params.get('view') === 'interview' ? 'interview' : 'canvas'
  const setView = (v: BmcView, step?: string) => setParams((p) => {
    const n = new URLSearchParams(p)
    if (v === 'interview') n.set('view', 'interview'); else n.delete('view')
    if (step) n.set('step', step); else n.delete('step')
    return n
  }, { replace: true })

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as 'bmc' | 'vpc')} className={cn('flex min-h-0 w-full flex-1 flex-col gap-2 pb-3', !embedded && 'px-3 pt-2.5 lg:px-5')}>
      {!embedded && <h1 className="sr-only">{t('page.title')}</h1>}
      {/* Một hàng duy nhất: chọn canvas, chế độ xem và bot BMC — nhường tối đa diện tích cho canvas. */}
      <div className="flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <TabsList title={t('page.desc')} className="h-auto shrink-0 rounded-[9px] border bg-muted p-[2px]">
          <TabsTrigger value="bmc" className={tabCls}>{t('tab.bmc')}</TabsTrigger>
          <TabsTrigger value="vpc" className={tabCls}>{t('tab.vpc')}</TabsTrigger>
        </TabsList>
        {tab === 'bmc' && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div role="tablist" aria-label={t('tab.bmc')} className="inline-flex h-8 items-center rounded-[9px] border bg-muted p-[2px]">
              {([
                ['canvas', t('view.canvas'), LayoutGrid],
                ['interview', t('view.interview'), ClipboardList],
              ] as const).map(([v, label, Icon]) => {
                const active = view === v
                return (
                  <button
                    key={v}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setView(v)}
                    className={cn(
                      'inline-flex h-[26px] items-center gap-1.5 rounded-[6px] px-2.5 text-[12px] font-medium transition-all',
                      active ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Icon className="size-3.5" />
                    {label}
                  </button>
                )
              })}
            </div>
            <BmcBotCard />
          </div>
        )}
      </div>
      <TabsContent value="bmc" className="mt-0 flex min-h-0 flex-1 flex-col">
        <BmcTab view={view} setView={setView} step={params.get('step')} />
      </TabsContent>
      <TabsContent value="vpc" className="mt-0 flex min-h-0 flex-1 flex-col overflow-y-auto pb-6">
        <VpcTab />
      </TabsContent>
    </Tabs>
  )
}
