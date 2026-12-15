import { TriangleAlert } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { GitBranch, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { brainI18n } from '@/i18n/brain'
import { intlLocale, useLocale } from '@/lib/i18n'
import { brainApi, errMsg, useBrainEvents, useFolders } from './brain-api'
import { type BrainTab, useBrainNav } from './brain-nav'
import { BrainSwitcher } from './brain-switcher'
import { pickFolder } from './folder-select'
import { FoldersTab } from './folders-tab'
import { GraphTab } from './graph-tab'
import { MemoryTab } from './memory-tab'
import { LearningTab } from './learning-tab'
import { NotesTab } from './notes-tab'
import { BusinessPage } from '@/features/business/business-page'

function StatusCard({ folder }: { folder: ReturnType<typeof pickFolder> }) {
  const t = brainI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const reindex = useMutation({
    mutationFn: () => brainApi.reindex(folder?.id, true),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['brain'] })
      toast.success(t('status.reindexed', { indexed: r.indexed, removed: r.removed }))
    },
    onError: (e) => toast.error(errMsg(e)),
  })
  if (!folder) return null
  const detail = `${folder.path}\n${folder.isGitRepo ? t('status.gitRepo') : t('status.notGitRepo')}${folder.exists ? '' : t('status.folderMissingSuffix')}`
  const countStr = folder.docs.toLocaleString(intlLocale(locale))
  const notesLabel = folder.docs === 1 ? t('common.noteOne', { count: countStr }) : t('common.noteMany', { count: countStr })
  // Gọn một dòng: tên kho · số ghi chú · nút đồng bộ; đường dẫn đầy đủ nằm trong tooltip.
  return (
    <div className="flex h-8 min-w-0 shrink items-center gap-2 rounded-[10px] border bg-card pr-1 pl-2.5 text-[12.5px] shadow-xs" title={detail}>
      <GitBranch className="size-3.5 shrink-0 text-tint-foreground" />
      <span className="truncate font-medium">{folder.name}</span>
      <span className="shrink-0 text-muted-foreground">{notesLabel}</span>
      {!folder.exists && <span className="shrink-0 text-destructive">{t('status.notFound')}</span>}
      <Button variant="ghost" size="sm" className="h-6 px-2 text-[12px]" disabled={reindex.isPending || !folder.exists} onClick={() => reindex.mutate()} aria-label={t('status.syncAria')}>
        <RefreshCw className={reindex.isPending ? 'animate-spin' : ''} /> {t('status.sync')}
      </Button>
    </div>
  )
}

export function BrainPage() {
  const t = brainI18n.useT()
  const nav = useBrainNav()
  const folders = useFolders()
  useBrainEvents()
  const list = folders.data ?? []
  const folder = pickFolder(folders.data, nav.folder)
  // Business model luôn lưu ở Brain gốc (Kho chính).
  const rootFolder = list.find((f) => f.id === 'chinh') ?? folder

  const needFolder = (render: (f: NonNullable<typeof folder>) => React.ReactNode) =>
    folders.isLoading ? <Skeleton className="h-64 w-full" /> : folders.isError ? (
      <Alert variant="destructive">
        <TriangleAlert />
        <AlertTitle>{t('common.serverNotReady')}</AlertTitle>
        <AlertDescription>{t('page.loadError', { msg: errMsg(folders.error) })}</AlertDescription>
      </Alert>
    ) : folder ? render(folder) : (
      <div className="rounded-md border border-dashed p-10 text-center text-sm text-muted-foreground">
        {t('page.noFolders')}
      </div>
    )

  return (
    <Tabs value={nav.tab} onValueChange={(v) => nav.goTab(v as BrainTab)} className="flex min-h-0 w-full flex-1 flex-col gap-2.5 px-3 pt-2.5 lg:px-5">
      {/* Một hàng duy nhất: tên trang, tab, kho đang nối. Nhường chỗ cho nội dung chính. */}
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5">
        <h1 className="text-[18px] leading-tight font-semibold tracking-[-0.015em]" title={t('page.titleTooltip')}>{t('page.title')}</h1>
        <TabsList className="h-auto shrink-0 rounded-[9px] border bg-muted p-[2px]">
          {([
            ['notes', t('page.tab.notes')],
            ['business', t('page.tab.business')],
            ['graph', t('page.tab.graph')],
            ['folders', t('page.tab.folders')],
            ['memory', t('page.tab.memory')],
            ['learning', t('page.tab.learning')],
          ] as const).map(([v, l]) => (
            <TabsTrigger key={v} value={v} className="h-[26px] rounded-[6px] px-2.5 text-[12px] data-[state=active]:bg-card data-[state=active]:shadow-xs">{l}</TabsTrigger>
          ))}
        </TabsList>
        <div className="ml-auto flex min-w-0 items-center gap-2">
          <StatusCard folder={nav.tab === 'business' ? rootFolder : folder} />
          {nav.tab !== 'business' && list.length > 1 ? <BrainSwitcher folders={list} current={folder} onSelect={nav.setFolder} /> : null}
        </div>
      </div>
      <TabsContent value="notes" className="mt-0 flex min-h-0 flex-1 flex-col">
        {needFolder((f) => <NotesTab folders={list} folder={f} note={nav.note} onFolder={nav.setFolder} onOpen={nav.openNote} />)}
      </TabsContent>
      <TabsContent value="business" className="mt-0 flex min-h-0 flex-1 flex-col">
        <BusinessPage embedded />
      </TabsContent>
      <TabsContent value="graph" className="mt-0 flex min-h-0 flex-1 flex-col">
        {needFolder((f) => <GraphTab folders={list} folder={f} onFolder={nav.setFolder} onOpen={nav.openNote} />)}
      </TabsContent>
      <TabsContent value="folders" className="mt-0 flex min-h-0 flex-1 flex-col">
        {folders.isLoading ? <Skeleton className="h-64 w-full" /> : folders.isError ? (
          <Alert variant="destructive"><TriangleAlert /><AlertTitle>{t('common.serverNotReady')}</AlertTitle><AlertDescription>{errMsg(folders.error)}</AlertDescription></Alert>
        ) : <FoldersTab folders={list} />}
      </TabsContent>
      <TabsContent value="memory" className="mt-0 flex min-h-0 flex-1 flex-col">
        <MemoryTab />
      </TabsContent>
      <TabsContent value="learning" className="mt-0 flex min-h-0 flex-1 flex-col">
        <LearningTab onOpenNote={nav.openNote} />
      </TabsContent>
    </Tabs>
  )
}
