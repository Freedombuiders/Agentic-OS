import { TriangleAlert } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { errMsg, useBrainEvents, useFolders } from './brain-api'
import { type BrainTab, useBrainNav } from './brain-nav'
import { pickFolder } from './folder-select'
import { FoldersTab } from './folders-tab'
import { GraphTab } from './graph-tab'
import { NotesTab } from './notes-tab'

export function BrainPage() {
  const nav = useBrainNav()
  const folders = useFolders()
  useBrainEvents()
  const list = folders.data ?? []
  const folder = pickFolder(folders.data, nav.folder)

  const needFolder = (render: (f: NonNullable<typeof folder>) => React.ReactNode) =>
    folders.isLoading ? <Skeleton className="h-64 w-full" /> : folders.isError ? (
      <Alert variant="destructive">
        <TriangleAlert />
        <AlertTitle>Máy chủ chưa sẵn sàng</AlertTitle>
        <AlertDescription>Không tải được Kho kiến thức. {errMsg(folders.error)}</AlertDescription>
      </Alert>
    ) : folder ? render(folder) : (
      <div className="rounded-md border border-dashed p-10 text-center text-sm text-muted-foreground">
        Chưa có thư mục kiến thức nào. Mở tab Thư mục để thêm thư mục ghi chú hoặc vault Obsidian.
      </div>
    )

  return (
    <Tabs value={nav.tab} onValueChange={(t) => nav.goTab(t as BrainTab)} className="p-4 lg:px-6">
      <TabsList>
        <TabsTrigger value="notes">Ghi chú</TabsTrigger>
        <TabsTrigger value="graph">Đồ thị</TabsTrigger>
        <TabsTrigger value="folders">Thư mục</TabsTrigger>
      </TabsList>
      <TabsContent value="notes" className="mt-3">
        {needFolder((f) => <NotesTab folders={list} folder={f} note={nav.note} onFolder={nav.setFolder} onOpen={nav.openNote} />)}
      </TabsContent>
      <TabsContent value="graph" className="mt-3">
        {needFolder((f) => <GraphTab folders={list} folder={f} onFolder={nav.setFolder} onOpen={nav.openNote} />)}
      </TabsContent>
      <TabsContent value="folders" className="mt-3">
        {folders.isLoading ? <Skeleton className="h-64 w-full" /> : folders.isError ? (
          <Alert variant="destructive"><TriangleAlert /><AlertTitle>Máy chủ chưa sẵn sàng</AlertTitle><AlertDescription>{errMsg(folders.error)}</AlertDescription></Alert>
        ) : <FoldersTab folders={list} />}
      </TabsContent>
    </Tabs>
  )
}
