import { useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Page, PageTitle } from '@/components/page-header'
import { studioI18n } from '@/i18n/studio'
import { cn } from '@/lib/utils'
import { JobsTab } from './jobs-tab'
import { SettingsTab } from './settings-tab'
import { useStudioTab, type StudioTab } from './studio-nav'
import { CreateSheet } from './create-sheet'
import { LocationsTab } from './cast/locations-tab'
import { FlowStudio } from './flow/flow-studio'
import { useJobs } from './studio-api'
import { UgcTab } from './ugc/ugc-tab'
import { VideosTab } from './videos/videos-tab'
import { vlI18n } from '@/i18n/video-library'
import { useUgcJobs } from './ugc/ugc-api'
import { LibraryTab } from './library/library-tab'
import { ugcI18n } from '@/i18n/ugc'
import type { StudioKind } from '@aios/shared'

export interface Picked { kind: StudioKind; refs: string[] }

export function StudioPage() {
  const [params] = useSearchParams()
  const t = studioI18n.useT()
  const { tab, goTab } = useStudioTab()
  const qc = useQueryClient()
  const [picked, setPicked] = useState<Picked | null>(null)
  const jobs = useJobs()
  const active = (jobs.data ?? []).filter((j) => ['sent', 'working', 'review'].includes(j.status)).length
  const tu = ugcI18n.useT()
  const tv = vlI18n.useT()
  const ugcReview = (useUgcJobs().data ?? []).filter((j) => j.status === 'review').length
  // Link cũ /studio?tab=characters → chuyển sang module KOL AI (/kol).
  if (params.get('tab') === 'characters') return <Navigate to="/kol" replace />
  const TABS: { id: StudioTab; label: string }[] = [
    // Thư viện mẫu cũ (Gallery) đã ẩn; tab đầu là các mẫu video đã phân tích.
    { id: 'library', label: t('tab.templates') },
    { id: 'videos', label: tv('tab') },
    { id: 'jobs', label: active ? t('tab.jobsCount', { count: active }) : t('tab.jobs') },
    { id: 'ugc', label: ugcReview ? tu('tabCount', { count: ugcReview }) : tu('tab') },
    { id: 'locations', label: t('tab.locations') },
    { id: 'flow', label: t('tab.flow') },
    { id: 'settings', label: t('tab.settings') },
  ]
  return (
    <>
      <Page>
        <PageTitle
          title={t('page.title')}
          description={tab === 'videos' ? tv('intro') : tab === 'flow' ? t('page.descFlow') : t('page.desc')}
          actions={
            <div className="flex w-fit max-w-full overflow-x-auto gap-0.5 rounded-[9px] border bg-muted p-[2px]">
              {TABS.map((item) => (
                <button key={item.id} type="button" onClick={() => goTab(item.id)}
                  className={cn('h-8 shrink-0 whitespace-nowrap rounded-[6px] px-3 text-[12px] font-medium text-muted-foreground', tab === item.id && 'bg-card text-foreground shadow-xs')}>
                  {item.label}
                </button>
              ))}
            </div>
          }
        />
        {tab === 'library' ? <LibraryTab /> : null}
        {tab === 'jobs' ? <JobsTab onGallery={() => goTab('library')} /> : null}
        {tab === 'ugc' ? <UgcTab /> : null}
        {tab === 'videos' ? <VideosTab /> : null}
        {tab === 'locations' ? <LocationsTab /> : null}
        {tab === 'flow' ? <FlowStudio /> : null}
        {tab === 'settings' ? <SettingsTab /> : null}
      </Page>
      <CreateSheet
        picked={picked}
        onClose={() => setPicked(null)}
        onCreated={() => { setPicked(null); void qc.invalidateQueries({ queryKey: ['studio', 'jobs'] }); goTab('jobs') }}
      />
    </>
  )
}
