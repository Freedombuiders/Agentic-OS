import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Page, PageTitle } from '@/components/page-header'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { learnI18n } from '@/i18n/learn'
import { cn } from '@/lib/utils'
import { AnalysisTab } from './analysis-tab'
import { learnApi, useLearnStatus } from './learn-api'
import { PendingTab, PlaybookTab } from './playbook-tab'
import { ScoreBox } from './score-box'
import { WeeklyTab } from './weekly-tab'

function FolderSetup({ folders, state, folder }: { folders: { id: string; name: string }[]; state: 'no-folder' | 'folder-missing'; folder: string }) {
  const t = learnI18n.useT()
  const qc = useQueryClient()
  const [pick, setPick] = useState('')
  const save = useMutation({
    mutationFn: () => learnApi.setConfig({ folder: pick }),
    onSuccess: () => { toast.success(t('folder.selectedToast')); void qc.invalidateQueries({ queryKey: ['learn'] }) },
    onError: (e: Error) => toast.error(e.message),
  })
  return (
    <Card className="rounded-[14px] shadow-xs">
      <CardHeader><CardTitle>{state === 'no-folder' ? t('folder.noFolderTitle') : t('folder.missingTitle')}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          {state === 'no-folder'
            ? t('folder.noFolderDesc')
            : t('folder.missingDesc', { folder })}
        </p>
        <div className="flex gap-2">
          <Select value={pick} onValueChange={setPick}>
            <SelectTrigger className="h-9 w-64"><SelectValue placeholder={t('folder.placeholder')} /></SelectTrigger>
            <SelectContent>{folders.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
          </Select>
          <Button className="h-9" disabled={!pick || save.isPending} onClick={() => save.mutate()}>{t('folder.useBtn')}</Button>
        </div>
        {!folders.length && <p className="text-xs text-muted-foreground">{t('folder.emptyHint')}</p>}
      </CardContent>
    </Card>
  )
}

type TabId = 'phan-tich' | 'bai-hoc' | 'cho-duyet' | 'tuan'
const TABS = [
  { id: 'phan-tich', labelKey: 'tab.analysis' },
  { id: 'bai-hoc', labelKey: 'tab.playbook' },
  { id: 'cho-duyet', labelKey: 'tab.pending' },
  { id: 'tuan', labelKey: 'tab.weekly' },
] as const

export function LearnPage() {
  const t = learnI18n.useT()
  const qc = useQueryClient()
  const status = useLearnStatus()
  const [tab, setTab] = useState<TabId>('phan-tich')
  const sync = useMutation({
    mutationFn: learnApi.sync,
    onSuccess: (r) => {
      toast.success(t('page.syncToast', { created: r.result.created, updated: r.result.updated }))
      if (r.result.error) toast.warning(r.result.error)
      void qc.invalidateQueries({ queryKey: ['learn'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const s = status.data
  if (!s) return <Page><PageTitle title={t('page.title')} /><Skeleton className="h-10 w-72" /><Skeleton className="h-64 w-full" /></Page>
  if (s.state !== 'ok') return <Page><PageTitle title={t('page.title')} description={t('page.setupDesc')} /><FolderSetup folders={s.folders} state={s.state} folder={s.folder} /></Page>
  return (
    <Page>
      <PageTitle title={t('page.title')}
        description={t('page.savingTo', { folder: s.folderName ?? s.folder })}
        actions={
          <Button variant="outline" className="h-9" disabled={sync.isPending} onClick={() => sync.mutate()}>
            {sync.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />}{t('page.syncNow')}
          </Button>
        } />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[{ label: t('page.stat.postsNoted'), value: s.notes }, { label: t('page.stat.lessons'), value: s.lessons }].map((item) => (
          <div key={item.label} className="flex flex-col gap-1 rounded-[14px] border bg-card p-4 shadow-xs">
            <span className="text-[13px] text-muted-foreground">{item.label}</span>
            <b className="text-[26px] leading-none font-semibold">{item.value}</b>
          </div>
        ))}
      </div>
      <div className="flex w-fit flex-wrap gap-0.5 rounded-[10px] border bg-muted p-[3px]">
        {TABS.map((item) => (
          <button key={item.id} type="button" onClick={() => setTab(item.id)}
            className={cn('h-8 rounded-[8px] px-3.5 text-[13px] font-medium text-muted-foreground', tab === item.id && 'bg-card text-foreground shadow-xs')}>
            {t(item.labelKey)}
          </button>
        ))}
      </div>
      <div className="space-y-4">
        {tab === 'phan-tich' ? (
          <>
            <Alert>
              <AlertTitle>{t('page.alert.title')}</AlertTitle>
              <AlertDescription>{t('page.alert.desc')}</AlertDescription>
            </Alert>
            <AnalysisTab moc={s.moc} />
          </>
        ) : null}
        {tab === 'bai-hoc' ? <PlaybookTab /> : null}
        {tab === 'cho-duyet' ? <PendingTab /> : null}
        {tab === 'tuan' ? <WeeklyTab /> : null}
        <ScoreBox />
      </div>
    </Page>
  )
}
