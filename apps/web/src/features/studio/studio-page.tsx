import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Page, PageTitle } from '@/components/page-header'
import { studioI18n } from '@/i18n/studio'
import { cn } from '@/lib/utils'
import { Gallery } from './gallery'
import { JobsTab } from './jobs-tab'
import { SettingsTab } from './settings-tab'
import { useStudioTab, type StudioTab } from './studio-nav'
import { CreateSheet } from './create-sheet'
import { CastTab } from './cast/cast-tab'
import { FlowStudio } from './flow/flow-studio'
import { useJobs } from './studio-api'
import type { StudioKind } from '@aios/shared'

export interface Picked { kind: StudioKind; refs: string[] }

export function StudioPage() {
  const t = studioI18n.useT()
  const { tab, goTab } = useStudioTab()
  const qc = useQueryClient()
  const [picked, setPicked] = useState<Picked | null>(null)
  const jobs = useJobs()
  const active = (jobs.data ?? []).filter((j) => ['sent', 'working', 'review'].includes(j.status)).length
  const TABS: { id: StudioTab; label: string }[] = [
    { id: 'templates', label: t('tab.templates') },
    { id: 'jobs', label: active ? t('tab.jobsCount', { count: active }) : t('tab.jobs') },
    { id: 'characters', label: t('tab.characters') },
    { id: 'flow', label: t('tab.flow') },
    { id: 'settings', label: t('tab.settings') },
  ]
  return (
    <>
      <Page>
        <PageTitle
          title={t('page.title')}
          description={tab === 'flow' ? t('page.descFlow') : tab === 'characters' ? t('page.descCharacters') : t('page.desc')}
          actions={
            <div className="flex w-fit gap-0.5 rounded-[9px] border bg-muted p-[2px]">
              {TABS.map((item) => (
                <button key={item.id} type="button" onClick={() => goTab(item.id)}
                  className={cn('h-[26px] rounded-[6px] px-3 text-[12px] font-medium text-muted-foreground', tab === item.id && 'bg-card text-foreground shadow-xs')}>
                  {item.label}
                </button>
              ))}
            </div>
          }
        />
        {tab === 'templates' ? <Gallery onPick={setPicked} /> : null}
        {tab === 'jobs' ? <JobsTab onGallery={() => goTab('templates')} /> : null}
        {tab === 'characters' ? <CastTab /> : null}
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
