import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { dreamI18n } from '@/i18n/dream'
import { AnalysisSheet } from './analysis-sheet'
import { ChannelsTab } from './channels-tab'
import { ClonePicksTab } from './clone-picks-tab'
import { DreamBotPicker } from './dream-bot-picker'
import { type DreamTab, useDreamNav } from './dream-nav'
import { HooksTab } from './hooks-tab'
import { NicheBar } from './niches'
import { IdeasTab } from './ideas-tab'
import { RulesTab } from './rules-tab'
import { ScriptsTab } from './scripts-tab'
import { VideosTab } from './videos-tab'

/** hideIdeas: Kho nội dung đã có tab Ý tưởng riêng; kane: hiện nút "→ Format" / "→ Ý tưởng" trên thẻ video. */
export function DreamPage({ hideIdeas = false }: { hideIdeas?: boolean } = {}) {
  const t = dreamI18n.useT()
  const nav = useDreamNav()
  const tab = hideIdeas && nav.tab === 'ideas' ? 'videos' : nav.tab
  return (
    <>
      <Tabs value={tab} onValueChange={(v) => nav.goTab(v as DreamTab)} className="flex min-h-0 flex-1 flex-col gap-3 pt-0">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <TabsList>
            <TabsTrigger value="videos">{t('tab.videos')}</TabsTrigger>
            <TabsTrigger value="clone">{t('tab.clone')}</TabsTrigger>
            {hideIdeas ? null : <TabsTrigger value="ideas">{t('tab.ideas')}</TabsTrigger>}
            <TabsTrigger value="scripts">{t('tab.scripts')}</TabsTrigger>
            <TabsTrigger value="hooks">{t('tab.hooks')}</TabsTrigger>
            <TabsTrigger value="channels">{t('tab.channels')}</TabsTrigger>
            <TabsTrigger value="rules">{t('tab.rules')}</TabsTrigger>
          </TabsList>
          <div className="flex flex-wrap items-center gap-2">
            <NicheBar value={nav.niche} onChange={nav.setNiche} />
            <DreamBotPicker />
          </div>
        </div>
        <TabsContent value="videos" className="mt-0 flex min-h-0 flex-1 flex-col"><VideosTab kane={hideIdeas} /></TabsContent>
        <TabsContent value="clone" className="mt-0 flex min-h-0 flex-1 flex-col"><ClonePicksTab /></TabsContent>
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
