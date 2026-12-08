// [BW] /sales: một trang nhiều tab (?tab=), tab hiện thành mục con của "Đơn hàng & tồn kho" trên thanh bên.
import { useSearchParams } from 'react-router'
import { Page, PageTitle } from '@/components/page-header'
import { useTx } from '@/lib/i18n'
import { ChannelsTab } from './channels-tab'
import { InventoryTab } from './inventory-tab'
import { OrdersTab } from './orders-tab'
import { OverviewTab } from './overview-tab'

export function SalesPage() {
  const tx = useTx()
  const [params] = useSearchParams()
  const tab = params.get('tab') ?? 'overview'
  const meta: Record<string, { title: string; desc: string }> = {
    overview: { title: tx('Sales overview', 'Tổng quan bán hàng'), desc: tx('TikTok Shop, Shopee, Lazada, website and store in one view.', 'TikTok Shop, Shopee, Lazada, website và cửa hàng trong một màn.') },
    orders: { title: tx('Orders', 'Đơn hàng'), desc: tx('Every channel, one list. Buyers are linked to CRM by phone.', 'Đơn mọi kênh trong một danh sách. Người mua được nối vào CRM theo số điện thoại.') },
    inventory: { title: tx('Stock by size', 'Tồn kho theo size'), desc: tx('Days of cover from the last 14 days of sales.', 'Số ngày còn bán được tính theo tốc độ bán 14 ngày gần nhất.') },
    channels: { title: tx('Sales channels', 'Kênh bán'), desc: tx('Marketplace keys, CSV import and the Zalo Official Account.', 'Khoá API sàn, nhập CSV và Zalo Official Account.') },
  }
  const m = meta[tab] ?? meta.overview!
  return (
    <Page>
      <PageTitle title={m.title} description={m.desc} />
      {tab === 'orders' ? <OrdersTab /> : tab === 'inventory' ? <InventoryTab /> : tab === 'channels' ? <ChannelsTab /> : <OverviewTab />}
    </Page>
  )
}
