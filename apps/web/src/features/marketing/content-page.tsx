import { useSearchParams } from 'react-router'
import { PageHeader } from '@/components/page-header'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ContentListTab } from './content/content-list'
import { LearningsTab } from './content/learnings-tab'
import { McpNotice, McpStatusControl } from './content/mcp-status'

const TABS = ['kho', 'hoc'] as const
type Tab = (typeof TABS)[number]

export function ContentPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: Tab = (TABS as readonly string[]).includes(raw ?? '') ? (raw as Tab) : 'kho'
  return (
    <>
      <PageHeader description="Mọi nội dung GenBot tạo, kèm hook, loại kịch bản và kết quả sau khi đăng." actions={<McpStatusControl />} />
      <McpNotice />
      <Tabs value={tab} onValueChange={(t) => setParams((p) => { const n = new URLSearchParams(p); if (t === 'kho') n.delete('tab'); else n.set('tab', t); return n }, { replace: true })}
        className="flex min-h-0 flex-1 flex-col gap-3 px-4 pt-3 lg:px-6">
        <TabsList className="h-9 shrink-0 self-start">
          <TabsTrigger value="kho">Kho nội dung</TabsTrigger>
          <TabsTrigger value="hoc">Học theo ý đồ</TabsTrigger>
        </TabsList>
        <TabsContent value="kho" className="min-h-0 flex-1 overflow-y-auto overscroll-contain"><ContentListTab /></TabsContent>
        <TabsContent value="hoc" className="min-h-0 flex-1 overflow-y-auto overscroll-contain"><LearningsTab /></TabsContent>
      </Tabs>
    </>
  )
}
