// Trang CRM: một trang nhiều tab (?tab=), chọn tab bằng mục con "CRM" trên thanh bên. Dữ liệu ở SQLite (crm_*).
import type { ComponentType } from 'react'
import { useSearchParams } from 'react-router'
import { CRM_TABS, type CrmTab } from './routes'
import { OverviewScreen } from './screens/overview'
import { ContactsScreen } from './screens/contacts'
import { CompaniesScreen } from './screens/companies'
import { PipelineScreen } from './screens/pipeline'
import { TasksScreen } from './screens/tasks'
import { ContractsScreen } from './screens/contracts'
import { IoScreen } from './screens/io'
import { SettingsScreen } from './screens/settings'

const SCREENS: Record<CrmTab, ComponentType> = {
  'tong-quan': OverviewScreen,
  'khach-hang': ContactsScreen,
  'cong-ty': CompaniesScreen,
  pipeline: PipelineScreen,
  'viec-can-lam': TasksScreen,
  'hop-dong': ContractsScreen,
  'nhap-xuat': IoScreen,
  'cai-dat': SettingsScreen,
}

export function CrmPage() {
  const [params] = useSearchParams()
  const raw = params.get('tab')
  const tab: CrmTab = CRM_TABS.some((t) => t.id === raw) ? (raw as CrmTab) : 'tong-quan'
  const Screen = SCREENS[tab]
  return (
    <div className="flex min-h-0 flex-1 flex-col px-4 pt-4 lg:px-6">
      <Screen key={tab} />
    </div>
  )
}
