import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUp, Folder, Gem } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { brainI18n } from '@/i18n/brain'
import { brainApi, errMsg } from './brain-api'

/** Duyệt thư mục trên máy (GET /brain/dirs) để chọn đường dẫn. */
export function DirPicker({ start, onPick }: { start?: string; onPick: (path: string) => void }) {
  const t = brainI18n.useT()
  const [path, setPath] = useState<string | undefined>(start || undefined)
  const q = useQuery({ queryKey: ['brain', 'dirs', path ?? ''], queryFn: () => brainApi.dirs(path), retry: false })
  return (
    <div className="space-y-2 rounded-md border p-2">
      <div className="flex items-center gap-2">
        <Button type="button" size="icon" variant="outline" className="size-11 shrink-0 md:size-9" aria-label={t('dirPicker.upAria')} disabled={!q.data?.parent} onClick={() => q.data?.parent && setPath(q.data.parent)}><ArrowUp /></Button>
        <p className="min-w-0 break-all font-mono text-xs">{q.data?.path ?? path ?? '…'}</p>
      </div>
      <div className="max-h-56 overflow-y-auto">
        {q.isLoading ? <Skeleton className="h-20 w-full" /> : q.isError ? (
          <p className="p-2 text-sm text-destructive">{errMsg(q.error)}</p>
        ) : q.data?.dirs.length ? q.data.dirs.map((d) => (
          <button key={d.path} type="button" onClick={() => setPath(d.path)} className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-accent md:min-h-8">
            <Folder className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{d.name}</span>
            {d.isVault ? <Badge variant="secondary"><Gem /> Obsidian</Badge> : null}
          </button>
        )) : <p className="p-2 text-sm text-muted-foreground">{t('dirPicker.empty')}</p>}
      </div>
      <Button type="button" className="h-11 w-full md:h-9" disabled={!q.data} onClick={() => q.data && onPick(q.data.path)}>{t('dirPicker.choose')}</Button>
    </div>
  )
}
