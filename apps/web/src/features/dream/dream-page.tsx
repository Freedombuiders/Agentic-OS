import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AnalysisSheet } from './analysis-sheet'
import { ChannelsTab } from './channels-tab'
import { DreamBotPicker } from './dream-bot-picker'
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
      <Tabs value={nav.tab} onValueChange={(t) => nav.goTab(t as DreamTab)} className="p-4 lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabsList>
            <TabsTrigger value="videos">Video</TabsTrigger>
            <TabsTrigger value="ideas">Ý tưởng</TabsTrigger>
            <TabsTrigger value="scripts">Kịch bản</TabsTrigger>
            <TabsTrigger value="hooks">Kho hook</TabsTrigger>
            <TabsTrigger value="channels">Kênh theo dõi</TabsTrigger>
            <TabsTrigger value="rules">Tự động</TabsTrigger>
          </TabsList>
          <DreamBotPicker />
        </div>
        <TabsContent value="videos" className="mt-3"><VideosTab /></TabsContent>
        <TabsContent value="ideas" className="mt-3"><IdeasTab /></TabsContent>
        <TabsContent value="scripts" className="mt-3"><ScriptsTab /></TabsContent>
        <TabsContent value="hooks" className="mt-3"><HooksTab /></TabsContent>
        <TabsContent value="channels" className="mt-3"><ChannelsTab /></TabsContent>
        <TabsContent value="rules" className="mt-3"><RulesTab /></TabsContent>
      </Tabs>
      <AnalysisSheet />
    </>
  )
}
