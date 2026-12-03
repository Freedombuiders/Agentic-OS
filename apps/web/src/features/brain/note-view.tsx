import { useMemo, useState } from 'react'
import { Copy, Pencil, RefreshCw, Save, TriangleAlert, X } from 'lucide-react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { ApiError } from '@/lib/api'
import { brainKeys, errMsg, useFile, useSaveFile } from './brain-api'
import { NoteMarkdown } from './note-markdown'

interface Props {
  folder: string
  path: string
  ids: ReadonlySet<string>
  onOpen: (path: string) => void
}

/** Xem ghi chú dạng markdown hoặc sửa bằng textarea. Lưu lệch (409) thì giữ bản nháp và cho tải lại. */
export function NoteView({ folder, path, ids, onOpen }: Props) {
  const qc = useQueryClient()
  const file = useFile(folder, path)
  const save = useSaveFile()
  const [draft, setDraft] = useState<string | null>(null)
  const [conflict, setConflict] = useState(false)
  const editing = draft !== null

  const dirty = useMemo(() => editing && draft !== file.data?.content, [editing, draft, file.data?.content])

  if (file.isLoading) return <Skeleton className="h-64 w-full" />
  if (file.isError || !file.data) {
    const notFound = file.error instanceof ApiError && file.error.status === 404
    return (
      <Alert variant="destructive">
        <TriangleAlert />
        <AlertTitle>{notFound ? 'Không tìm thấy ghi chú' : 'Không mở được ghi chú'}</AlertTitle>
        <AlertDescription>{notFound ? 'Ghi chú đã bị xoá hoặc đổi tên.' : errMsg(file.error)}</AlertDescription>
      </Alert>
    )
  }
  const f = file.data

  const doSave = () => {
    if (draft === null) return
    save.mutate(
      { folder, path, content: draft, expectHash: f.hash },
      {
        onSuccess: () => {
          setDraft(null)
          setConflict(false)
          toast.success('Đã lưu ghi chú')
        },
        onError: (e) => {
          if (e instanceof ApiError && e.status === 409) setConflict(true)
          else toast.error(errMsg(e))
        },
      },
    )
  }
  const reload = async () => {
    await qc.invalidateQueries({ queryKey: brainKeys.file(folder, path) })
    setDraft(null)
    setConflict(false)
  }
  const copyDraft = async () => {
    try {
      await navigator.clipboard.writeText(draft ?? '')
      toast.success('Đã chép bản của bạn')
    } catch {
      toast.error('Không chép được, hãy bôi đen và chép thủ công')
    }
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 pb-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 break-all font-mono text-xs text-muted-foreground">{path}</p>
        <div className="flex items-center gap-2">
          {editing ? (
            <>
              <Button size="sm" variant="outline" className="h-11 md:h-9" onClick={() => { setDraft(null); setConflict(false) }}><X /> Huỷ</Button>
              <Button size="sm" className="h-11 md:h-9" disabled={!dirty || save.isPending} onClick={doSave}><Save /> {save.isPending ? 'Đang lưu…' : 'Lưu'}</Button>
            </>
          ) : (
            <Button size="sm" variant="outline" className="h-11 md:h-9" onClick={() => setDraft(f.content)}><Pencil /> Sửa</Button>
          )}
        </div>
      </div>

      {conflict ? (
        <Alert variant="destructive" className="shrink-0">
          <TriangleAlert />
          <AlertTitle>Ghi chú vừa được sửa ở nơi khác</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>Chưa lưu để không ghi đè bản mới. Bản bạn đang soạn vẫn nằm bên dưới. Hãy chép lại rồi bấm Tải lại để lấy bản mới nhất.</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" className="h-11 md:h-9" onClick={copyDraft}><Copy /> Chép bản của tôi</Button>
              <Button size="sm" className="h-11 md:h-9" onClick={() => void reload()}><RefreshCw /> Tải lại</Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : null}

      {editing ? (
        <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} spellCheck={false}
          className="min-h-[50vh] flex-1 resize-none font-mono text-sm md:min-h-0" aria-label="Nội dung ghi chú (markdown)" />
      ) : (
        <article className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-md border p-4"><NoteMarkdown text={f.content} source={path} ids={ids} onOpen={onOpen} folder={folder} /></article>
      )}
    </div>
  )
}
