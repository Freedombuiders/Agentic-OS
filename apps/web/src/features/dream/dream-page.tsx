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

/** hideIdeas: Kho nội dung đã có tab Ý tưởng riêng; kane: hiện nút "→ Format" / "→ Ý tưởng" trên thẻ video. */
export function DreamPage({ hideIdeas = false }: { hideIdeas?: boolean } = {}) {
  const nav = useDreamNav()
  const tab = hideIdeas && nav.tab === 'ideas' ? 'videos' : nav.tab
  return (
    <>
      <Tabs value={tab} onValueChange={(t) => nav.goTab(t as DreamTab)} className="flex min-h-0 flex-1 flex-col gap-3 px-4 pt-4 lg:px-6">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <TabsList>
            <TabsTrigger value="videos">Video</TabsTrigger>
            {hideIdeas ? null : <TabsTrigger value="ideas">Ý tưởng</TabsTrigger>}
            <TabsTrigger value="scripts">Kịch bản</TabsTrigger>
            <TabsTrigger value="hooks">Kho hook</TabsTrigger>
            <TabsTrigger value="channels">Kênh theo dõi</TabsTrigger>
            <TabsTrigger value="rules">Tự động</TabsTrigger>
          </TabsList>
          <DreamBotPicker />
        </div>
        <TabsContent value="videos" className="mt-0 flex min-h-0 flex-1 flex-col"><VideosTab kane={hideIdeas} /></TabsContent>
        <TabsContent value="ideas" className="mt-0 flex min-h-0 flex-1 flex-col"><IdeasTab /></TabsContent>
        <TabsContent value="scripts" className="mt-0 flex min-h-0 flex-1 flex-col"><ScriptsTab /></TabsContent>
        <TabsContent value="hooks" className="mt-0 flex min-h-0 flex-1 flex-col"><HooksTab /></TabsContent>
        <TabsContent value="channels" className="mt-0 flex min-h-0 flex-1 flex-col"><ChannelsTab /></TabsContent>
        <TabsContent value="rules" className="mt-0 flex min-h-0 flex-1 flex-col"><RulesTab /></TabsContent>
      </Tabs>
      <AnalysisSheet />
    </>
  )
}
