import { PageHeader } from '@/components/page-header'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AnalysisSheet } from './analysis-sheet'
import { ChannelsTab } from './channels-tab'
import { type DreamTab, useDreamNav } from './dream-nav'
import { HooksTab } from './hooks-tab'
import { IdeasTab } from './ideas-tab'
import { RulesTab } from './rules-tab'
import { ScriptsTab } from './scripts-tab'
import { VideosTab } from './videos-tab'

export function DreamPage() {
  const nav = useDreamNav()
  return (
    <>
      <PageHeader title="Dream 100" description="Theo dõi kênh mẫu, tìm video vượt trội, mổ xẻ, rút ý tưởng và hook, rồi viết kịch bản của bạn." />
      <Tabs value={nav.tab} onValueChange={(t) => nav.goTab(t as DreamTab)} className="p-6">
        <TabsList>
          <TabsTrigger value="videos">Video</TabsTrigger>
          <TabsTrigger value="ideas">Ý tưởng</TabsTrigger>
          <TabsTrigger value="scripts">Kịch bản</TabsTrigger>
          <TabsTrigger value="hooks">Kho hook</TabsTrigger>
          <TabsTrigger value="channels">Kênh theo dõi</TabsTrigger>
          <TabsTrigger value="rules">Tự động</TabsTrigger>
        </TabsList>
        <TabsContent value="videos" className="mt-4"><VideosTab /></TabsContent>
        <TabsContent value="ideas" className="mt-4"><IdeasTab /></TabsContent>
        <TabsContent value="scripts" className="mt-4"><ScriptsTab /></TabsContent>
        <TabsContent value="hooks" className="mt-4"><HooksTab /></TabsContent>
        <TabsContent value="channels" className="mt-4"><ChannelsTab /></TabsContent>
        <TabsContent value="rules" className="mt-4"><RulesTab /></TabsContent>
      </Tabs>
      <AnalysisSheet />
    </>
  )
}
