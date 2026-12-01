// Bước 0 · Market Research: săn người giống khách mục tiêu (giả thuyết), chấm 8 tiêu chí, phễu tiếp cận, khách đăng ký Zoom 1-1.
import { useSearchParams } from 'react-router'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Callout } from '../../ui/common'
import { FunnelTab } from './funnel-tab'
import { InsightTab } from './insight-tab'
import { MapTab } from './map-tab'
import { QuickTab } from './quick-tab'
import { RegistrationsTab } from './registrations-tab'
import { TableTab } from './table-tab'
import { VerifyTab } from './verify-tab'

const SUBS = [
  { id: 'map', label: '1. Bản đồ săn' },
  { id: 'quick', label: '2. Ghi nhanh' },
  { id: 'registrations', label: '3. Khách đăng ký' },
  { id: 'table', label: '4. Bảng Top 100' },
  { id: 'funnel', label: '5. Phễu khách' },
  { id: 'insight', label: '6. Tổng hợp' },
  { id: 'verify', label: '7. Kiểm chứng' },
] as const

export function MarketResearchScreen() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('sub')
  // Mặc định vào bảng; mở thẳng một hồ sơ (?id=) cũng hiện ở bảng.
  const sub = SUBS.some((s) => s.id === raw) ? (raw as (typeof SUBS)[number]['id']) : 'table'
  const go = (v: string) => setParams((p) => { const q = new URLSearchParams(p); q.set('sub', v); return q })
  return (
    <div className="space-y-4">
      <Callout>
        Bước 0 lưu chân dung người <b>giống khách mục tiêu</b> — người tự nghiên cứu trên mạng, người đã triển khai AI xong, và <b>khách đăng ký qua quảng cáo</b> (form + Zoom 1-1). Đây là <b>giả thuyết</b>: không vào phép tính Top 20% hay đặc điểm chung của khách thật. Ảnh lấy từ mạng chỉ dùng nghiên cứu nội bộ, không gửi AI.
      </Callout>
      <Tabs value={sub} onValueChange={go}>
        <TabsList className="h-auto flex-wrap justify-start">
          {SUBS.map((s) => <TabsTrigger key={s.id} value={s.id}>{s.label}</TabsTrigger>)}
        </TabsList>
      </Tabs>
      {sub === 'map' && <MapTab />}
      {sub === 'quick' && <QuickTab />}
      {sub === 'registrations' && <RegistrationsTab />}
      {sub === 'table' && <TableTab />}
      {sub === 'funnel' && <FunnelTab />}
      {sub === 'insight' && <InsightTab />}
      {sub === 'verify' && <VerifyTab />}
    </div>
  )
}
