import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHeader } from '@/components/page-header'
import { Gallery } from './gallery'
import { JobsTab } from './jobs-tab'
import { SettingsTab } from './settings-tab'
import { useStudioTab, type StudioTab } from './studio-nav'
import { CreateSheet } from './create-sheet'
import { FlowStudio } from './flow/flow-studio'
import { useJobs } from './studio-api'
import type { StudioKind } from '@aios/shared'

export interface Picked { kind: StudioKind; refs: string[] }

export function StudioPage() {
  const { tab, goTab } = useStudioTab()
  const qc = useQueryClient()
  const [picked, setPicked] = useState<Picked | null>(null)
  const jobs = useJobs()
  const active = (jobs.data ?? []).filter((j) => ['sent', 'working', 'review'].includes(j.status)).length
  return (
    <>
      <PageHeader description={tab === 'flow' ? 'Thiết lập Google Flow cho bot GenBot: kết nối, nhân vật, giọng nhân vật.' : 'Chọn mẫu, nhập nội dung, giao bot GenBot dựng video.'} actions={<span />} />
      <Tabs value={tab} onValueChange={(t) => goTab(t as StudioTab)} className="flex min-h-0 flex-1 flex-col gap-3 px-4 pt-3 pb-4 lg:px-6">
        <TabsList className="shrink-0">
          <TabsTrigger value="mau">Mẫu video</TabsTrigger>
          <TabsTrigger value="viec">Việc đang làm{active ? ` (${active})` : ''}</TabsTrigger>
          <TabsTrigger value="flow">Flow Studio</TabsTrigger>
          <TabsTrigger value="cai-dat">Cài đặt</TabsTrigger>
        </TabsList>
        <TabsContent value="mau" className="mt-0 flex min-h-0 flex-1 flex-col"><Gallery onPick={setPicked} /></TabsContent>
        <TabsContent value="viec" className="mt-0 min-h-0 flex-1 overflow-auto"><JobsTab onGallery={() => goTab('mau')} /></TabsContent>
        <TabsContent value="flow" className="mt-0 min-h-0 flex-1 overflow-auto"><FlowStudio /></TabsContent>
        <TabsContent value="cai-dat" className="mt-0 min-h-0 flex-1 overflow-auto"><SettingsTab /></TabsContent>
      </Tabs>
      <CreateSheet
        picked={picked}
        onClose={() => setPicked(null)}
        onCreated={() => { setPicked(null); void qc.invalidateQueries({ queryKey: ['studio', 'jobs'] }); goTab('viec') }}
      />
    </>
  )
}
