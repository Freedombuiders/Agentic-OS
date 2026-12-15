import { RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BRAIN_PATHS, type BrainBotAccess, type BrainFolderView } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { brainI18n } from '@/i18n/brain'
import { brainApi, brainKeys, errMsg, useAccess } from './brain-api'

const toggle = (list: string[], id: string, on: boolean) => (on ? [...new Set([...list, id])] : list.filter((x) => x !== id))

/** Bảng quyền của từng bot: đọc / ghi thư mục nào. Mặc định = đọc hết, không ghi. */
export function AccessTable({ folders }: { folders: BrainFolderView[] }) {
  const t = brainI18n.useT()
  const qc = useQueryClient()
  const access = useAccess()
  const set = useMutation({
    mutationFn: (v: { botId: string; read: string[] | null; write: string[] }) => brainApi.setAccess(v.botId, { read: v.read, write: v.write }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: brainKeys.access })
      void qc.invalidateQueries({ queryKey: brainKeys.folders })
    },
    onError: (e) => toast.error(errMsg(e)),
  })

  if (access.isLoading) return <Skeleton className="h-32 w-full" />
  if (access.isError) return <p className="text-sm text-destructive">{t('access.loadError', { msg: errMsg(access.error) })}</p>
  const bots = access.data ?? []
  if (!bots.length) return <p className="text-sm text-muted-foreground">{t('access.noBots')}</p>
  if (!folders.length) return <p className="text-sm text-muted-foreground">{t('access.noFolders')}</p>

  const change = (b: BrainBotAccess, kind: 'read' | 'write', id: string, on: boolean) => {
    // bot đang ở mặc định thì tick lần đầu bắt đầu từ "đọc hết"
    const read = b.isDefault ? folders.map((f) => f.id) : b.read
    const next = kind === 'read' ? { read: toggle(read, id, on), write: b.write } : { read, write: toggle(b.write, id, on) }
    set.mutate({ botId: b.botId, ...next })
  }

  return (
    <div className="space-y-2">
      {folders.some((f) => f.id === 'chinh' && f.isVault && f.absPath.replaceAll('\\', '/').endsWith('/brain-os')) && (
        <p className="text-sm font-medium">{t('access.companyScope')}</p>
      )}
      <p className="text-sm text-muted-foreground">{t('access.hintPrefix')} <span className="font-mono">{BRAIN_PATHS.formulas}/</span> {t('access.hintSuffix')}</p>
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('access.colBot')}</TableHead>
              {folders.map((f) => <TableHead key={f.id} className="min-w-28 text-center">{f.name}<span className="block text-xs font-normal text-muted-foreground">{t('access.colReadWrite')}</span></TableHead>)}
              <TableHead className="w-32" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {bots.map((b) => (
              <TableRow key={b.botId}>
                <TableCell className="font-medium">{b.botName} {b.isDefault ? <Badge variant="outline" className="ml-1">{t('access.default')}</Badge> : null}</TableCell>
                {folders.map((f) => {
                  const canRead = b.isDefault || b.read.includes(f.id)
                  return (
                    <TableCell key={f.id}>
                      <div className="flex items-center justify-center gap-3">
                        <Checkbox aria-label={t('access.readAria', { bot: b.botName, folder: f.name })} checked={canRead} disabled={set.isPending} className="size-5 md:size-4" onCheckedChange={(v) => change(b, 'read', f.id, v === true)} />
                        <Checkbox aria-label={t('access.writeAria', { bot: b.botName, folder: f.name })} checked={b.write.includes(f.id)} disabled={set.isPending} className="size-5 md:size-4" onCheckedChange={(v) => change(b, 'write', f.id, v === true)} />
                      </div>
                    </TableCell>
                  )
                })}
                <TableCell>
                  <Button size="sm" variant="ghost" className="h-11 md:h-9" disabled={b.isDefault || set.isPending} onClick={() => set.mutate({ botId: b.botId, read: null, write: [] })}><RotateCcw /> {t('access.default')}</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
