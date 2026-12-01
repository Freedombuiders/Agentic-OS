import { useMemo, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import type { BrainFolderView } from '@aios/shared'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { errMsg, useGraph, useUsage } from './brain-api'
import { degrees, legend, litPaths, MODES, usageByPath, type ColorBy, type HighlightMode } from './brain-graph'
import { FolderSelect } from './folder-select'
import { GraphCanvas } from './graph-canvas'

export function GraphTab({ folders, folder, onFolder, onOpen }: {
  folders: BrainFolderView[]
  folder: BrainFolderView
  onFolder: (id: string) => void
  onOpen: (folderId: string, path: string) => void
}) {
  const [mode, setMode] = useState<HighlightMode>('all')
  const [by, setBy] = useState<ColorBy>('dir')
  const graph = useGraph(folder.exists ? folder.id : null)
  const usage = useUsage(folder.exists ? folder.id : null, mode !== 'all')

  const g = graph.data
  const groups = useMemo(() => (g ? legend(g, by) : []), [g, by])
  const deg = useMemo(() => (g ? degrees(g) : new Map<string, number>()), [g])
  const lit = useMemo(() => (g ? litPaths(g.nodes, usageByPath(usage.data), mode) : null), [g, usage.data, mode])
  const hint = MODES.find((m) => m.id === mode)!.hint

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <FolderSelect folders={folders} value={folder.id} onChange={onFolder} />
        <ToggleGroup type="single" variant="outline" value={mode} onValueChange={(v) => v && setMode(v as HighlightMode)} aria-label="Chế độ đồ thị">
          {MODES.map((m) => <ToggleGroupItem key={m.id} value={m.id} className="h-11 px-3 md:h-9">{m.label}</ToggleGroupItem>)}
        </ToggleGroup>
        <ToggleGroup type="single" variant="outline" value={by} onValueChange={(v) => v && setBy(v as ColorBy)} aria-label="Tô màu theo">
          <ToggleGroupItem value="dir" className="h-11 px-3 md:h-9">Màu theo thư mục</ToggleGroupItem>
          <ToggleGroupItem value="loai" className="h-11 px-3 md:h-9">Màu theo loại</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <p className="text-sm text-muted-foreground">{hint}</p>
      {mode !== 'all' && usage.isError ? <p className="text-sm text-destructive">Không tải được lượt dùng hôm nay: {errMsg(usage.error)}</p> : null}
      {mode !== 'all' && lit && lit.size === 0 && !usage.isLoading ? (
        <p className="text-sm text-muted-foreground">{mode === 'used' ? 'Hôm nay chưa bot nào dùng ghi chú nào.' : 'Hôm nay chưa có chỗ nào còn thiếu.'}</p>
      ) : null}
      {g?.truncated ? (
        <Alert>
          <TriangleAlert />
          <AlertTitle>Đồ thị chưa hiển thị hết</AlertTitle>
          <AlertDescription>Thư mục có nhiều ghi chú hơn mức hiển thị (5000), chỉ vẽ phần đầu.</AlertDescription>
        </Alert>
      ) : null}

      {!folder.exists ? (
        <Alert variant="destructive"><TriangleAlert /><AlertTitle>Không tìm thấy thư mục trên máy</AlertTitle><AlertDescription>Kiểm tra đường dẫn ở tab Thư mục.</AlertDescription></Alert>
      ) : graph.isLoading ? <Skeleton className="h-[60vh] w-full" /> : graph.isError ? (
        <Alert variant="destructive"><TriangleAlert /><AlertTitle>Không tải được đồ thị</AlertTitle><AlertDescription>{errMsg(graph.error)}</AlertDescription></Alert>
      ) : g && g.nodes.length ? (
        <>
          <div className="h-[60vh] min-h-80">
            <GraphCanvas key={`${folder.id}`} graph={g} by={by} groups={groups} degree={deg} lit={lit} gap={mode === 'gap'} selected={null} onSelect={(p) => { if (p) onOpen(folder.id, p) }} />
          </div>
          <p className="text-xs text-muted-foreground">Bấm một chấm để mở ghi chú đó ở tab Ghi chú. Kéo nền để di chuyển, lăn chuột để thu phóng.</p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Chú giải màu">
            {groups.map((l) => (
              <li key={l.key || '(gốc)'} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full" style={{ background: l.color ?? 'var(--foreground)' }} />
                {l.key || (by === 'dir' ? '(ở gốc)' : '(chưa có loại)')} <span className="text-muted-foreground">{l.count}</span>
              </li>
            ))}
          </ul>
        </>
      ) : <div className="rounded-md border border-dashed p-10 text-center text-sm text-muted-foreground">Thư mục chưa có ghi chú nào để vẽ đồ thị.</div>}
    </div>
  )
}
