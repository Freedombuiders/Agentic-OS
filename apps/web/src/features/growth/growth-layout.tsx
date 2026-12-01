// Trang CRM (10X Growth OS): một trang nhiều tab (?tab=), chọn tab bằng mục con "CRM" trên thanh bên.
// Nạp kho từ vault, báo lỗi tệp, dải demo, nút tạo thư mục lần đầu.
import { useEffect, useRef, type ComponentType } from 'react'
import { useSearchParams } from 'react-router'
import { FolderOpen, Loader2, RefreshCw } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { ALL_KEY, growthApi, useGrowthAll, useGrowthSettings } from './growth-api'
import { Callout, DEMO_LABEL } from './ui/common'
import { GROWTH_TABS, type GrowthTab } from './routes'
import { OverviewScreen } from './screens/overview'
import { CrmScreen } from './screens/crm'
import { MarketResearchScreen } from './screens/market-research'
import { CustomersScreen } from './screens/customers'
import { SurveysScreen } from './screens/surveys'
import { Top20Screen } from './screens/top20'
import { FeaturesScreen } from './screens/features'
import { MarketingScreen } from './screens/marketing'
import { ReportsScreen } from './screens/reports'
import { IoScreen } from './screens/io'
import { SettingsScreen } from './screens/settings'

const SCREENS: Record<GrowthTab, ComponentType> = {
  'tong-quan': OverviewScreen,
  crm: CrmScreen,
  'market-research': MarketResearchScreen,
  'khach-hang': CustomersScreen,
  'khao-sat': SurveysScreen,
  'top-20': Top20Screen,
  'dac-diem': FeaturesScreen,
  'marketing-sales': MarketingScreen,
  'bao-cao': ReportsScreen,
  'nhap-xuat': IoScreen,
  'cai-dat': SettingsScreen,
}


export function GrowthLayout() {
  const [params] = useSearchParams()
  const raw = params.get('tab')
  const tab: GrowthTab = GROWTH_TABS.some((t) => t.id === raw) ? (raw as GrowthTab) : 'tong-quan'
  const Screen = SCREENS[tab]
  const q = useGrowthAll()
  const { settings } = useGrowthSettings()
  const qc = useQueryClient()
  // Như plugin: kho phải có bản ghi meta (brief, tiêu chí, mẫu đơn Market Research…). Thiếu thì tạo một lần.
  const creatingMeta = useRef(false)
  const needMeta = !!q.data?.exists && !(q.data.records.meta ?? []).some((r) => !r.deletedAt)
  useEffect(() => {
    if (!needMeta || creatingMeta.current) return
    creatingMeta.current = true
    void growthApi
      .create('meta', {}, { origin: 'system', isDemo: false, summary: 'Tạo trạng thái hệ thống' })
      .then(() => qc.invalidateQueries({ queryKey: ALL_KEY }))
      .catch(() => (creatingMeta.current = false))
  }, [needMeta, qc])
  if (q.isLoading)
    return (
      <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Đang nạp dữ liệu từ vault…
      </div>
    )
  if (q.error || !q.data)
    return (
      <div className="p-6">
        <Callout tone="danger">
          Không nạp được dữ liệu. {q.error instanceof Error ? q.error.message : ''}{' '}
          <Button size="xs" variant="outline" onClick={() => void q.refetch()}>
            Thử lại
          </Button>
        </Callout>
      </div>
    )
  const d = q.data
  const issues = d.issues.filter((i) => i.kind !== 'migrated')
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-1.5 text-[11px] text-muted-foreground lg:px-6">
        <span title={d.root}>
          Vault: <code className="text-foreground">{d.rootInVault || d.root}</code>
        </span>
        <button type="button" className="flex items-center gap-1 hover:text-foreground" onClick={() => void growthApi.open(undefined, true)}>
          <FolderOpen className="size-3" /> Mở thư mục
        </button>
        <button type="button" className="flex items-center gap-1 hover:text-foreground" onClick={() => void qc.invalidateQueries({ queryKey: ALL_KEY })}>
          <RefreshCw className="size-3" /> Nạp lại
        </button>
        {settings.demoMode && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-medium text-amber-700 dark:text-amber-300">{DEMO_LABEL}</span>}
      </div>
      {!d.exists && (
        <div className="px-4 pt-3 lg:px-6">
          <Callout tone="warn">
            Chưa có thư mục dữ liệu <code>{d.root}</code>.{' '}
            <Button size="xs" variant="outline" onClick={() => void growthApi.init().then(() => qc.invalidateQueries({ queryKey: ALL_KEY }))}>
              Tạo thư mục
            </Button>{' '}
            hoặc đổi thư mục ở Cài đặt.
          </Callout>
        </div>
      )}
      {issues.length > 0 && (
        <div className="px-4 pt-3 lg:px-6">
          <Callout tone="warn">
            {issues.length} tệp có vấn đề (hỏng, trùng mã hoặc chỉ đọc) — xem Cài đặt › Kiểm tra dữ liệu.
          </Callout>
        </div>
      )}
      <div className="min-h-0 flex-1 p-4 lg:px-6">
        <Screen key={tab} />
      </div>
    </div>
  )
}
