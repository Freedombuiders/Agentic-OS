import { useEffect, useMemo, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import type { BrainFolderView } from '@aios/shared'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { errMsg, useGraph, useUsage } from './brain-api'
import { degrees, filterGraph, legend, litPaths, MODES, usageByPath, type HighlightMode } from './brain-graph'
import { FolderSelect } from './folder-select'
import { GraphCanvas } from './graph-canvas'
import { GraphSettingsPanel, useGraphSettings } from './graph-settings'

export function GraphTab({ folders, folder, onFolder, onOpen }: {
  folders: BrainFolderView[]
  folder: BrainFolderView
  onFolder: (id: string) => void
  onOpen: (folderId: string, path: string) => void
}) {
  const [mode, setMode] = useState<HighlightMode>('all')
  const [st, setSt, resetSt] = useGraphSettings(folder.id)
  const by = st.by
  // chữ lọc trễ một nhịp để không dựng lại layout theo từng phím
  const [text, setText] = useState(st.filter)
  useEffect(() => { const t = setTimeout(() => setText(st.filter), 300); return () => clearTimeout(t) }, [st.filter])
  const graph = useGraph(folder.exists ? folder.id : null)
  const usage = useUsage(folder.exists ? folder.id : null, mode !== 'all')

  const full = graph.data
  const fullDeg = useMemo(() => (full ? degrees(full) : new Map<string, number>()), [full])
  const g = useMemo(
    () => (full ? filterGraph(full, { text, withNeighbours: st.withNeighbours, showOrphans: st.showOrphans, ignore: st.ignore }, fullDeg) : full),
    [full, fullDeg, text, st.withNeighbours, st.showOrphans, st.ignore],
  )
  const groups = useMemo(() => (g ? legend(g, by) : []), [g, by])
  const deg = useMemo(() => (g ? degrees(g) : new Map<string, number>()), [g])
  const lit = useMemo(() => (g ? litPaths(g.nodes, usageByPath(usage.data), mode) : null), [g, usage.data, mode])
  const hint = MODES.find((m) => m.id === mode)!.hint

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 pb-4">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <FolderSelect folders={folders} value={folder.id} onChange={onFolder} />
        <ToggleGroup type="single" variant="outline" value={mode} onValueChange={(v) => v && setMode(v as HighlightMode)} aria-label="Chế độ đồ thị">
          {MODES.map((m) => <ToggleGroupItem key={m.id} value={m.id} className="h-11 px-3 md:h-9">{m.label}</ToggleGroupItem>)}
        </ToggleGroup>
      </div>
      <p className="shrink-0 text-sm text-muted-foreground">{hint}</p>
      {mode !== 'all' && usage.isError ? <p className="shrink-0 text-sm text-destructive">Không tải được lượt dùng hôm nay: {errMsg(usage.error)}</p> : null}
      {mode !== 'all' && lit && lit.size === 0 && !usage.isLoading ? (
        <p className="shrink-0 text-sm text-muted-foreground">{mode === 'used' ? 'Hôm nay chưa bot nào dùng ghi chú nào.' : 'Hôm nay chưa có chỗ nào còn thiếu.'}</p>
      ) : null}
      {g?.truncated ? (
        <Alert className="shrink-0">
          <TriangleAlert />
          <AlertTitle>Đồ thị chưa hiển thị hết</AlertTitle>
          <AlertDescription>Thư mục có nhiều ghi chú hơn mức hiển thị đã đặt, chỉ vẽ phần đầu.</AlertDescription>
        </Alert>
      ) : null}

      {!folder.exists ? (
        <Alert variant="destructive"><TriangleAlert /><AlertTitle>Không tìm thấy thư mục trên máy</AlertTitle><AlertDescription>Kiểm tra đường dẫn ở tab Thư mục.</AlertDescription></Alert>
      ) : graph.isLoading ? <Skeleton className="min-h-80 w-full flex-1" /> : graph.isError ? (
        <Alert variant="destructive"><TriangleAlert /><AlertTitle>Không tải được đồ thị</AlertTitle><AlertDescription>{errMsg(graph.error)}</AlertDescription></Alert>
      ) : g && g.nodes.length ? (
        <>
          <div className="min-h-80 flex-1">
            <GraphCanvas key={`${folder.id}`} graph={g} by={by} groups={groups} degree={deg} lit={lit} gap={mode === 'gap'} selected={null} forces={st} display={st}
              extra={<GraphSettingsPanel s={st} set={setSt} reset={resetSt} />} onSelect={(p) => { if (p) onOpen(folder.id, p) }} />
          </div>
          <p className="shrink-0 text-xs text-muted-foreground">Bấm một chấm để mở ghi chú đó ở tab Ghi chú. Rê chuột để xem các ghi chú nối tới nó, kéo chấm để dời, kéo nền để di chuyển, lăn chuột để thu phóng.</p>
          {by !== 'none' ? <ul className="flex shrink-0 flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Chú giải màu">
            {groups.map((l) => (
              <li key={l.key || '(gốc)'} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full" style={{ background: l.color ?? 'var(--foreground)' }} />
                {l.key || (by === 'dir' ? '(ở gốc)' : '(chưa có loại)')} <span className="text-muted-foreground">{l.count}</span>
              </li>
            ))}
          </ul> : null}
        </>
      ) : <div className="rounded-md border border-dashed p-10 text-center text-sm text-muted-foreground">Thư mục chưa có ghi chú nào để vẽ đồ thị.</div>}
    </div>
  )
}
