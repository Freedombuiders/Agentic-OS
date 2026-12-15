import { useMemo, useState } from 'react'
import { FileSearch, FolderX, PanelRight, Plus, Search } from 'lucide-react'
import type { BrainFolderView } from '@aios/shared'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { brainI18n } from '@/i18n/brain'
import { errMsg, useSearch, useTree } from './brain-api'
import { FolderSelect } from './folder-select'
import { NewNoteDialog } from './new-note-dialog'
import { NoteInfo } from './note-info'
import { collectFiles, NoteTree } from './note-tree'
import { NoteView } from './note-view'

interface Props {
  folders: BrainFolderView[]
  folder: BrainFolderView
  note: string | null
  onFolder: (id: string) => void
  onOpen: (folderId: string, path: string) => void
}

export function NotesTab({ folders, folder, note, onFolder, onOpen }: Props) {
  const t = brainI18n.useT()
  const tree = useTree(folder.exists ? folder.id : null)
  const [q, setQ] = useState('')
  const [info, setInfo] = useState(false)
  const [creating, setCreating] = useState(false)
  const search = useSearch(q, [folder.id])
  const ids = useMemo(() => new Set(collectFiles(tree.data ?? [])), [tree.data])
  const open = (p: string) => onOpen(folder.id, p)

  return (
    <div className={`grid min-h-0 flex-1 gap-4 pb-4 lg:grid-cols-[260px_minmax(0,1fr)] ${note && folder.exists ? 'xl:grid-cols-[260px_minmax(0,1fr)_320px]' : ''}`}>
      <aside className="flex min-h-0 min-w-0 flex-col gap-3 rounded-[14px] border bg-card p-3 shadow-xs">
        <div className="flex shrink-0 gap-2">
          {folders.length > 1 ? (
            <FolderSelect folders={folders} value={folder.id} onChange={onFolder} className="h-11 min-w-0 flex-1 md:h-9" />
          ) : <span className="flex-1 self-center text-sm font-medium">{t('page.tab.notes')}</span>}
          <Button size="icon" variant="outline" className="size-11 shrink-0 md:size-9" aria-label={t('notes.newNoteAria')} disabled={!folder.exists} onClick={() => setCreating(true)}><Plus /></Button>
        </div>
        <div className="relative shrink-0">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('notes.searchPlaceholder')} className="h-11 pl-8 md:h-9" aria-label={t('notes.searchAria')} />
        </div>
        {q.trim().length >= 2 ? (
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain">
            {search.isLoading ? <Skeleton className="h-20 w-full" /> : search.isError ? (
              <p className="text-sm text-destructive">{errMsg(search.error)}</p>
            ) : search.data?.length ? search.data.map((h) => (
              <button key={h.path} type="button" onClick={() => { open(h.path); setQ('') }}
                className="block w-full rounded-[10px] border p-2 text-left text-sm hover:bg-muted">
                <span className="block truncate font-medium">{h.title || h.path}</span>
                <span className="block truncate font-mono text-xs text-muted-foreground">{h.path}</span>
                <span className="mt-1 line-clamp-2 text-xs text-muted-foreground">{h.snippet}</span>
              </button>
            )) : <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><FileSearch className="size-4" /> {t('notes.noMatches')}</p>}
          </div>
        ) : !folder.exists ? null : tree.isLoading ? <Skeleton className="h-40 w-full" /> : tree.isError ? (
          <p className="text-sm text-destructive">{errMsg(tree.error)}</p>
        ) : tree.data?.length ? (
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain"><NoteTree nodes={tree.data} selected={note} onSelect={open} /></div>
        ) : <p className="text-sm text-muted-foreground">{t('notes.emptyFolder')}</p>}
      </aside>

      <div className="flex min-h-0 min-w-0 flex-col gap-3 pb-4">
        {!folder.exists ? (
          <Alert variant="destructive">
            <FolderX />
            <AlertTitle>{t('common.folderMissingTitle')}</AlertTitle>
            <AlertDescription>{t('notes.missingPathPrefix')} <span className="break-all font-mono">{folder.absPath}</span> {t('notes.missingPathSuffix')}</AlertDescription>
          </Alert>
        ) : note ? (
          <>
            <Button variant="outline" size="sm" className="h-11 shrink-0 self-start xl:hidden md:h-9" onClick={() => setInfo(true)}><PanelRight /> {t('notes.info')}</Button>
            <NoteView key={`${folder.id}:${note}`} folder={folder.id} path={note} ids={ids} onOpen={open} />
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center rounded-[14px] border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">{t('notes.pickPrompt')}</div>
        )}
      </div>

      {note && folder.exists ? (
        <aside className="hidden min-h-0 min-w-0 overflow-y-auto overscroll-contain pb-6 xl:block"><NoteInfo folder={folder.id} path={note} onOpen={open} /></aside>
      ) : null}
      <Sheet open={info && !!note} onOpenChange={setInfo}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader><SheetTitle>{t('notes.info')}</SheetTitle></SheetHeader>
          <div className="px-4 pb-6">{note ? <NoteInfo folder={folder.id} path={note} onOpen={(p) => { open(p); setInfo(false) }} /> : null}</div>
        </SheetContent>
      </Sheet>
      <NewNoteDialog folder={folder.id} open={creating} onOpenChange={setCreating} onCreated={open} />
    </div>
  )
}
